"use client"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Files } from "lucide-react"
import Link from "next/link"
import { useAuth } from "@/context/Authcontext"

interface HeaderProps {
  onAvatarClick: () => void
}


export function Header({ onAvatarClick }: HeaderProps) {

  const auth = useAuth()
  const user = auth?.user


  return (
    <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b bg-white px-6 shadow-sm">
      <Link href="/dashboard" className="flex items-center gap-2">
        <span className="rounded-lg bg-indigo-700 p-2 text-white"><Files aria-hidden="true" className="size-5" /></span>
        <span className="font-semibold tracking-tight">Document Workspace</span>
      </Link>

      <nav aria-label="Workspace" className="hidden items-center gap-6 text-sm sm:flex">
        <Link className="hover:underline" href="/dashboard/employees">Employees</Link>
        <Link className="hover:underline" href="/dashboard/upload">Upload</Link>
        <Link className="hover:underline" href="/dashboard/search">Search</Link>
      </nav>

      <button
        onClick={onAvatarClick}
        className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
        aria-label="Open user menu"
      >
        <Avatar className="h-10 w-10 cursor-pointer transition-transform hover:scale-105">
          <AvatarFallback>{user?.name?.charAt(0) || "U"}</AvatarFallback>
        </Avatar>
      </button>
    </header>
  )
}

