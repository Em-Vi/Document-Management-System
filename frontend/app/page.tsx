"use client"

import { LoginForm } from "@/components/login-form"
import { Files } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { useAuth } from "@/context/Authcontext"

export default function LoginPage() {
  const router = useRouter()
  const auth = useAuth()

  useEffect(() => {
    if (auth?.isLoggedIn) {
      router.replace("/dashboard")
    }
  }, [auth?.isLoggedIn, router])

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md space-y-7 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="space-y-3">
          <div className="inline-flex rounded-xl bg-indigo-700 p-3 text-white"><Files aria-hidden="true" className="size-6" /></div>
          <h1 className="text-2xl font-bold tracking-tight">Document Workspace</h1>
          <p className="text-sm text-muted-foreground">Explore employee records and document workflows with a private, temporary demo workspace. Use synthetic records and files.</p>
        </div>
        <LoginForm />
      </div>
    </main>
  )
}

