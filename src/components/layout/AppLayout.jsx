import { Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar.jsx'
import Sidebar from './Sidebar.jsx'
import Footer from './Footer.jsx'

const SIDEBAR_ROUTES = ['/dashboard', '/predictions', '/flood-map', '/historical-data', '/reports', '/settings', '/alerts', '/district']

export default function AppLayout({ darkMode, setDarkMode }) {
  const { pathname } = useLocation()
  const showSidebar = SIDEBAR_ROUTES.some((r) => pathname.startsWith(r))

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar darkMode={darkMode} setDarkMode={setDarkMode} />
      <div className="flex flex-1">
        {showSidebar && <Sidebar />}
        <main className="flex-1">
          <Outlet />
        </main>
      </div>
      <Footer />
    </div>
  )
}
