export type WorkspaceRole = "admin" | "HR" | "employee"

export const demoAccounts = {
  admin: { username: "demo-admin", password: "WorkspaceDemo1!", role: "admin" },
  hr: { username: "demo-hr", password: "WorkspaceDemo1!", role: "HR" },
  employee: { username: "demo-employee", password: "EmployeeDemo1!", role: "employee" },
} as const
