"use client"


import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { LayoutDashboard, Users, Upload, LogOut, UserCog, Search, ClipboardList } from "lucide-react"
import { useAuth } from "@/context/Authcontext"
import { useToast } from "@/hooks/use-toast"

interface UserDrawerProps {
  isOpen: boolean
  onClose: () => void
}

export function UserDrawer({ isOpen, onClose }: UserDrawerProps) {
  const router = useRouter()
  const pathname = usePathname()
  const auth = useAuth()
  const user = auth?.user
  const isAdmin = user?.role === "admin"
  const isEmployee = user?.role === "employee"
  const { toast } = useToast()
  const pages = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/dashboard/employees", label: isEmployee ? "My Documents" : "Employee List", icon: Users },
    ...(!isEmployee ? [
      { href: "/dashboard/upload", label: "Upload Document", icon: Upload },
      { href: "/dashboard/search", label: "Advanced Search", icon: Search },
    ] : []),
    ...(isAdmin ? [
      { href: "/dashboard/logs", label: "Log Reports", icon: ClipboardList },
      { href: "/dashboard/users", label: "User Management", icon: UserCog },
    ] : []),
  ]

  const handleLogout = async () => {
    try{
      await auth?.logout()
      router.replace("/")
      
      toast({
        title: "Logout successful",
        description: "You have been signed out.",
        variant: "success",
      })
    } catch (error) {
      toast({
        title: "Logout failed",
        description: "There was a problem signing you out.",
        variant: "destructive",
      })
      console.error("Logout error:", error)
    }
  }
  return (
    <Sheet open={isOpen} onOpenChange={onClose}>
      <SheetContent side="right" className="w-[280px] sm:w-[350px]">
        <SheetHeader className="pb-6">
          <SheetTitle>Menu</SheetTitle>
        </SheetHeader>

        <div className="mb-6">
          <div className="flex items-center gap-3 rounded-lg border p-4">
            <Avatar className="h-12 w-12">
              <AvatarFallback>{user?.name?.charAt(0) || "H"}</AvatarFallback>
            </Avatar>
            <div>
              <p className="font-medium text-lg">{user?.name || "User"}</p>
              <p className="text-sm text-muted-foreground">{isAdmin ? "Admin" : isEmployee ? "Employee" : "HR"}</p>
            </div>
          </div>
        </div>
        <nav aria-label="Workspace" className="flex flex-col gap-2">
          {pages.map(({ href, label, icon: Icon }) => (
            <Button key={href} asChild variant={pathname === href ? "secondary" : "ghost"} className="w-full justify-start">
              <Link href={href} onClick={onClose} aria-current={pathname === href ? "page" : undefined}>
                <Icon aria-hidden="true" className="mr-2 h-5 w-5" />
                {label}
              </Link>
            </Button>
          ))}

          <div className="mt-auto pt-6">
            <Button
              variant="outline"
              className="w-full justify-start text-destructive hover:text-destructive"
              onClick={handleLogout}
            >
              <LogOut className="mr-2 h-5 w-5" />
              Logout
            </Button>
          </div>
        </nav>
      </SheetContent>
    </Sheet>
  )
}

