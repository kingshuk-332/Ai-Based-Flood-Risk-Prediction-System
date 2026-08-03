import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import LiveCameraSection from '@/components/monitoring/LiveCameraSection.jsx'

export default function LiveCamerasPage() {
  return (
    <div className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Live CCTV Feeds' }]} />
      <div>
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">Live Public CCTV &amp; River Webcam Feeds</h1>
        <p className="text-sm text-slate-500">Real-time video observation camera integration architecture</p>
      </div>

      <LiveCameraSection />
    </div>
  )
}
