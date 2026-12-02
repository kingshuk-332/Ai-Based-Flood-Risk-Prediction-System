import { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Waves, LogIn, Loader2, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '@/context/AuthContext.jsx'
import { useLanguage } from '@/context/LanguageContext.jsx'
import { IS_DEMO_MODE } from '@/lib/runtimeConfig.js'

export default function Login() {
  const { login, loading } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ username: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const sessionExpired = new URLSearchParams(location.search).get('sessionExpired') === '1'
  const [error, setError] = useState(sessionExpired ? 'Your session expired — please sign in again.' : '')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    try {
      await login(form)
      const from = location.state?.from?.pathname || '/dashboard'
      navigate(from, { replace: true })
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
          <h1 className="text-xl font-bold text-eco-text">FloodPred Sign In</h1>
          <p className="text-xs text-eco-muted mt-1">{t('signInSubtitle') || 'Access real-time Assam flood prediction & early warning console'}</p>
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
              placeholder="admin"
              autoFocus
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="block text-xs font-semibold text-eco-muted">Password</label>
              <Link to="/forgot-password" className="text-xs font-medium text-eco-primary hover:underline">Forgot password?</Link>
            </div>
            <div className="relative">
              <input
                required
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                className="w-full rounded-xl border border-eco-border bg-eco-bg px-3.5 py-2.5 pr-10 text-xs text-eco-text outline-none focus:border-eco-primary focus:ring-1 focus:ring-eco-primary"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-eco-muted hover:text-eco-text"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-gradient w-full justify-center shadow-eco-glow">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
            <span>{t('signIn') || 'Sign In to Portal'}</span>
          </button>
        </form>

        {IS_DEMO_MODE && (
          <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-center text-[11px] font-bold text-amber-300">
            DEMO MODE ACTIVE (VITE_USE_BACKEND=false)
          </div>
        )}

        {import.meta.env.DEV && IS_DEMO_MODE && (
          <p className="mt-5 text-center text-[10px] font-mono text-eco-muted border-t border-eco-border/60 pt-3">
            Dev demo credentials: <code className="text-eco-primary">admin / admin123</code> or <code className="text-eco-primary">user / user123</code>
          </p>
        )}

        <p className="mt-4 text-center text-xs text-eco-muted">
          Need an account?{' '}
          <Link to="/register" className="font-semibold text-eco-primary hover:underline">Register Account</Link>
        </p>
      </motion.div>
    </div>
  )
}
