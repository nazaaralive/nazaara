"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Crop, Loader2, RotateCcw, X, ZoomIn } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useUploadThing } from "@/lib/uploadthing"
import { deleteUploadedFiles } from "@/lib/admin-actions"

// Same shape as the gallery cards on /galleries (aspect-[5/4]).
const ASPECT = 5 / 4
// Plenty for a full-width card on a retina screen, small enough to load fast.
const OUTPUT_WIDTH = 2000

interface GalleryCoverEditorProps {
  /** The gallery photo the cover is based on. Null if unknown (an older cropped cover). */
  sourceUrl: string | null
  /** What is saved as the cover: the source photo itself, or a cropped copy of it. */
  coverUrl: string | null
  onChange: (coverUrl: string) => void
  disabled?: boolean
}

/** UploadThing file URLs look like https://utfs.io/f/<key> (or <app>.ufs.sh/f/<key>). */
function keyFromUrl(url: string): string | null {
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean)
    return parts[0] === "f" && parts[1] ? parts[1] : null
  } catch {
    return null
  }
}

export function GalleryCoverEditor({ sourceUrl, coverUrl, onChange, disabled }: GalleryCoverEditorProps) {
  const [isCropping, setIsCropping] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Crops uploaded in this editing session that haven't been saved yet. When one
  // is replaced by another crop (or undone) before saving, its file is deleted
  // so repeated cropping doesn't leave orphans in UploadThing.
  const sessionCropKeys = useRef<Set<string>>(new Set())

  const { startUpload, isUploading } = useUploadThing("galleryImage", {
    onUploadError: (e: Error) => setError(e.message || "Upload failed. Please try again."),
  })

  const isCropped = !!coverUrl && !!sourceUrl && coverUrl !== sourceUrl
  // Always crop from the original photo when we know it, so re-cropping never
  // compounds quality loss.
  const cropFrom = sourceUrl || coverUrl

  const discardSessionCrop = useCallback(async (url: string | null) => {
    const key = url ? keyFromUrl(url) : null
    if (key && sessionCropKeys.current.has(key)) {
      sessionCropKeys.current.delete(key)
      try {
        await deleteUploadedFiles(key)
      } catch {
        // Best effort: an orphaned file costs a little storage, nothing more.
      }
    }
  }, [])

  const handleCropped = async (blob: Blob) => {
    setError(null)
    const file = new File([blob], `cover-${Date.now()}.jpg`, { type: "image/jpeg" })
    const res = await startUpload([file])
    const uploaded = res?.[0]
    if (!uploaded) {
      setError("Could not upload the cropped cover. Please try again.")
      return
    }
    sessionCropKeys.current.add(uploaded.key)
    await discardSessionCrop(coverUrl)
    onChange(uploaded.url)
    setIsCropping(false)
  }

  const undoCrop = async () => {
    if (!sourceUrl) return
    await discardSessionCrop(coverUrl)
    onChange(sourceUrl)
  }

  if (!coverUrl) return null

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h3 className="text-sm font-medium text-foreground">Cover photo</h3>
        <div className="flex items-center gap-2">
          {isCropped && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={undoCrop}
              disabled={disabled || isUploading}
            >
              <RotateCcw className="w-4 h-4 mr-1" />
              Undo crop
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsCropping(true)}
            disabled={disabled || isUploading || !cropFrom}
          >
            <Crop className="w-4 h-4 mr-1" />
            Crop
          </Button>
        </div>
      </div>

      <div className="relative w-full max-w-sm aspect-[5/4] overflow-hidden rounded-lg border border-border bg-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverUrl}
          alt="Gallery cover"
          crossOrigin="anonymous"
          className="w-full h-full object-cover"
        />
        {isUploading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <Loader2 className="w-6 h-6 animate-spin text-white" />
          </div>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        Shown on the galleries page. To use a different photo, hover it below and click
        &quot;Set as cover&quot;.
      </p>
      {error && <p className="text-xs text-destructive">{error}</p>}

      {isCropping && cropFrom && (
        <CropDialog
          src={cropFrom}
          busy={isUploading}
          onCancel={() => setIsCropping(false)}
          onConfirm={handleCropped}
        />
      )}
    </div>
  )
}

interface CropDialogProps {
  src: string
  busy: boolean
  onCancel: () => void
  onConfirm: (blob: Blob) => void
}

/**
 * Minimal fixed-ratio cropper: drag to reposition, slider to zoom. The image
 * always covers the frame, so a crop can never include empty space.
 */
function CropDialog({ src, busy, onCancel, onConfirm }: CropDialogProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null)
  const [frame, setFrame] = useState<{ w: number; h: number } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [loadError, setLoadError] = useState(false)
  const drag = useRef<{ startX: number; startY: number; ox: number; oy: number } | null>(null)
  const centered = useRef(false)

  // Measure the frame; it is responsive, so keep measuring on resize.
  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    const measure = () => setFrame({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [busy, onCancel])

  // "Cover" fit at zoom 1: the image fills the frame on both axes.
  const baseScale = natural && frame ? Math.max(frame.w / natural.w, frame.h / natural.h) : 1
  const scale = baseScale * zoom
  const dispW = natural ? natural.w * scale : 0
  const dispH = natural ? natural.h * scale : 0

  const clamp = useCallback(
    (x: number, y: number) => {
      if (!frame) return { x, y }
      return {
        x: Math.min(0, Math.max(frame.w - dispW, x)),
        y: Math.min(0, Math.max(frame.h - dispH, y)),
      }
    },
    [frame, dispW, dispH]
  )

  // Start centred once both the image and the frame have sizes.
  useEffect(() => {
    if (natural && frame && !centered.current) {
      centered.current = true
      setOffset({
        x: (frame.w - natural.w * baseScale) / 2,
        y: (frame.h - natural.h * baseScale) / 2,
      })
    }
  }, [natural, frame, baseScale])

  // Keep the image covering the frame if the dialog is resized.
  useEffect(() => {
    if (centered.current) setOffset((o) => clamp(o.x, o.y))
  }, [clamp])

  const changeZoom = (next: number) => {
    if (!frame || !natural) {
      setZoom(next)
      return
    }
    // Zoom around the centre of the frame, not the top-left corner.
    const cx = frame.w / 2
    const cy = frame.h / 2
    const ix = (cx - offset.x) / scale
    const iy = (cy - offset.y) / scale
    const nextScale = baseScale * next
    const w = natural.w * nextScale
    const h = natural.h * nextScale
    setZoom(next)
    setOffset({
      x: Math.min(0, Math.max(frame.w - w, cx - ix * nextScale)),
      y: Math.min(0, Math.max(frame.h - h, cy - iy * nextScale)),
    })
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (busy || !natural) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { startX: e.clientX, startY: e.clientY, ox: offset.x, oy: offset.y }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    setOffset(clamp(d.ox + e.clientX - d.startX, d.oy + e.clientY - d.startY))
  }

  const endDrag = () => {
    drag.current = null
  }

  const apply = () => {
    const img = imgRef.current
    if (!img || !natural || !frame) return
    // Map the visible frame back to the photo's own pixels.
    const sx = -offset.x / scale
    const sy = -offset.y / scale
    const sw = frame.w / scale
    const sh = frame.h / scale
    const outW = Math.max(1, Math.round(Math.min(OUTPUT_WIDTH, sw)))
    const outH = Math.max(1, Math.round(outW / ASPECT))
    const canvas = document.createElement("canvas")
    canvas.width = outW
    canvas.height = outH
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.imageSmoothingQuality = "high"
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH)
    try {
      canvas.toBlob(
        (blob) => {
          if (blob) onConfirm(blob)
          else setLoadError(true)
        },
        "image/jpeg",
        0.9
      )
    } catch {
      // A canvas "tainted" by a photo served without CORS headers can't be exported.
      setLoadError(true)
    }
  }

  // Cache-buster so the browser fetches a CORS-enabled copy rather than reusing
  // one cached without CORS headers (which would block exporting the crop).
  const corsSrc = src + (src.includes("?") ? "&" : "?") + "crop=1"

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Crop cover photo"
    >
      <div className="w-full max-w-2xl rounded-lg border border-border bg-card p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-medium text-foreground">Crop cover</h3>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          ref={frameRef}
          className="relative w-full aspect-[5/4] overflow-hidden rounded-md bg-black cursor-grab active:cursor-grabbing touch-none select-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={corsSrc}
            crossOrigin="anonymous"
            alt=""
            draggable={false}
            onLoad={(e) =>
              setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })
            }
            onError={() => setLoadError(true)}
            style={{
              position: "absolute",
              left: offset.x,
              top: offset.y,
              width: dispW || undefined,
              height: dispH || undefined,
              maxWidth: "none",
              pointerEvents: "none",
              visibility: natural ? "visible" : "hidden",
            }}
          />
          {!natural && !loadError && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-white" />
            </div>
          )}
          {/* Rule-of-thirds guides */}
          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="border border-white/15" />
            ))}
          </div>
        </div>

        {loadError && (
          <p className="text-sm text-destructive">
            This photo couldn&apos;t be loaded for cropping. Try again, or pick a different photo.
          </p>
        )}

        <div className="flex items-center gap-3">
          <ZoomIn className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
          <input
            type="range"
            min={1}
            max={4}
            step={0.01}
            value={zoom}
            onChange={(e) => changeZoom(Number(e.target.value))}
            className="flex-1 accent-[var(--gold)]"
            aria-label="Zoom"
            disabled={!natural || busy}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Drag to reposition, slide to zoom. The frame matches the cards on the galleries page.
        </p>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={apply}
            disabled={!natural || busy || loadError}
            className="bg-[--gold] text-[--maroon-red] hover:bg-[--gold]/90"
          >
            {busy ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Saving crop...
              </>
            ) : (
              "Apply crop"
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
