import { useState } from 'react'
import { Video, Signal, Lock, Play, X } from 'lucide-react'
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
  // hls — needs a <video> element; browsers without native HLS support
  // (i.e. everything except Safari) need hls.js, which isn't bundled here.
  return (
    <video className="h-full w-full object-cover" src={cam.url} controls autoPlay muted />
  )
}

export default function LiveCameraSection() {
  const [selectedCam, setSelectedCam] = useState(null)
  const hasRealFeeds = CAMERA_SOURCES.length > 0

  return (
    <GlassCard className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Video className="h-5 w-5 text-red-500" />
          <h3 className="font-bold text-slate-800 dark:text-white">Live Public CCTV &amp; River Webcam Feeds</h3>
        </div>

        <span className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <Signal className={`h-3.5 w-3.5 ${hasRealFeeds ? 'text-emerald-500' : 'text-slate-400'}`} />
          {hasRealFeeds ? 'Live Feeds Connected' : 'No Feeds Connected'}
        </span>
      </div>

      {hasRealFeeds ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CAMERA_SOURCES.map((cam) => (
            <div
              key={cam.id}
              onClick={() => setSelectedCam(cam)}
              className="group relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-900 shadow-md cursor-pointer transition hover:border-primary dark:border-slate-800"
            >
              <div className="relative h-40 w-full bg-black">
                <CameraPlayer cam={cam} />
                <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-md">
                  <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                  <span className="uppercase">Live</span>
                </div>
              </div>
              <div className="p-3 bg-slate-900 text-xs">
                <p className="font-semibold text-slate-200 truncate">{cam.location}</p>
                <p className="text-[10px] text-slate-400">{cam.name}</p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center dark:border-slate-800 dark:bg-slate-900/30">
          <Video className="mx-auto mb-3 h-8 w-8 text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">No camera feeds connected</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
            There's no public real-time RTSP/HLS river-cam network for Assam to plug into by default.
            Add real stream URLs (HLS, YouTube live embed, or MJPEG) in
            <code className="mx-1 rounded bg-slate-100 px-1 py-0.5 dark:bg-slate-800">src/data/cameraSources.js</code>
            and they'll appear here automatically.
          </p>
        </div>
      )}

      {selectedCam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setSelectedCam(null)}
        >
          <div className="relative w-full max-w-3xl overflow-hidden rounded-xl bg-black" onClick={(e) => e.stopPropagation()}>
            <button
              className="absolute right-3 top-3 z-10 rounded-full bg-black/60 p-1.5 text-white"
              onClick={() => setSelectedCam(null)}
            >
              <X className="h-4 w-4" />
            </button>
            <div className="aspect-video w-full">
              <CameraPlayer cam={selectedCam} />
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-3.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/30">
        <div className="flex items-start gap-2">
          <Lock className="h-4 w-4 text-primary shrink-0 mt-0.5" />
          <p>
            <strong>Bring your own feed:</strong> this panel renders whatever real HLS/YouTube/MJPEG
            sources are listed in <code className="mx-1">cameraSources.js</code> — nothing here is simulated.
          </p>
        </div>
      </div>
    </GlassCard>
  )
}
