import { ChevronDown } from 'lucide-react'

export default function DropdownFilter({ label, value, onChange, options }) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none rounded-xl border border-eco-border bg-eco-surface/80 py-2.5 pl-4 pr-9 text-sm text-eco-text outline-none ring-eco-primary/30 transition focus:border-eco-primary focus:ring-2"
      >
        <option value="" className="bg-eco-surface text-eco-text">{label}</option>
        {options.map((opt) => (
          <option key={opt} value={opt} className="bg-eco-surface text-eco-text">{opt}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-eco-muted" />
    </div>
  )
}
