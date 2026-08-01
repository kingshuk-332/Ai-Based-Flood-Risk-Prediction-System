import { Link } from 'react-router-dom'
import { ChevronRight, Home } from 'lucide-react'

export default function Breadcrumbs({ items }) {
  return (
    <nav className="mb-4 flex items-center gap-1.5 text-sm text-slate-500">
      <Link to="/" className="flex items-center gap-1 hover:text-primary">
        <Home className="h-3.5 w-3.5" />
      </Link>
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1.5">
          <ChevronRight className="h-3.5 w-3.5" />
          {item.href ? (
            <Link to={item.href} className="hover:text-primary">{item.label}</Link>
          ) : (
            <span className="font-medium text-slate-700 dark:text-slate-300">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}
