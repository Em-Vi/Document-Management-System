import { randomUUID } from "node:crypto"
import { zipSync } from "fflate"
import { demoAccounts } from "@/lib/demo-accounts"
import { documentCategories, maxDocumentBytes, storageLocations } from "@/lib/document-options"
import {
  type Account, type DocumentRecord, type Employee, type Workspace,
  WorkspaceError, hashPassword,
} from "./workspace"

type Fields = Record<string, unknown>
type Operation = { payload: unknown; audit?: [action: string, message: string] }

export function field(value: unknown, name: string, optional = false) {
  if (optional && (value === "" || value === undefined || value === null)) return ""
  if (typeof value !== "string" || !value.trim() || value.length > 160) throw new WorkspaceError(400, `Enter a valid ${name}.`)
  return value.trim()
}

export function passwordField(value: unknown) {
  if (typeof value !== "string" || value.length < 8 || value.length > 128) {
    throw new WorkspaceError(400, "Use a password between 8 and 128 characters.")
  }
  return value
}

export async function jsonFields(request: Request): Promise<Fields> {
  try {
    const body = await request.text()
    if (body.length > 32_768) throw new Error()
    const fields: unknown = JSON.parse(body)
    if (!fields || typeof fields !== "object" || Array.isArray(fields)) throw new Error()
    return fields as Fields
  } catch {
    throw new WorkspaceError(400, "Enter a valid request.")
  }
}

function oneOf<T extends string>(value: unknown, options: readonly T[], label: string): T {
  if (!options.includes(value as T)) throw new WorkspaceError(400, `Select a valid ${label}.`)
  return value as T
}

function findRecord<T extends { id: string }>(records: T[], id: string, kind: string): T {
  const record = records.find((item) => item.id === id)
  if (!record) throw new WorkspaceError(404, `${kind} was not found.`)
  return record
}

function categoryParts(value: unknown) {
  const category = field(value, "document category")
  const separator = category.indexOf("-")
  if (separator < 1 || (!documentCategories.includes(category) && !category.startsWith("OTH-"))) {
    throw new WorkspaceError(400, "Select a valid document category.")
  }
  return { category_code: category.slice(0, separator), category: field(category.slice(separator + 1), "category name") }
}

function requirementsFor(state: Workspace, id: string) {
  return state.requirements.filter((req) => req.employee_id === id).map((req) => {
    const matches = state.documents.filter((doc) => doc.employee_id === id && doc.category_code === req.category_code)
    const active = matches.find((doc) => doc.status === "Active")
    return { ...req, doc_id: active?.id ?? null, status: active ? "Active" : matches.length ? "Inactive" : "Pending" }
  })
}

function employeeSummary(state: Workspace, employee: Employee) {
  const documents = requirementsFor(state, employee.id)
  const hasMissingDocs = documents.some((doc) => doc.status !== "Active")
  const documentCount = state.documents.filter((doc) => doc.employee_id === employee.id).length
  return { ...employee, documents, hasMissingDocs, hasMissingDocuments: hasMissingDocs, document_count: documentCount, documentCount }
}

function documentSummary(state: Workspace, doc: DocumentRecord) {
  const employee = findRecord(state.employees, doc.employee_id, "Employee")
  const { content, ...metadata } = doc
  return {
    ...metadata, employeeId: employee.id, employeeName: employee.name,
    location: employee.file_location, file_location: employee.file_location,
    uploadDate: doc.uploaded_at.slice(0, 10), uploadTime: doc.uploaded_at,
    uploadedDate: doc.uploaded_at, uploadedBy: doc.uploaded_by,
  }
}

function activate(state: Workspace, document: DocumentRecord) {
  state.documents.forEach((other) => {
    if (other.employee_id === document.employee_id && other.category_code === document.category_code) other.status = "Inactive"
  })
  document.status = "Active"
}

function isPdf(bytes: Buffer) {
  return bytes.subarray(0, 5).toString("ascii") === "%PDF-" && bytes.subarray(-1024).includes(Buffer.from("%%EOF"))
}

async function upload(state: Workspace, request: Request, actor: Account): Promise<Operation> {
  if (Number(request.headers.get("content-length")) > maxDocumentBytes + 8192) {
    throw new WorkspaceError(413, "Use a PDF of 512 KB or less.")
  }
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    throw new WorkspaceError(400, "Choose a PDF to upload.")
  }
  const employee = findRecord(state.employees, field(form.get("employee_id"), "employee ID"), "Employee")
  const category = categoryParts(form.get("category"))
  const file = form.get("file")
  if (!(file instanceof File) || file.size === 0 || file.size > maxDocumentBytes) {
    throw new WorkspaceError(400, "Choose a PDF of 512 KB or less.")
  }
  const bytes = Buffer.from(await file.arrayBuffer())
  if (!isPdf(bytes)) throw new WorkspaceError(400, "Choose a valid PDF file.")
  const doc: DocumentRecord = {
    ...category, id: randomUUID(), employee_id: employee.id, status: "Active",
    content: bytes.toString("base64"), uploaded_at: new Date().toISOString(), uploaded_by: actor.username,
  }
  activate(state, doc)
  state.documents.unshift(doc)
  return { payload: { file_metadata: documentSummary(state, doc) }, audit: ["DOCUMENT_UPLOAD", `Uploaded a document for ${employee.id}`] }
}

function dateRange(value: string, from: unknown, to: unknown) {
  const date = value.slice(0, 10)
  return (typeof from !== "string" || !from || date >= from) && (typeof to !== "string" || !to || date <= to)
}

function includes(filter: unknown, ...values: string[]) {
  return typeof filter !== "string" || values.some((value) => value.toLowerCase().includes(filter.trim().toLowerCase()))
}

function exactFilter(value: string, filter: unknown) {
  return !filter || filter === "All" || (typeof filter === "string" && filter.startsWith("All ")) || value === filter
}

function search(state: Workspace, kind: string, filters: Fields): Operation {
  if (kind === "documents") {
    const documents = state.documents.map((doc) => documentSummary(state, doc)).filter((doc) =>
      includes(filters.searchTerm, doc.id, doc.employeeId, doc.employeeName, doc.category, doc.uploadedBy) &&
      exactFilter(`${doc.category_code}-${doc.category}`, filters.category) &&
      exactFilter(doc.location, filters.location) && exactFilter(doc.status, filters.status) &&
      dateRange(doc.uploaded_at, filters.fromDate, filters.toDate))
    return { payload: { documents } }
  }
  if (kind !== "employees") throw new WorkspaceError(404, "Unknown search.")
  const categories: unknown[] = Array.isArray(filters.selectedCategories) ? filters.selectedCategories : []
  const statuses = filters.categoryStatus as Fields | undefined
  const employees = state.employees.map((employee) => employeeSummary(state, employee)).filter((employee) =>
    includes(filters.searchTerm, employee.id, employee.name, employee.department) &&
    exactFilter(employee.department, filters.department) && exactFilter(employee.file_location, filters.fileLocation) &&
    (!filters.missingDocuments || employee.hasMissingDocs) &&
    dateRange(employee.created_at, filters.joinFromDate, filters.joinToDate) &&
    categories.every((category) => typeof category === "string" &&
      employee.documents.some((doc) => category === `${doc.category_code}-${doc.category}` &&
        exactFilter(doc.status, statuses?.[category]))))
  return { payload: { employees } }
}

function updateAccount(state: Workspace, actor: Account, method: string, action: string, id: string | undefined, body: Fields): Operation {
  if (actor.role !== "admin") throw new WorkspaceError(403, "Administrator access is required.")
  const publicAccount = ({ password, ...profile }: Account) => profile
  if (method === "GET" && action === "allUser") return { payload: { data: state.accounts.map(publicAccount) } }
  if (method === "POST" && action === "newUser") {
    const username = field(body.username, "username")
    if (username.toLowerCase() === demoAccounts.employee.username || state.accounts.some((account) => account.username.toLowerCase() === username.toLowerCase())) throw new WorkspaceError(409, "This username is already in use.")
    const account: Account = {
      id: randomUUID(), username, password: hashPassword(passwordField(body.password)),
      status: "Active", role: "HR", phone: field(body.phone, "phone", true), created_at: new Date().toISOString(),
    }
    state.accounts.push(account)
    return { payload: { user: publicAccount(account) }, audit: ["USER_CREATE", `Created HR account ${username}`] }
  }
  const account = findRecord(state.accounts, id ?? action, "User")
  if (account.role !== "HR") throw new WorkspaceError(403, "User management is available for HR accounts.")
  if (method === "DELETE" && !id) {
    state.accounts = state.accounts.filter((entry) => entry.id !== account.id)
  } else if (method === "PUT" && action === "status") {
    account.status = oneOf(body.status, ["Active", "Suspended"], "account status")
  } else if (method === "PUT" && action === "resetPassword") {
    account.password = hashPassword(passwordField(body.newPassword))
  } else if (method === "PUT" && !id) {
    const username = field(body.username, "username")
    if (username.toLowerCase() === demoAccounts.employee.username || state.accounts.some((entry) => entry.id !== account.id && entry.username.toLowerCase() === username.toLowerCase())) throw new WorkspaceError(409, "This username is already in use.")
    account.username = username
    account.phone = field(body.phone, "phone", true)
    if (body.password) account.password = hashPassword(passwordField(body.password))
  } else {
    throw new WorkspaceError(404, "Unknown account operation.")
  }
  for (const [token, session] of Object.entries(state.sessions)) {
    if (session.userId === account.id) delete state.sessions[token]
  }
  const auditType = method === "DELETE" ? "USER_DELETE" : action === "status" ? "USER_STATUS_CHANGE" : action === "resetPassword" ? "USER_PASSWORD_RESET" : "USER_UPDATE"
  return { payload: { user: publicAccount(account) }, audit: [auditType, `Updated account ${account.username}`] }
}

export async function runOperation(state: Workspace, actor: Account, request: Request, [area, action, id, secondId]: string[]): Promise<Operation> {
  const method = request.method
  const endpoint = `${method} ${area}/${action}`
  if (endpoint === "POST document/upload") return upload(state, request, actor)
  const body = ["POST", "PUT"].includes(method) ? await jsonFields(request) : {}
  if (area === "admin") return updateAccount(state, actor, method, action, id, body)
  switch (endpoint) {
    case "GET dashboard/view": {
      const activeCount = state.documents.filter((doc) => doc.status === "Active").length
      const pendingCount = state.employees.flatMap((employee) => requirementsFor(state, employee.id)).filter((doc) => doc.status === "Pending").length
      const recentUploads = state.documents.slice(0, 8).map(({ content, ...metadata }) => metadata)
      return { payload: { data: { activeCount, pendingCount, inactiveCount: state.documents.length - activeCount, documentCount: state.documents.length, employeeCount: state.employees.length, recentUploads } } }
    }
    case "GET employee/getAll":
      return { payload: { users: state.employees.map((employee) => employeeSummary(state, employee)) } }
    case "POST employee/new": {
      const employeeId = field(body.id, "employee ID")
      if (!/^[a-zA-Z0-9]{7}$/.test(employeeId)) throw new WorkspaceError(400, "Use a seven-character employee ID.")
      if (state.employees.some((employee) => employee.id.toLowerCase() === employeeId.toLowerCase())) throw new WorkspaceError(409, "This employee ID is already in use.")
      const created_at = field(body.joinDate, "join date")
      if (!/^\d{4}-\d{2}-\d{2}$/.test(created_at) || Number.isNaN(Date.parse(created_at))) throw new WorkspaceError(400, "Enter a valid join date.")
      const employee: Employee = {
        id: employeeId, created_at, status: "Active", name: field(body.name, "employee name"),
        department: field(body.department, "department"), grade: field(body.grade, "grade"),
        designation: field(body.designation, "designation"), file_location: field(body.fileLocation, "storage location", true),
      }
      const categories = Array.isArray(body.requireddocs) ? [...new Set(body.requireddocs)] : []
      if (categories.length > documentCategories.length) throw new WorkspaceError(400, "Select valid document categories.")
      const requirements = categories.map((category) => ({ ...categoryParts(category), employee_id: employeeId, id: randomUUID() }))
      state.employees.push(employee)
      state.requirements.push(...requirements)
      return { payload: { employeeId }, audit: ["EMPLOYEE_CREATE", `Created employee ${employeeId}`] }
    }
    case "PUT employee/location": {
      const employee = findRecord(state.employees, field(body.empId, "employee ID"), "Employee")
      employee.file_location = oneOf(body.location, storageLocations, "storage location")
      return { payload: { employee }, audit: ["DOCUMENT_LOCATION_UPDATE", `Updated storage for employee ${employee.id}`] }
    }
    case "PUT document/status": {
      const document = findRecord(state.documents, field(body.fileId, "document ID"), "Document")
      const status = oneOf(body.newStatus, ["Active", "Inactive"], "document status")
      if (status === "Active") activate(state, document)
      else document.status = status
      return { payload: { document: documentSummary(state, document) }, audit: ["DOCUMENT_STATUS_CHANGE", `Marked a document ${status.toLowerCase()} for ${document.employee_id}`] }
    }
    case "POST reqdoc/addCategory": {
      const employee = findRecord(state.employees, field(body.employeeId, "employee ID"), "Employee")
      const category = categoryParts(body.category)
      if (state.requirements.some((req) => req.employee_id === employee.id && req.category_code === category.category_code)) throw new WorkspaceError(409, "This document category is already required.")
      state.requirements.push({ ...category, id: randomUUID(), employee_id: employee.id })
      return { payload: { documents: requirementsFor(state, employee.id) }, audit: ["DOCUMENT_CATEGORY_ADD", `Added a requirement for ${employee.id}`] }
    }
    case "GET reqdoc/inactive": {
      const employee = findRecord(state.employees, id ?? "", "Employee")
      const category = categoryParts(secondId)
      const documents = state.documents.filter((doc) => doc.employee_id === employee.id && doc.category_code === category.category_code && doc.status === "Inactive")
      return { payload: { documents: documents.map((doc) => documentSummary(state, doc)) } }
    }
    case "POST search/documents":
    case "POST search/employees":
      return search(state, action, (body.params ?? {}) as Fields)
    case "GET logs/getAll": {
      if (actor.role !== "admin") throw new WorkspaceError(403, "Administrator access is required.")
      const query = new URL(request.url).searchParams
      const limit = Math.min(100, Math.max(1, Number(query.get("limit")) || 10))
      const offset = Math.max(0, parseInt(query.get("cursor") ?? "", 10) || 0)
      const logs = state.logs.filter((log) => includes(query.get("searchTerm"), log.message, log.performedBy, log.actionType) &&
        exactFilter(log.actionType, query.get("actionType")) && dateRange(log.timestamp, query.get("fromDate"), query.get("toDate")))
      return { payload: { logs: logs.slice(offset, offset + limit), hasMore: offset + limit < logs.length, nextCursor: String(offset + limit) } }
    }
  }
  if (area === "employee" && method === "PUT" && !id) {
    const employee = findRecord(state.employees, action, "Employee")
    for (const key of ["designation", "department", "grade", "status"] as const) {
      if (body[key] !== undefined) employee[key] = field(body[key], key)
    }
    return { payload: { employee }, audit: ["EMPLOYEE_UPDATE", `Updated employee ${employee.id}`] }
  }
  if (area === "document" && method === "GET" && !id) {
    findRecord(state.employees, action, "Employee")
    return { payload: { fileArray: state.documents.filter((doc) => doc.employee_id === action).map((doc) => documentSummary(state, doc)) } }
  }
  if (area === "reqdoc" && method === "GET" && !id) {
    findRecord(state.employees, action, "Employee")
    return { payload: { documents: requirementsFor(state, action) } }
  }
  if (area === "reqdoc" && method === "DELETE" && !id) {
    const requirement = findRecord(state.requirements, action, "Document requirement")
    state.requirements = state.requirements.filter((entry) => entry.id !== requirement.id)
    return { payload: {}, audit: ["DOCUMENT_CATEGORY_DELETE", `Removed a requirement for ${requirement.employee_id}`] }
  }
  throw new WorkspaceError(404, "This operation is unavailable.")
}

export function serveFile(state: Workspace, [area, action, id]: string[], verified: boolean) {
  if (action === "download" && !verified) throw new WorkspaceError(403, "Confirm your password before downloading.")
  if (area === "employee") {
    const employee = findRecord(state.employees, id, "Employee")
    const entries = Object.fromEntries(state.documents.filter((doc) => doc.employee_id === id)
      .map((doc) => [`${doc.category_code}-${doc.id}.pdf`, Uint8Array.from(Buffer.from(doc.content, "base64"))]))
    if (!Object.keys(entries).length) throw new WorkspaceError(404, "This employee has no documents.")
    return fileResponse(new Uint8Array(zipSync(entries)), "application/zip", `${employee.id}-documents.zip`, "attachment")
  }
  const document = findRecord(state.documents, id, "Document")
  return fileResponse(Uint8Array.from(Buffer.from(document.content, "base64")), "application/pdf", `${document.id}.pdf`, action === "download" ? "attachment" : "inline")
}

function fileResponse(bytes: Uint8Array<ArrayBuffer>, type: string, filename: string, disposition: string) {
  return new Response(bytes, { headers: {
    "Content-Type": type, "Content-Disposition": `${disposition}; filename="${filename}"`,
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } })
}
