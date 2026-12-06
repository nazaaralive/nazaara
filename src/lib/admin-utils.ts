import { auth } from "@/lib/auth"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

interface SessionUser {
  id: string
  name: string
  email: string
  role?: string
}

export async function requireAdmin(): Promise<SessionUser> {
  const session = await auth.api.getSession({
    headers: await headers()
  })

  if (!session) {
    redirect("/admin/auth")
  }

  if (session.user.role !== "admin") {
    throw new Error("Access denied: Admin role required")
  }

  return session.user as SessionUser
}

export async function getAdminSession(): Promise<{ user: SessionUser; isAdmin: boolean } | null> {
  try {
    const session = await auth.api.getSession({
      headers: await headers()
    })

    if (!session) {
      return null
    }

    return {
      user: session.user as SessionUser,
      isAdmin: session.user.role === "admin"
    }
  } catch {
    return null
  }
}

export function checkAdminPermission(userRole?: string): boolean {
  return userRole === "admin"
}

/** Roles allowed into the admin at all. */
export type StaffRole = "admin" | "editor"

export interface StaffUser extends SessionUser {
  role: StaffRole
}

/**
 * Admins and photographers (role "editor"). Photographers are restricted further
 * inside each action: they may only create galleries and work on their own
 * galleries until an admin publishes them (see lib/admin-actions.ts).
 */
export async function requireStaff(): Promise<StaffUser> {
  const session = await auth.api.getSession({
    headers: await headers()
  })

  if (!session) {
    redirect("/admin/auth")
  }

  const role = session.user.role
  if (role !== "admin" && role !== "editor") {
    throw new Error("Access denied")
  }

  return { ...(session.user as SessionUser), role }
}
