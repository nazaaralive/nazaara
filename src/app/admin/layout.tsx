import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"

// Every page under /admin requires the admin role, except the sign-in page.
// middleware.ts passes the path in x-admin-pathname (always overwritten there,
// so a visitor can't fake it). This is only the front door: admin actions and
// data functions check again via requireAdmin() in lib/admin-utils.ts, because
// a layout check on its own can be bypassed.
const OPEN_PATHS = new Set(["/admin/auth"])

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const requestHeaders = await headers()
  const pathname = requestHeaders.get("x-admin-pathname") ?? ""

  if (!OPEN_PATHS.has(pathname)) {
    const session = await auth.api.getSession({ headers: requestHeaders })
    if (!session || session.user.role !== "admin") {
      redirect("/admin/auth")
    }
  }

  // The public site is all caps (body in app/globals.css). Admin stays in normal
  // case: slugs, URLs, emails and long descriptions are easier to check that way.
  return <div className="normal-case">{children}</div>
}
