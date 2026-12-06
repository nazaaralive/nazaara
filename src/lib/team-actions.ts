"use server"

import { db } from "@/db/drizzle"
import { user } from "@/db/auth-schema"
import { asc, eq } from "drizzle-orm"
import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import { requireAdmin } from "@/lib/admin-utils"

/**
 * Team management (admin-only). Roles:
 *   admin  - everything, including this page
 *   editor - "Photographer": creates galleries and uploads photos; an admin
 *            reviews and publishes them
 *   user   - no access to the admin at all
 * Public sign-up is disabled, so this page is the only way accounts are made.
 */
export type TeamRole = "admin" | "editor" | "user"
const ROLES: TeamRole[] = ["admin", "editor", "user"]

export interface TeamMember {
  id: string
  name: string
  email: string
  role: TeamRole
  createdAt: Date
}

export interface TeamActionResult {
  ok: boolean
  error?: string
}

function toRole(value: string | null | undefined): TeamRole {
  return ROLES.includes(value as TeamRole) ? (value as TeamRole) : "user"
}

export async function getTeam(): Promise<TeamMember[]> {
  await requireAdmin()
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    })
    .from(user)
    .orderBy(asc(user.createdAt))

  return rows.map((r) => ({ ...r, role: toRole(r.role), createdAt: new Date(r.createdAt) }))
}

export async function addTeamMember(formData: FormData): Promise<TeamActionResult> {
  await requireAdmin()

  const name = String(formData.get("name") ?? "").trim()
  const email = String(formData.get("email") ?? "").trim().toLowerCase()
  const password = String(formData.get("password") ?? "")
  const role = toRole(String(formData.get("role") ?? "editor"))

  if (!name || !email) return { ok: false, error: "Name and email are required." }
  if (password.length < 8) {
    return { ok: false, error: "The temporary password must be at least 8 characters." }
  }
  if (role === "user") return { ok: false, error: "Choose Photographer or Admin." }

  const existing = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1)
  if (existing[0]) {
    return {
      ok: false,
      error: "That email already has an account. Change its access in the list instead.",
    }
  }

  try {
    // Created through better-auth so the password is hashed properly. It is
    // created as a plain user, then given its role directly.
    const created = await auth.api.createUser({
      body: { email, password, name, role: "user" },
      headers: await headers(),
    })
    await db.update(user).set({ role, updatedAt: new Date() }).where(eq(user.id, created.user.id))
  } catch (error) {
    // Log only the message: the error object can include the submitted body.
    console.error("addTeamMember failed:", error instanceof Error ? error.message : "unknown error")
    return { ok: false, error: "Could not create the account. Please try again." }
  }

  revalidatePath("/admin/team")
  return { ok: true }
}

export async function setTeamRole(userId: string, role: TeamRole): Promise<TeamActionResult> {
  const me = await requireAdmin()
  if (!ROLES.includes(role)) return { ok: false, error: "Unknown role." }
  if (userId === me.id && role !== "admin") {
    return { ok: false, error: "You can't remove your own admin access." }
  }

  const [current] = await db.select({ role: user.role }).from(user).where(eq(user.id, userId)).limit(1)
  if (!current) return { ok: false, error: "That account no longer exists." }

  await db.update(user).set({ role, updatedAt: new Date() }).where(eq(user.id, userId))

  // When access is reduced, sign them out everywhere so it takes effect at once.
  const reduced =
    (current.role === "admin" && role !== "admin") || (current.role === "editor" && role === "user")
  if (reduced) {
    try {
      await auth.api.revokeUserSessions({ body: { userId }, headers: await headers() })
    } catch (error) {
      console.error("setTeamRole: could not revoke sessions:", error instanceof Error ? error.message : "unknown error")
    }
  }

  revalidatePath("/admin/team")
  return { ok: true }
}
