import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/Authcontext";
import { Toaster } from "@/components/ui/toaster";

export const metadata: Metadata = {
  title: "Document Workspace",
  description: "A portfolio demo for managing employee records and documents.",
};



export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  
  return (
    <html lang="en">
      <body>
          <AuthProvider>{children}</AuthProvider>
          <Toaster />
      </body>
    </html>
  );
}
