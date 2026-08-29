import { Search } from 'lucide-react'

export default function SearchBar({ value, onChange, placeholder = 'Search...' }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-eco-muted" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-eco-border bg-eco-surface/80 py-2.5 pl-10 pr-4 text-sm text-eco-text placeholder-eco-muted outline-none ring-eco-primary/30 transition focus:border-eco-primary focus:ring-2"
      />
    </div>
  )
}
