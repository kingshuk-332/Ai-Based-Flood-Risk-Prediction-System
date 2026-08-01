import { Link } from 'react-router-dom'
import { Waves } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="container flex min-h-[60vh] flex-col items-center justify-center text-center py-10">
      <Waves className="mb-4 h-12 w-12 text-primary" />
      <h1 className="text-3xl font-bold text-slate-800 dark:text-white">Page not found</h1>
      <p className="mt-2 text-slate-500">The page you're looking for has drifted away.</p>
      <Link to="/" className="btn-gradient mt-6">Back to Home</Link>
    </div>
  )
}
