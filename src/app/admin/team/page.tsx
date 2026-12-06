import Link from "next/link"
import { ArrowLeft, Users } from "lucide-react"
import { requireAdmin } from "@/lib/admin-utils"
import { getTeam } from "@/lib/team-actions"
import { TeamManager } from "@/components/admin/team-manager"

export const revalidate = 0

export default async function TeamPage() {
  const me = await requireAdmin()
  const members = await getTeam()

  return (
    <div className="min-h-screen bg-background p-4 sm:p-8">
      <div className="max-w-4xl mx-auto">
        <Link
          href="/admin"
          className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-6 text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>

        <div className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground flex items-center gap-3">
            <Users className="h-7 w-7 text-[--gold]" />
            Team
          </h1>
          <p className="text-muted-foreground mt-2">
            Who can use the admin, and what they can do.
          </p>
        </div>

        <TeamManager members={members} currentUserId={me.id} />
      </div>
    </div>
  )
}
