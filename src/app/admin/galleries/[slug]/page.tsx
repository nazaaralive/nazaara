import { redirect } from "next/navigation"
import { ArrowLeft, CheckCircle2, Clock, EyeOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getGalleryBySlug, publishGallery, unpublishGallery } from "@/lib/admin-actions"
import { requireStaff } from "@/lib/admin-utils"
import { SuccessToast } from "@/components/admin/success-toast"
import { GalleryFormV2 } from "@/components/admin/gallery-form-v2"

interface PageProps {
  params: Promise<{
    slug: string
  }>
}

export const revalidate = 0

export default async function GalleryEditPage({ params }: PageProps) {
  const staff = await requireStaff()
  const isAdmin = staff.role === "admin"
  const backHref = isAdmin ? "/admin?tab=galleries" : "/admin/my-galleries"

  const { slug } = await params
  if (!slug) {
    redirect(backHref)
  }

  // For photographers this returns null unless the gallery is their own and
  // not yet published.
  const gallery = await getGalleryBySlug(slug)
  if (!gallery) {
    redirect(backHref)
  }

  const isPendingReview = gallery.status === "pending"

  return (
    <div className="min-h-screen bg-background">
      <SuccessToast />
      {/* Header */}
      <div className="border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <a href={backHref}>
                <Button variant="ghost" size="sm">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back
                </Button>
              </a>
              <div>
                <h1 className="text-2xl font-bold text-foreground">Edit Gallery</h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {gallery.title} • {gallery.images.length} image
                  {gallery.images.length !== 1 ? "s" : ""}
                </p>
              </div>
            </div>

            {/* Image count badge */}
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-muted text-muted-foreground text-sm font-medium rounded-full">
                {gallery.images.length} Image{gallery.images.length !== 1 ? "s" : ""}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Review status */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-6">
        {isPendingReview ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
            <div className="flex items-start gap-3">
              <Clock className="h-5 w-5 text-amber-500 mt-0.5 shrink-0" />
              <div>
                <p className="font-medium text-foreground">Waiting for review: not on the website yet</p>
                <p className="text-sm text-muted-foreground">
                  {isAdmin
                    ? "Check the photos, remove any you don't want, pick the cover and save. Then publish."
                    : "The Nazaara team will review your photos and publish the gallery. You can keep adding photos until then."}
                </p>
              </div>
            </div>
            {isAdmin && (
              <form action={publishGallery}>
                <input type="hidden" name="galleryId" value={gallery.id} />
                <Button type="submit" className="bg-[--gold] text-black hover:bg-[--gold]/90 whitespace-nowrap">
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                  Publish gallery
                </Button>
              </form>
            )}
          </div>
        ) : (
          isAdmin && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border p-3">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                Live on the website
              </p>
              <form action={unpublishGallery}>
                <input type="hidden" name="galleryId" value={gallery.id} />
                <Button type="submit" variant="outline" size="sm">
                  <EyeOff className="h-4 w-4 mr-2" />
                  Unpublish
                </Button>
              </form>
            </div>
          )
        )}
      </div>

      {/* Form */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8">
        <GalleryFormV2 mode="edit" gallery={gallery} />
      </div>
    </div>
  )
}
