import { createHash, randomBytes, randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { demoAccounts } from "@/lib/demo-accounts"
import { field, jsonFields, runOperation, serveFile } from "@/lib/server/operations"
import {
  type Account, type Workspace, WorkspaceError,
  makeDemoAccount, readWorkspace, saveWorkspace, seedWorkspace, verifyPassword, workspaceSeconds,
} from "@/lib/server/workspace"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const workspaceCookie = "dms_workspace"
const sessionCookie = "dms_session"
const tokenPattern = /^[a-f0-9]{64}$/
const randomToken = () => randomBytes(32).toString("hex")
const tokenDigest = (token: string) => createHash("sha256").update(token).digest("hex")
const json = (value: unknown, status = 200) => NextResponse.json(value, {
  status, headers: { "Cache-Control": "private, no-store" },
})

function setCookie(response: NextResponse, name: string, value: string, maxAge = workspaceSeconds) {
  response.cookies.set(name, value, { maxAge, httpOnly: true, sameSite: "lax", secure: process.env.VERCEL === "1", path: "/" })
}

function userProfile(account: Account) {
  return { user: { id: account.id, name: account.username, role: account.role } }
}

function audit(workspace: Workspace, account: Account, actionType: string, message: string) {
  workspace.logs.unshift({
    id: randomUUID(), user_id: account.id, performedBy: account.username,
    actionType, message, timestamp: new Date().toISOString(), status: "SUCCESS", ip_address: "",
  })
  workspace.logs = workspace.logs.slice(0, 300)
}

function employeeView(state: Workspace, employeeId: string) {
  return {
    ...state,
    employees: state.employees.filter((employee) => employee.id === employeeId),
    documents: state.documents.filter((document) => document.employee_id === employeeId),
    requirements: state.requirements.filter((requirement) => requirement.employee_id === employeeId),
  }
}

function requireSameOrigin(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") === "cross-site") throw new WorkspaceError(403, "Cross-site requests are blocked.")
  const origin = request.headers.get("origin")
  if (origin && new URL(origin).host !== request.nextUrl.host && new URL(origin).host !== request.headers.get("host")) {
    throw new WorkspaceError(403, "Cross-site requests are blocked.")
  }
}

type Context = { params: Promise<{ path: string[] }> }

async function handle(request: NextRequest, { params }: Context) {
  const path = (await params).path
  const [area, action, id] = path
  try {
    requireSameOrigin(request)
    if (request.method === "GET" && path.join("/") === "health") return json({ status: "ok" })
    let workspaceId = request.cookies.get(workspaceCookie)?.value ?? ""
    const stored = tokenPattern.test(workspaceId) ? await readWorkspace(workspaceId) : undefined
    const token = request.cookies.get(sessionCookie)?.value ?? ""
    const digest = tokenPattern.test(token) ? tokenDigest(token) : ""

    if (request.method === "POST" && path.join("/") === "auth/login") {
      const body = await jsonFields(request)
      const username = field(body.username, "username").toLowerCase()
      const password = typeof body.password === "string" && body.password.length <= 128 ? body.password : ""
      const demo = Object.values(demoAccounts).find((entry) => entry.username === username && entry.password === password)
      if (!stored && !demo) throw new WorkspaceError(401, "Invalid username or password.")
      const state = stored?.state ?? seedWorkspace()
      let account = state.accounts.find((entry) => entry.username.toLowerCase() === username)
      if (!account && demo?.role === "employee") {
        account = makeDemoAccount(demo)
        state.accounts.push(account)
      }
      if (!account || account.status !== "Active" || !verifyPassword(password, account.password)) {
        throw new WorkspaceError(401, "Invalid username or password.")
      }
      if (!stored) workspaceId = randomToken()
      for (const [key, session] of Object.entries(state.sessions)) {
        if (session.expires <= Date.now() || key === digest) delete state.sessions[key]
      }
      const newToken = randomToken()
      state.sessions[tokenDigest(newToken)] = { userId: account.id, expires: Date.now() + workspaceSeconds * 1000 }
      audit(state, account, "USER_LOGIN", "Signed in")
      await saveWorkspace(workspaceId, state, stored?.revision)
      const response = json(userProfile(account))
      setCookie(response, workspaceCookie, workspaceId)
      setCookie(response, sessionCookie, newToken)
      return response
    }

    const session = stored?.state.sessions[digest]
    const account = stored?.state.accounts.find((entry) => entry.id === session?.userId && entry.status === "Active")
    if (!stored || !account || !session || session.expires <= Date.now()) throw new WorkspaceError(401, "Sign in to continue.")
    const { state, revision } = stored

    if (request.method === "GET" && path.join("/") === "auth/check") return json(userProfile(account))
    if (request.method === "POST" && path.join("/") === "auth/logout") {
      delete state.sessions[digest]
      audit(state, account, "USER_LOGOUT", "Signed out")
      await saveWorkspace(workspaceId, state, revision)
      const response = json({})
      setCookie(response, sessionCookie, "", 0)
      return response
    }
    if (request.method === "POST" && path.join("/") === "auth/verify-password") {
      const { password } = await jsonFields(request)
      const verified = typeof password === "string" && password.length <= 128 && verifyPassword(password, account.password)
      if (verified) {
        session.verifiedUntil = Date.now() + 120_000
        await saveWorkspace(workspaceId, state, revision)
      }
      return json({ verified })
    }
    const employeeOnly = account.role === "employee"
    if (employeeOnly && (!account.employeeId || request.method !== "GET" || !["dashboard", "employee", "document", "reqdoc"].includes(area))) {
      throw new WorkspaceError(403, "Employee access is limited to your own record and documents.")
    }
    const visibleState = employeeOnly ? employeeView(state, account.employeeId!) : state
    if (request.method === "GET" && id && path.length === 3 &&
        ((area === "document" && ["open", "download"].includes(action)) || (area === "employee" && action === "download"))) {
      return serveFile(visibleState, path, (session.verifiedUntil ?? 0) > Date.now())
    }

    const { payload, audit: entry } = await runOperation(visibleState, account, request, path)
    if (entry) {
      audit(state, account, ...entry)
      await saveWorkspace(workspaceId, state, revision)
    }
    return json(payload)
  } catch (error) {
    if (error instanceof WorkspaceError) return json({ message: error.message }, error.status)
    console.error("Document workspace operation failed", { area, action, error: error instanceof Error ? error.name : "unknown" })
    return json({ message: "The workspace is temporarily unavailable. Try again shortly." }, 500)
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE }
