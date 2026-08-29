import { Waves, Target, Cpu, Users } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'

export default function About() {
  return (
    <PageTransition className="container py-6 space-y-8">
      <Breadcrumbs items={[{ label: 'About' }]} />
      <div className="max-w-2xl border-b border-eco-border pb-6">
        <span className="text-[10px] font-bold tracking-wider uppercase text-eco-primary font-mono">
          System Overview
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight mt-0.5">
          About FloodPred AI Flood Risk Platform
        </h1>
        <p className="mt-2 text-xs sm:text-sm text-eco-muted leading-relaxed">
          FloodPred is a next-generation AI-based hydrological flood risk prediction and early warning platform engineered for Assam's river basins. It unites multi-satellite precipitation analytics, Central Water Commission sensor telemetry, and machine learning models to deliver actionable early warnings to disaster response authorities and citizens.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Target, title: 'Mission', text: 'Minimize flood impact through accurate early warning telemetry & predictive inundation modeling.' },
          { icon: Cpu, title: 'AI Technology', text: 'HistGradientBoostingClassifier (scikit-learn) models trained on a decadal Assam hydrometeorological dataset.' },
          { icon: Waves, title: 'River Basin Scope', text: 'Complete telemetric coverage across 33 districts of the Brahmaputra and Barak river basins.' },
          { icon: Users, title: 'Stakeholders', text: 'Designed for state disaster management authorities (ASDMA), district administrations, and field teams.' },
        ].map((f, i) => (
          <GlassCard key={i} delay={i * 0.08} className="p-5 space-y-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-eco-primary/15 text-eco-primary border border-eco-primary/30 shadow-eco-glow">
              <f.icon className="h-5 w-5" />
            </span>
            <h3 className="font-bold text-eco-text text-sm">{f.title}</h3>
            <p className="text-xs text-eco-muted leading-relaxed">{f.text}</p>
          </GlassCard>
        ))}
      </div>
    </PageTransition>
  )
}
