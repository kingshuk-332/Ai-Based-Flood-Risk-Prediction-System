import { Link } from 'react-router-dom'
import { Waves, Facebook, Twitter, Linkedin, Mail } from 'lucide-react'

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-100 bg-white/60 py-10 dark:border-slate-800 dark:bg-slate-950/40">
      <div className="container grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="mb-3 flex items-center gap-2 font-bold text-slate-800 dark:text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-primary-light text-white">
              <Waves className="h-4.5 w-4.5" />
            </span>
            FloodGuard Assam
          </div>
          <p className="text-sm text-slate-500">
            AI-driven flood risk prediction and early warning for the districts of Assam.
          </p>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-200">About</p>
          <ul className="space-y-2 text-sm text-slate-500">
            <li><Link to="/about" className="hover:text-primary">About the project</Link></li>
            <li><Link to="/contact" className="hover:text-primary">Contact</Link></li>
            <li><Link to="/reports" className="hover:text-primary">Reports</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-200">Legal</p>
          <ul className="space-y-2 text-sm text-slate-500">
            <li><Link to="#" className="hover:text-primary">Privacy Policy</Link></li>
            <li><Link to="#" className="hover:text-primary">Terms of Use</Link></li>
          </ul>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-200">Connect</p>
          <div className="flex gap-2">
            {[Facebook, Twitter, Linkedin, Mail].map((Icon, i) => (
              <a
                key={i}
                href="#"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-primary hover:text-white dark:bg-slate-800"
              >
                <Icon className="h-4 w-4" />
              </a>
            ))}
          </div>
        </div>
      </div>
      <div className="container mt-8 border-t border-slate-100 pt-6 text-center text-xs text-slate-400 dark:border-slate-800">
        © {new Date().getFullYear()} FloodGuard Assam · Developed by Team FloodGuard
      </div>
    </footer>
  )
}
