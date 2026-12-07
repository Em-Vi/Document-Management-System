import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto"
import { BlobPreconditionFailedError, get, put } from "@vercel/blob"
import { demoAccounts, type WorkspaceRole } from "@/lib/demo-accounts"

export type Employee = {
  id: string
  name: string
  department: string
  created_at: string
  designation: string
  grade: string
  status: string
  file_location: string
}

export type DocumentRecord = {
  id: string
  employee_id: string
  category: string
  category_code: string
  status: "Active" | "Inactive"
  uploaded_at: string
  uploaded_by: string
  content: string
}

export type Requirement = Pick<DocumentRecord, "id" | "employee_id" | "category" | "category_code">
export type Account = {
  id: string
  username: string
  password: string
  role: WorkspaceRole
  employeeId?: string
  phone: string
  status: "Active" | "Suspended"
  created_at: string
}

export type Log = {
  id: string
  user_id: string
  performedBy: string
  actionType: string
  message: string
  timestamp: string
  status: "SUCCESS"
  ip_address: string
}

export type Workspace = {
  accounts: Account[]
  employees: Employee[]
  documents: DocumentRecord[]
  requirements: Requirement[]
  sessions: Record<string, { userId: string; expires: number; verifiedUntil?: number }>
  logs: Log[]
}

export const workspaceSeconds = 24 * 60 * 60
const demoEmployeeId = "9000001"

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex")
  return salt + ":" + scryptSync(password, salt, 32).toString("hex")
}

export function verifyPassword(password: string, hash: string) {
  const [salt, key] = hash.split(":")
  return timingSafeEqual(scryptSync(password, salt, 32), Buffer.from(key, "hex"))
}

export function makeDemoAccount(demo: (typeof demoAccounts)[keyof typeof demoAccounts]): Account {
  return {
    id: randomUUID(), username: demo.username, role: demo.role,
    ...(demo.role === "employee" && { employeeId: demoEmployeeId }),
    password: hashPassword(demo.password), phone: "", status: "Active", created_at: new Date().toISOString(),
  }
}

function samplePdf() {
  const content = "BT /F1 20 Tf 72 710 Td (Synthetic onboarding document) Tj 0 -34 Td /F1 12 Tf (Created for the portfolio demo. No employee data.) Tj ET"
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ]
  let pdf = "%PDF-1.4\n"
  const offsets = objects.map((object, index) => {
    const offset = pdf.length
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`
    return offset.toString().padStart(10, "0") + " 00000 n \n"
  })
  return Buffer.from(pdf + `xref\n0 6\n0000000000 65535 f \n${offsets.join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`).toString("base64")
}

export function seedWorkspace(): Workspace {
  const date = new Date().toISOString()
  const accounts = Object.values(demoAccounts).map(makeDemoAccount)
  const employees: Employee[] = [
    { id: demoEmployeeId, name: "Alex Rivera", department: "Operations", designation: "Coordinator", grade: "2", created_at: "2025-03-10", status: "Active", file_location: "Digital Archive" },
    { id: "9000002", name: "Morgan Ellis", department: "Finance", designation: "Analyst", grade: "3", created_at: "2025-07-14", status: "Active", file_location: "Records Desk" },
  ]
  const content = samplePdf()
  return {
    accounts, employees, sessions: {}, logs: [],
    requirements: [
      { id: randomUUID(), employee_id: "9000001", category: "Onboarding Checklist", category_code: "ONB" },
      { id: randomUUID(), employee_id: "9000001", category: "Training Certificate", category_code: "TRN" },
      { id: randomUUID(), employee_id: "9000002", category: "Employment Agreement", category_code: "AGR" },
    ],
    documents: [
      { id: randomUUID(), employee_id: "9000001", category: "Onboarding Checklist", category_code: "ONB", status: "Active", uploaded_at: date, uploaded_by: "demo-hr", content },
      { id: randomUUID(), employee_id: "9000001", category: "Training Certificate", category_code: "TRN", status: "Inactive", uploaded_at: date, uploaded_by: "demo-admin", content },
    ],
  }
}

type StoredWorkspace = { state: Workspace; revision: string }
const local = globalThis as typeof globalThis & { documentWorkspaces?: Map<string, StoredWorkspace & { expires: number }> }
const localWorkspaces = local.documentWorkspaces ??= new Map()
const pathname = (id: string) => `workspaces/${id}.json`
const hosted = () => process.env.VERCEL === "1"

export async function readWorkspace(id: string): Promise<StoredWorkspace | undefined> {
  if (hosted()) {
    const result = await get(pathname(id), {
      access: "private",
      useCache: false,
      // Compressed reads return weak ETags that cannot guard a conditional write.
      headers: { "Accept-Encoding": "identity" },
    })
    if (result?.statusCode !== 200) return undefined
    return { state: await new Response(result.stream).json(), revision: result.blob.etag }
  }
  const stored = localWorkspaces.get(id)
  if (stored && stored.expires > Date.now()) return structuredClone(stored)
  localWorkspaces.delete(id)
}

export async function saveWorkspace(id: string, state: Workspace, revision?: string) {
  const serialized = JSON.stringify(state)
  if (Buffer.byteLength(serialized) > 3_500_000) throw new WorkspaceError(413, "This workspace has reached its storage limit.")
  if (hosted()) {
    try {
      await put(pathname(id), serialized, {
        access: "private", contentType: "application/json", ttlDays: 1,
        allowOverwrite: Boolean(revision), ifMatch: revision,
      })
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) throw new WorkspaceError(409, "The workspace changed. Refresh and try again.")
      throw error
    }
    return
  }
  if (localWorkspaces.get(id)?.revision !== revision) throw new WorkspaceError(409, "The workspace changed. Refresh and try again.")
  for (const [key, entry] of localWorkspaces) {
    if (entry.expires <= Date.now()) localWorkspaces.delete(key)
  }
  localWorkspaces.set(id, { state: structuredClone(state), revision: randomUUID(), expires: Date.now() + workspaceSeconds * 1000 })
}

export class WorkspaceError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}
