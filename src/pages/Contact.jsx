import { useState } from 'react'
import { Mail, Phone, MapPin, Send } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import { useToast } from '@/components/common/Toast.jsx'

export default function Contact() {
  const toast = useToast()
  const [form, setForm] = useState({ name: '', email: '', message: '' })

  const submit = (e) => {
    e.preventDefault()
    toast?.showToast('Message sent successfully', 'success')
    setForm({ name: '', email: '', message: '' })
  }

  return (
    <div className="container py-6">
      <Breadcrumbs items={[{ label: 'Contact' }]} />
      <div className="grid gap-6 lg:grid-cols-2">
        <GlassCard>
          <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Get in Touch</h3>
          <form onSubmit={submit} className="space-y-4">
            <input
              required
              placeholder="Your name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 bg-white/70 px-3.5 py-2.5 text-sm outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
            />
            <input
              required
              type="email"
              placeholder="Your email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 bg-white/70 px-3.5 py-2.5 text-sm outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
            />
            <textarea
              required
              rows={4}
              placeholder="Message"
              value={form.message}
              onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 bg-white/70 px-3.5 py-2.5 text-sm outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
            />
            <button type="submit" className="btn-gradient w-full">
              <Send className="h-4 w-4" /> Send Message
            </button>
          </form>
        </GlassCard>

        <div className="space-y-4">
          <GlassCard delay={0.1}>
            <Mail className="mb-2 h-5 w-5 text-primary" />
            <p className="font-medium text-slate-700 dark:text-slate-200">Email</p>
            <p className="text-sm text-slate-500">support@floodguard.assam.gov.in</p>
          </GlassCard>
          <GlassCard delay={0.15}>
            <Phone className="mb-2 h-5 w-5 text-primary" />
            <p className="font-medium text-slate-700 dark:text-slate-200">Emergency Helpline</p>
            <p className="text-sm text-slate-500">1070 (24x7 Disaster Helpline)</p>
          </GlassCard>
          <GlassCard delay={0.2}>
            <MapPin className="mb-2 h-5 w-5 text-primary" />
            <p className="font-medium text-slate-700 dark:text-slate-200">Office</p>
            <p className="text-sm text-slate-500">Assam State Disaster Management Authority, Guwahati</p>
          </GlassCard>
        </div>
      </div>
    </div>
  )
}
