import { Link } from 'react-router-dom'
import { ChevronRight, Home } from 'lucide-react'

export default function Breadcrumbs({ items }) {
  return (
    <nav className="mb-4 flex items-center gap-1.5 text-xs text-eco-muted">
      <Link to="/" className="flex items-center gap-1 hover:text-eco-primary transition">
        <Home className="h-3.5 w-3.5" />
      </Link>
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1.5">
          <ChevronRight className="h-3 w-3 text-eco-muted/60" />
          {item.href ? (
            <Link to={item.href} className="hover:text-eco-primary transition">{item.label}</Link>
          ) : (
            <span className="font-semibold text-eco-text">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}
