"use client"

import type React from "react"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AlertCircle } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useAuth } from "@/context/Authcontext"

export function LoginForm() {
  const router = useRouter()
  const auth= useAuth()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  const signIn = async (name: string, secret: string) => {
    if (!auth) return
    setError("")
    setIsLoading(true)
    
    try {
      await auth.login(name, secret)
      router.replace("/dashboard")
    } catch (error) {
      setError(error instanceof Error ? error.message : "Sign-in failed. Try again.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form onSubmit={(event) => { event.preventDefault(); void signIn(username, password) }} className="space-y-5">
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button type="button" disabled={isLoading || auth?.isLoading} className="bg-indigo-700 hover:bg-indigo-800" onClick={() => signIn("demo-admin", "WorkspaceDemo1!")}>Try as Admin</Button>
        <Button type="button" disabled={isLoading || auth?.isLoading} variant="outline" onClick={() => signIn("demo-hr", "WorkspaceDemo1!")}>Try as HR</Button>
      </div>
      <p className="text-xs text-muted-foreground">Demo password for downloads: <code>WorkspaceDemo1!</code></p>

      <div className="space-y-2">
        <Label htmlFor="username">Username</Label>
        <Input
          id="username"
          type="text"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
          placeholder="Enter your username"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Password</Label>        
        </div>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          placeholder="Enter your password"
        />
      </div>

      <Button type="submit" className="w-full" variant="outline" disabled={isLoading || auth?.isLoading}>
        {isLoading ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  )
}

