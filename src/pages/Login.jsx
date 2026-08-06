import { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Waves, LogIn, Loader2, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '@/context/AuthContext.jsx'
import { useLanguage } from '@/context/LanguageContext.jsx'

export default function Login() {
  const { login, loading } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ username: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')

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
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-primary/5 px-4 dark:from-slate-950 dark:to-primary/10">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card w-full max-w-md bg-white/90 p-8 dark:bg-slate-900/90"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary-light text-white shadow-soft">
            <Waves className="h-6 w-6" />
          </span>
          <h1 className="text-xl font-bold text-slate-800 dark:text-white">Welcome back</h1>
          <p className="text-sm text-slate-500">{t('signInSubtitle')}</p>
        </div>

        {error && (
          <p className="mb-4 rounded-lg bg-risk-extreme/10 px-3 py-2 text-sm text-risk-extreme">{error}</p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">Username</label>
            <input
              required
              value={form.username}
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 bg-white/70 px-3.5 py-2.5 text-sm outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
              placeholder="admin"
              autoFocus
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Password</label>
              <Link to="/forgot-password" className="text-xs font-medium text-primary hover:underline">Forgot password?</Link>
            </div>
            <div className="relative">
              <input
                required
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white/70 px-3.5 py-2.5 pr-10 text-sm outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-gradient w-full justify-center">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
            {t('signIn')}
          </button>
        </form>

        {import.meta.env.DEV && (
          <p className="mt-5 text-center text-xs text-slate-400">
            Demo: <code>admin / admin123</code> (admin) or <code>user / user123</code> (user)
          </p>
        )}

        <p className="mt-4 text-center text-sm text-slate-500">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-medium text-primary hover:underline">Create one</Link>
        </p>
      </motion.div>
    </div>
  )
}
