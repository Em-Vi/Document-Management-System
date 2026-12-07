import { LoginForm } from "@/components/login-form"

export default function LoginPage() {
  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center gap-4 bg-neutral-50 px-4 py-10">
      <LoginForm />
    </main>
  )
}

