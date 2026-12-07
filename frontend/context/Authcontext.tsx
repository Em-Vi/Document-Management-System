"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { checkAuthStatus, loginUser, logoutUser } from "@/helpers/api-communicators"

type User = Awaited<ReturnType<typeof loginUser>>
type Auth = {
  user: User | null
  isLoggedIn: boolean
  isLoading: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<Auth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let active = true
    checkAuthStatus()
      .then((profile) => { if (active) setUser(profile) })
      .catch(() => {})
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [])

  async function login(username: string, password: string) {
    setUser(await loginUser(username, password))
  }

  async function logout() {
    await logoutUser()
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, isLoggedIn: Boolean(user), isLoading, login, logout }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
