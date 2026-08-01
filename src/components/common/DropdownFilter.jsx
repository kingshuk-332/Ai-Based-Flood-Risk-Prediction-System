import { ChevronDown } from 'lucide-react'

export default function DropdownFilter({ label, value, onChange, options }) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none rounded-xl border border-slate-200 bg-white/70 py-2.5 pl-4 pr-9 text-sm outline-none ring-primary/30 transition focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
      >
        <option value="">{label}</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
    </div>
  )
}
