import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Waves, UserPlus, Loader2, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '@/context/AuthContext.jsx'
import { useLanguage } from '@/context/LanguageContext.jsx'

export default function Register() {
  const { register, loading } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [form, setForm] = useState({ username: '', email: '', password: '', confirm: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (form.password !== form.confirm) {
      setError('Passwords do not match')
      return
    }
    try {
      await register({ username: form.username, email: form.email, password: form.password })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-eco-bg px-4">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card w-full max-w-md border-eco-border bg-eco-surface/90 p-8 shadow-2xl"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-eco-primary to-eco-primary-muted text-white shadow-eco-glow">
            <Waves className="h-6 w-6" />
          </span>
          <h1 className="text-xl font-bold text-eco-text">Create FloodPred Account</h1>
          <p className="text-xs text-eco-muted mt-1">{t('newAccountsAreStandardUsers') || 'Operator access for Assam disaster monitoring network'}</p>
        </div>

        {error && (
          <p className="mb-4 rounded-xl border border-eco-coral/30 bg-eco-coral/10 px-3 py-2 text-xs text-eco-coral">{error}</p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-eco-muted">Username</label>
            <input
              required
              value={form.username}
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
              className="w-full rounded-xl border border-eco-border bg-eco-bg px-3.5 py-2.5 text-xs text-eco-text outline-none focus:border-eco-primary focus:ring-1 focus:ring-eco-primary"
              autoFocus
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-eco-muted">Email</label>
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full rounded-xl border border-eco-border bg-eco-bg px-3.5 py-2.5 text-xs text-eco-text outline-none focus:border-eco-primary focus:ring-1 focus:ring-eco-primary"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-eco-muted">Password</label>
              <div className="relative">
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  className="w-full rounded-xl border border-eco-border bg-eco-bg px-3.5 py-2.5 pr-9 text-xs text-eco-text outline-none focus:border-eco-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-eco-muted hover:text-eco-text"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-eco-muted">Confirm</label>
              <div className="relative">
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  minLength={6}
                  value={form.confirm}
                  onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))}
                  className="w-full rounded-xl border border-eco-border bg-eco-bg px-3.5 py-2.5 pr-9 text-xs text-eco-text outline-none focus:border-eco-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-eco-muted hover:text-eco-text"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-gradient w-full justify-center shadow-eco-glow">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            <span>{t('createAccount') || 'Register Operator'}</span>
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-eco-muted">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-eco-primary hover:underline">Sign in</Link>
        </p>
      </motion.div>
    </div>
  )
}
