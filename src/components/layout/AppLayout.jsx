import { Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar.jsx'
import Sidebar from './Sidebar.jsx'
import Footer from './Footer.jsx'
import MobileNav from './MobileNav.jsx'

const SIDEBAR_ROUTES = [
  '/dashboard', '/predictions', '/flood-map', '/weather', '/river-levels',
  '/alerts', '/emergency', '/live-cameras', '/historical-data', '/reports',
  '/settings', '/district', '/admin'
]

export default function AppLayout({ darkMode, setDarkMode }) {
  const { pathname } = useLocation()
  const showSidebar = SIDEBAR_ROUTES.some((r) => pathname.startsWith(r))

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar darkMode={darkMode} setDarkMode={setDarkMode} />
      <div className="flex flex-1">
        {showSidebar && <Sidebar />}
        <main className={`flex-1 ${showSidebar ? 'pb-16 lg:pb-0' : ''}`}>
          <Outlet context={{ darkMode, setDarkMode }} />
        </main>
      </div>
      <Footer />
      {showSidebar && <MobileNav />}
    </div>
  )
}
