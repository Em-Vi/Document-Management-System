"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AlertCircle } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useAuth } from "@/context/Authcontext"
import { DmsLogo } from "@/components/dms-logo"
import { demoAccounts } from "@/lib/demo-accounts"

export function LoginForm() {
  const router = useRouter()
  const auth = useAuth()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const disabled = isLoading || auth?.isLoading

  useEffect(() => {
    if (auth?.isLoggedIn) router.replace("/dashboard")
  }, [auth?.isLoggedIn, router])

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

  const panelClass = "w-full max-w-md space-y-5 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-8"

  return (
    <>
      <section aria-labelledby="demo-heading" className={panelClass}>
        <div className="space-y-3">
          <DmsLogo />
          <h1 id="demo-heading" className="text-2xl font-bold tracking-tight">Document Workspace</h1>
          <p className="text-sm text-muted-foreground">Try a temporary demo workspace with fictional employee records and documents.</p>
        </div>
        <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
          <Button type="button" disabled={disabled} onClick={() => signIn(demoAccounts.hr.username, demoAccounts.hr.password)}>
            Try as HR
          </Button>
          <Button type="button" disabled={disabled} variant="outline" onClick={() => signIn(demoAccounts.employee.username, demoAccounts.employee.password)}>
            Try as Employee
          </Button>
        </div>
      </section>

      {error && (
        <Alert variant="destructive" className="w-full max-w-md">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <form aria-labelledby="sign-in-heading" onSubmit={(event) => { event.preventDefault(); void signIn(username, password) }} className={panelClass}>
        <h2 id="sign-in-heading" className="text-lg font-semibold tracking-tight">Sign in with an account</h2>
        <div className="space-y-2">
          <Label htmlFor="username">Username</Label>
          <Input
            id="username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </div>
        <Button type="submit" className="w-full" variant="outline" disabled={disabled}>
          {isLoading ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </>
  )
}

