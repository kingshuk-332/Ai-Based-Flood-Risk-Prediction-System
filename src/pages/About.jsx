import { Waves, Target, Cpu, Users } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'

export default function About() {
  return (
    <div className="container py-6">
      <Breadcrumbs items={[{ label: 'About' }]} />
      <div className="mb-8 max-w-2xl">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">About AI Based Flood Risk Prediction System</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300">
          AI Based Flood Risk Prediction System is an AI-based flood risk prediction and early warning system built to help
          government agencies and communities anticipate flood events across Assam's districts, using
          rainfall data, river water levels, and weather forecasting.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Target, title: 'Mission', text: 'Reduce flood-related loss of life and property through early, accurate warnings.' },
          { icon: Cpu, title: 'Technology', text: 'Machine learning models trained on rainfall, river level, and terrain data.' },
          { icon: Waves, title: 'Coverage', text: '33 districts monitored across the Brahmaputra and Barak river basins.' },
          { icon: Users, title: 'For', text: 'Disaster management agencies, local authorities, and residents.' },
        ].map((f, i) => (
          <GlassCard key={i} delay={i * 0.08}>
            <f.icon className="mb-3 h-6 w-6 text-primary" />
            <h3 className="mb-1 font-semibold text-slate-800 dark:text-white">{f.title}</h3>
            <p className="text-sm text-slate-500">{f.text}</p>
          </GlassCard>
        ))}
      </div>
    </div>
  )
}
