"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  addTeamMember,
  setTeamRole,
  type TeamMember,
  type TeamRole,
} from "@/lib/team-actions"

const ROLE_LABELS: Record<TeamRole, string> = {
  admin: "Admin",
  editor: "Photographer",
  user: "No access",
}

const ROLE_HELP: Record<TeamRole, string> = {
  admin: "Everything, including publishing galleries and managing this team.",
  editor: "Creates galleries and uploads photos. An admin reviews and publishes them.",
  user: "Can't open the admin at all.",
}

interface TeamManagerProps {
  members: TeamMember[]
  currentUserId: string
}

export function TeamManager({ members, currentUserId }: TeamManagerProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null)
  const [newRole, setNewRole] = useState<TeamRole>("editor")
  const [busyId, setBusyId] = useState<string | null>(null)

  const changeRole = (member: TeamMember, role: TeamRole) => {
    if (role === member.role) return
    setBusyId(member.id)
    setMessage(null)
    startTransition(async () => {
      const result = await setTeamRole(member.id, role)
      setBusyId(null)
      if (result.ok) {
        setMessage({ type: "ok", text: `${member.name} is now: ${ROLE_LABELS[role]}.` })
        router.refresh()
      } else {
        setMessage({ type: "error", text: result.error || "Something went wrong." })
      }
    })
  }

  const add = (formData: FormData) => {
    setMessage(null)
    startTransition(async () => {
      const result = await addTeamMember(formData)
      if (result.ok) {
        setMessage({
          type: "ok",
          text: "Account created. Send them the login link and temporary password privately.",
        })
        ;(document.getElementById("add-member-form") as HTMLFormElement | null)?.reset()
        setNewRole("editor")
        router.refresh()
      } else {
        setMessage({ type: "error", text: result.error || "Something went wrong." })
      }
    })
  }

  return (
    <div className="space-y-10">
      {message && (
        <div
          className={
            message.type === "ok"
              ? "rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-foreground"
              : "rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
          }
        >
          {message.text}
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">People</h2>
        <div className="border border-border rounded-lg divide-y divide-border">
          {members.map((m) => (
            <div key={m.id} className="flex flex-col sm:flex-row sm:items-center gap-3 p-4">
              <div className="flex-1 min-w-0">
                <p className="font-medium text-foreground truncate">
                  {m.name}
                  {m.id === currentUserId && (
                    <span className="ml-2 text-xs text-muted-foreground">(you)</span>
                  )}
                </p>
                <p className="text-sm text-muted-foreground truncate">{m.email}</p>
              </div>
              <div className="flex items-center gap-2">
                {busyId === m.id && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                <select
                  value={m.role}
                  disabled={isPending || m.id === currentUserId}
                  onChange={(e) => changeRole(m, e.target.value as TeamRole)}
                  className="bg-background border border-border rounded-md px-3 py-2 text-sm text-foreground disabled:opacity-60"
                  aria-label={`Access for ${m.name}`}
                >
                  {(Object.keys(ROLE_LABELS) as TeamRole[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
        <ul className="text-xs text-muted-foreground space-y-1">
          {(Object.keys(ROLE_LABELS) as TeamRole[]).map((r) => (
            <li key={r}>
              <span className="text-foreground">{ROLE_LABELS[r]}:</span> {ROLE_HELP[r]}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <UserPlus className="h-5 w-5 text-muted-foreground" />
          Add a photographer or admin
        </h2>
        <form id="add-member-form" action={add} className="grid gap-4 sm:grid-cols-2 max-w-2xl">
          <div className="space-y-2">
            <Label htmlFor="member-name">Name</Label>
            <Input id="member-name" name="name" required placeholder="Their name" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="member-email">Email</Label>
            <Input id="member-email" name="email" type="email" required placeholder="name@example.com" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="member-password">Temporary password</Label>
            <Input
              id="member-password"
              name="password"
              type="text"
              required
              minLength={8}
              autoComplete="off"
              placeholder="At least 8 characters"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="member-role">Access</Label>
            <select
              id="member-role"
              name="role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as TeamRole)}
              className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-foreground"
            >
              <option value="editor">Photographer</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="sm:col-span-2 flex items-center gap-3">
            <Button type="submit" disabled={isPending} className="bg-[--gold] text-black hover:bg-[--gold]/90">
              {isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Create account
            </Button>
            <p className="text-xs text-muted-foreground">
              They sign in at nazaara.live/admin/auth with this email and password.
            </p>
          </div>
        </form>
      </section>
    </div>
  )
}
