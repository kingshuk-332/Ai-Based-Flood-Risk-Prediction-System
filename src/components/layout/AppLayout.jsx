import { Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar.jsx'
import Sidebar, { SidebarProvider } from './Sidebar.jsx'
import Footer from './Footer.jsx'
import MobileNav from './MobileNav.jsx'

const SIDEBAR_ROUTES = [
  '/dashboard', '/predictions', '/flood-map', '/weather', '/river-levels',
  '/alerts', '/emergency', '/live-cameras', '/historical-data', '/reports',
  '/settings', '/district', '/admin'
]

export default function AppLayout({ theme, setTheme }) {
  const { pathname } = useLocation()
  const showSidebar = SIDEBAR_ROUTES.some((r) => pathname.startsWith(r))

  return (
    <SidebarProvider>
      <div className="flex min-h-screen flex-col bg-eco-bg text-eco-text transition-colors duration-200">
        <Navbar theme={theme} setTheme={setTheme} />
        <div className="flex flex-1 pt-16">
          {showSidebar && <Sidebar />}
          <main className={`flex-1 min-w-0 ${showSidebar ? 'pb-16 lg:pb-0' : ''}`}>
            <Outlet context={{ theme, setTheme }} />
          </main>
        </div>
        <Footer />
        {showSidebar && <MobileNav />}
      </div>
    </SidebarProvider>
  )
}
