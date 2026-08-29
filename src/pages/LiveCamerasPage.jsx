import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
import LiveCameraSection from '@/components/monitoring/LiveCameraSection.jsx'

export default function LiveCamerasPage() {
  return (
    <PageTransition className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Live CCTV Feeds' }]} />
      <div className="border-b border-eco-border pb-4">
        <span className="text-[10px] font-bold tracking-wider uppercase text-eco-primary font-mono">
          Optical Observation
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight">
          Live Public CCTV &amp; River Webcam Feeds
        </h1>
        <p className="text-xs sm:text-sm text-eco-muted mt-0.5">
          Real-time video observation camera integration architecture
        </p>
      </div>

      <LiveCameraSection />
    </PageTransition>
  )
}
