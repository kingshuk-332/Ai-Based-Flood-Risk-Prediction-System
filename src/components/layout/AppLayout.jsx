import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar.jsx'
import Sidebar, { SidebarProvider } from './Sidebar.jsx'
import Footer from './Footer.jsx'
import MobileNav from './MobileNav.jsx'
import SkeletonLoader from '@/components/common/SkeletonLoader.jsx'
import ChunkErrorBoundary from '@/components/common/ChunkErrorBoundary.jsx'
import { IS_DEMO_MODE } from '@/lib/runtimeConfig.js'

const SIDEBAR_ROUTES = [
  '/dashboard', '/predictions', '/flood-map', '/weather', '/river-levels',
  '/alerts', '/emergency', '/live-monitoring', '/live-cameras', '/historical',
  '/historical-data', '/reports', '/settings', '/district', '/admin'
]

export default function AppLayout({ theme, setTheme }) {
  const { pathname } = useLocation()
  const showSidebar = SIDEBAR_ROUTES.some((r) => pathname.startsWith(r))

  return (
    <SidebarProvider>
      <div className="flex min-h-screen flex-col bg-eco-bg text-eco-text transition-colors duration-200">
        <Navbar theme={theme} setTheme={setTheme} />
        {IS_DEMO_MODE && (
          <div
            role="status"
            data-testid="demo-mode-banner"
            className="mt-16 border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-center text-xs font-bold tracking-wide text-amber-300"
          >
            DEMO MODE — VITE_USE_BACKEND=false: Displaying simulated offline data (not connected to live backend).
          </div>
        )}
        <div className={`flex flex-1 ${IS_DEMO_MODE ? '' : 'pt-16'}`}>
          {showSidebar && <Sidebar />}
          <main className={`flex-1 min-w-0 ${showSidebar ? 'pb-16 lg:pb-0' : ''}`}>
            <ChunkErrorBoundary
              resetKey={pathname}
              title="Unable to Load Page Module"
              description="This view failed to download over the network. You can retry loading or navigate to another section."
            >
              <Suspense
                fallback={
                  <div className="container py-8">
                    <SkeletonLoader variant="card" lines={4} />
                  </div>
                }
              >
                <Outlet context={{ theme, setTheme }} />
              </Suspense>
            </ChunkErrorBoundary>
          </main>
        </div>
        <Footer />
        {showSidebar && <MobileNav />}
      </div>
    </SidebarProvider>
  )
}
