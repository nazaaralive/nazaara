import Link from "next/link"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { desc, eq, sql } from "drizzle-orm"
import { CheckCircle2, Clock, ExternalLink, LogOut, Plus } from "lucide-react"
import { db } from "@/db/drizzle"
import { galleries, galleryImages } from "@/db/schema"
import { auth } from "@/lib/auth"
import { requireStaff } from "@/lib/admin-utils"
import { Button } from "@/components/ui/button"

export const revalidate = 0

async function signOutAction() {
  "use server"
  await auth.api.signOut({ headers: await headers() })
  redirect("/admin/auth")
}

/**
 * Home page for photographers (role "editor"): the galleries they created.
 * Pending ones can still be edited; published ones are locked and link to the
 * public page instead.
 */
export default async function MyGalleriesPage() {
  const staff = await requireStaff()

  const rows = await db
    .select({
      id: galleries.id,
      slug: galleries.slug,
      title: galleries.title,
      date: galleries.date,
      status: galleries.status,
      imageCount: sql<number>`COUNT(${galleryImages.id})::int`,
    })
    .from(galleries)
    .leftJoin(galleryImages, eq(galleryImages.galleryId, galleries.id))
    .where(eq(galleries.createdBy, staff.id))
    .groupBy(galleries.id)
    .orderBy(desc(galleries.createdAt))

  const formatDate = (d: Date) =>
    new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })

  return (
    <div className="min-h-screen bg-background p-4 sm:p-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground">My galleries</h1>
            <p className="text-muted-foreground mt-2">
              Hi {staff.name}. Create a gallery and upload your photos; the Nazaara team will
              review and publish it.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {staff.role === "admin" && (
              <Link href="/admin">
                <Button variant="outline">Dashboard</Button>
              </Link>
            )}
            <form action={signOutAction}>
              <Button type="submit" variant="outline">
                <LogOut className="h-4 w-4 mr-2" />
                Sign out
              </Button>
            </form>
          </div>
        </div>

        <Link href="/admin/galleries/new">
          <Button className="mb-8 bg-[--gold] text-black hover:bg-[--gold]/90">
            <Plus className="h-4 w-4 mr-2" />
            New gallery
          </Button>
        </Link>

        {rows.length === 0 ? (
          <p className="text-muted-foreground">You haven&apos;t created any galleries yet.</p>
        ) : (
          <div className="border border-border rounded-lg divide-y divide-border">
            {rows.map((g) => {
              const published = g.status === "published"
              const href = published ? `/galleries/${g.slug}` : `/admin/galleries/${g.slug}`
              return (
                <Link
                  key={g.id}
                  href={href}
                  className="flex items-center justify-between gap-4 p-4 hover:bg-accent/5 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">{g.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatDate(g.date)} · {g.imageCount} photo{g.imageCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  {published ? (
                    <span className="flex items-center gap-1.5 text-xs text-emerald-500 whitespace-nowrap">
                      <CheckCircle2 className="h-4 w-4" />
                      Published
                      <ExternalLink className="h-3 w-3" />
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-xs text-amber-500 whitespace-nowrap">
                      <Clock className="h-4 w-4" />
                      Waiting for review
                    </span>
                  )}
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
