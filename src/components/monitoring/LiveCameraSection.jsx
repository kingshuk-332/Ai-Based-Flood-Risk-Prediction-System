import { useState } from 'react'
import { Video, Signal, Lock, X } from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'
import { CAMERA_SOURCES } from '@/data/cameraSources.js'

function CameraPlayer({ cam }) {
  if (cam.type === 'youtube') {
    return (
      <iframe
        className="h-full w-full"
        src={cam.url}
        title={cam.name}
        allow="autoplay; encrypted-media"
        allowFullScreen
      />
    )
  }
  if (cam.type === 'mjpeg') {
    return <img src={cam.url} alt={cam.name} className="h-full w-full object-cover" />
  }
  return (
    <video className="h-full w-full object-cover" src={cam.url} controls autoPlay muted />
  )
}

export default function LiveCameraSection() {
  const [selectedCam, setSelectedCam] = useState(null)
  const hasRealFeeds = CAMERA_SOURCES.length > 0

  return (
    <GlassCard className="p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-eco-border pb-3">
        <div className="flex items-center gap-2">
          <Video className="h-5 w-5 text-eco-coral" />
          <h3 className="font-bold text-eco-text text-sm">Live Public CCTV &amp; River Webcam Feeds</h3>
        </div>

        <span className="flex items-center gap-1.5 rounded-full bg-eco-bg border border-eco-border px-3 py-1 text-xs font-semibold text-eco-muted">
          <Signal className={`h-3.5 w-3.5 ${hasRealFeeds ? 'text-emerald-400' : 'text-eco-muted'}`} />
          {hasRealFeeds ? 'Active Feeds' : 'Standby Mode'}
        </span>
      </div>

      {hasRealFeeds ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CAMERA_SOURCES.map((cam) => (
            <div
              key={cam.id}
              onClick={() => setSelectedCam(cam)}
              className="group relative flex flex-col overflow-hidden rounded-xl border border-eco-border bg-eco-bg shadow-md cursor-pointer transition hover:border-eco-primary hover:shadow-eco-glow"
            >
              <div className="relative h-40 w-full bg-black">
                <CameraPlayer cam={cam} />
                <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-md">
                  <span className="h-2 w-2 rounded-full bg-eco-coral animate-pulse" />
                  <span className="uppercase font-mono">Live</span>
                </div>
              </div>
              <div className="p-3 bg-eco-surface text-xs">
                <p className="font-bold text-eco-text truncate">{cam.location}</p>
                <p className="text-[10px] font-mono text-eco-muted">{cam.name}</p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-eco-border bg-eco-bg/40 p-8 text-center">
          <Video className="mx-auto mb-3 h-8 w-8 text-eco-muted/50" />
          <p className="text-sm font-semibold text-eco-text">No external RTSP camera feeds configured</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-eco-muted">
            Add real stream URLs (HLS, YouTube live embed, or MJPEG) in
            <code className="mx-1 rounded bg-eco-surface px-1 py-0.5 font-mono text-eco-primary">src/data/cameraSources.js</code>
            to stream direct riverside video feeds.
          </p>
        </div>
      )}

      {selectedCam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setSelectedCam(null)}
        >
          <div className="relative w-full max-w-3xl overflow-hidden rounded-2xl border border-eco-border bg-eco-surface shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <button
              className="absolute right-3 top-3 z-10 rounded-full bg-black/70 p-1.5 text-white hover:bg-black"
              onClick={() => setSelectedCam(null)}
            >
              <X className="h-4 w-4" />
            </button>
            <div className="aspect-video w-full bg-black">
              <CameraPlayer cam={selectedCam} />
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-eco-border bg-eco-bg/60 p-3.5 text-xs text-eco-muted">
        <div className="flex items-start gap-2">
          <Lock className="h-4 w-4 text-eco-primary shrink-0 mt-0.5" />
          <p>
            <strong>Telemetry Video Gateway:</strong> Encrypted RTSP-to-HLS transcode pipeline supports direct optical surveillance from water level gauge pylons.
          </p>
        </div>
      </div>
    </GlassCard>
  )
}
