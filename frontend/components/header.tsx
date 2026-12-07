"use client"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { DmsLogo } from "@/components/dms-logo"
import { useAuth } from "@/context/Authcontext"

interface HeaderProps {
  onAvatarClick: () => void
}


export function Header({ onAvatarClick }: HeaderProps) {

  const auth = useAuth()
  const user = auth?.user


  return (
    <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b bg-white px-6 shadow-sm">
      <div className="flex items-center gap-2">
        <DmsLogo />
        <span className="font-semibold tracking-tight">Document Workspace</span>
      </div>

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

