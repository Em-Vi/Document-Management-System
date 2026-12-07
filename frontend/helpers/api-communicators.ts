import type { WorkspaceRole } from "@/lib/demo-accounts"

type User = { id: string; name: string; role: WorkspaceRole }
type Filters = Record<string, unknown>
const endpoint = (path: string) => `/api/${path}`
const segment = encodeURIComponent

async function send(path: string, init?: RequestInit) {
  const response = await fetch(endpoint(path), { ...init, cache: "no-store" })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.message || `Request failed (${response.status}).`)
  }
  return response
}

async function json(path: string, method = "GET", data?: unknown) {
  const request: RequestInit = { method }
  if (data !== undefined) {
    request.headers = { "Content-Type": "application/json" }
    request.body = JSON.stringify(data)
  }
  return (await send(path, request)).json()
}

export const checkAuthStatus = async (): Promise<User> => (await json("auth/check")).user
export const loginUser = async (username: string, password: string): Promise<User> => (await json("auth/login", "POST", { username, password })).user
export const logoutUser = () => json("auth/logout", "POST")
export const verifyPassword = async (password: string): Promise<boolean> => (await json("auth/verify-password", "POST", { password })).verified
export const getDashboardStats = async () => (await json("dashboard/view")).data

export const fetchEmployees = () => json("employee/getAll")
export const createEmployee = (employee: {
  id: string; name: string; department: string; joinDate: string; fileLocation?: string;
  requireddocs: string[]; designation: string; grade: string
}) => json("employee/new", "POST", employee)
export const updateEmployeeDetails = (id: string, data: Partial<Record<"designation" | "grade" | "department" | "status", string>>) =>
  json(`employee/${segment(id)}`, "PUT", data)
export const updateDocumentLocation = (empId: string, location: string) => json("employee/location", "PUT", { empId, location })

export const fetchDocumentsByEmployeeId = async (id: string) => (await json(`document/${segment(id)}`)).fileArray
export const changeDocumentStatus = (fileId: string, newStatus: string) => json("document/status", "PUT", { fileId, newStatus })
export const documentViewUrl = (id: string) => endpoint(`document/open/${segment(id)}`)
export const viewDocument = async (id: string) => (await send(`document/open/${segment(id)}`)).blob()
export const getRequiredDocsByEmployeeId = async (id: string) => (await json(`reqdoc/${segment(id)}`)).documents
export const addDocumentCategory = (employeeId: string, category: string) => json("reqdoc/addCategory", "POST", { employeeId, category })
export const deleteRequiredDocument = (id: string) => json(`reqdoc/${segment(id)}`, "DELETE")
export const fetchInactiveDocuments = async (id: string, category: string) =>
  (await json(`reqdoc/inactive/${segment(id)}/${segment(category)}`)).documents

export async function uploadDocuments(employeeId: string, category: string, file: File) {
  const body = new FormData()
  body.append("employee_id", employeeId)
  body.append("category", category)
  body.append("file", file)
  const response = await send("document/upload", { method: "POST", body })
  return (await response.json()).file_metadata
}

async function download(path: string, name: string) {
  const file = await (await send(path)).blob()
  const url = URL.createObjectURL(file)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 5_000)
}

export const downloadEmployeeFiles = (id: string) => download(`employee/download/${segment(id)}`, `${id}-documents.zip`)
export const downloadSingleDocument = (id: string) => download(`document/download/${segment(id)}`, `${id}.pdf`)
export const searchDocuments = async (params: Filters) => (await json("search/documents", "POST", { params })).documents
export const searchEmployees = async (params: Filters) => (await json("search/employees", "POST", { params })).employees

export function fetchLogs(cursor?: string, limit = 10, filters?: {
  searchTerm?: string; actionType?: string; fromDate?: string; toDate?: string
}) {
  const query = new URLSearchParams({ limit: String(limit) })
  if (cursor) query.set("cursor", cursor)
  for (const [key, value] of Object.entries(filters ?? {})) {
    if (value && value !== "all") query.set(key, value)
  }
  return json(`logs/getAll?${query}`)
}

export const fetchAllUsers = async () => (await json("admin/allUser")).data
export const createUser = (username: string, password: string, phone: string) => json("admin/newUser", "POST", { username, password, phone })
export const deleteUser = (id: string) => json(`admin/${segment(id)}`, "DELETE")
export const changeUserStatus = (id: string, status: string) => json(`admin/status/${segment(id)}`, "PUT", { status })
export const resetUserPassword = (id: string, newPassword: string) => json(`admin/resetPassword/${segment(id)}`, "PUT", { newPassword })
