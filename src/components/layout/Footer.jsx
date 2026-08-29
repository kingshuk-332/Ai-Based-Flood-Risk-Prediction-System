import { Link } from 'react-router-dom'
import { Waves } from 'lucide-react'

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-eco-border bg-eco-bg/80 py-10 backdrop-blur-sm">
      <div className="container grid gap-8 sm:grid-cols-2">
        <div>
          <div className="mb-3 flex items-center gap-2 font-bold text-eco-text">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-eco-primary to-eco-primary-muted text-white">
              <Waves className="h-4.5 w-4.5" />
            </span>
            <span>Flood<span className="text-eco-primary">Pred</span></span>
          </div>
          <p className="text-sm text-eco-muted">
            AI-driven flood risk prediction and early warning for the districts of Assam.
          </p>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold text-eco-text">About</p>
          <ul className="space-y-2 text-sm text-eco-muted">
            <li><Link to="/about" className="hover:text-eco-primary transition">About the project</Link></li>
            <li><Link to="/reports" className="hover:text-eco-primary transition">Reports</Link></li>
          </ul>
        </div>
      </div>
      <div className="container mt-8 border-t border-eco-border pt-6 text-center text-xs text-eco-muted/60">
        © {new Date().getFullYear()} FloodPred — AI-Based Flood Risk Prediction System
      </div>
    </footer>
  )
}
