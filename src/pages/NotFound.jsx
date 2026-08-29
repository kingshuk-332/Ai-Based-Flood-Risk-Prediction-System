import { Link } from 'react-router-dom'
import { Waves } from 'lucide-react'
import PageTransition from '@/components/common/PageTransition.jsx'

export default function NotFound() {
  return (
    <PageTransition className="container flex min-h-[60vh] flex-col items-center justify-center text-center py-10 space-y-4">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-eco-primary/15 text-eco-primary border border-eco-primary/30 shadow-eco-glow">
        <Waves className="h-8 w-8" />
      </span>
      <h1 className="text-3xl font-bold text-eco-text">404 — Channel Not Found</h1>
      <p className="text-sm text-eco-muted max-w-md">The requested hydrological stream or spatial boundary route has drifted away.</p>
      <Link to="/" className="btn-gradient shadow-eco-glow">
        Return to FloodPred Command Center
      </Link>
    </PageTransition>
  )
}
