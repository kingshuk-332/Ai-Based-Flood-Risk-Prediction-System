import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Waves, Eye, EyeOff, Loader2, CheckCircle2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext.jsx'
import { useLanguage } from '@/context/LanguageContext.jsx'

export default function ResetPassword() {
  const { resetPassword } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [token, setToken] = useState(searchParams.get('token') || '')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (password !== confirm) {
      setError('Passwords do not match')
      return
    }
    setLoading(true)
    try {
      await resetPassword(token, password)
      setDone(true)
    } catch (err) {
      setError(err.message || 'Reset failed — the link may have expired')
    } finally {
      setLoading(false)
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
          <h1 className="text-xl font-bold text-slate-800 dark:text-white">Reset your password</h1>
          <p className="text-sm text-slate-500">{t('chooseNewPassword')}</p>
        </div>

        {error && (
          <p className="mb-4 rounded-lg bg-risk-extreme/10 px-3 py-2 text-sm text-risk-extreme">{error}</p>
        )}

        {done ? (
          <div className="flex flex-col items-center gap-3 py-2 text-center">
            <CheckCircle2 className="h-10 w-10 text-green-500" />
            <p className="text-sm text-slate-600 dark:text-slate-300">{t('passwordUpdated')}</p>
            <button onClick={() => navigate('/login', { replace: true })} className="btn-gradient w-full justify-center">
              Continue to Sign In
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {!searchParams.get('token') && (
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">Reset token</label>
                <input
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white/70 px-3.5 py-2.5 text-sm outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
                  placeholder="Paste the token from your reset link"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">New Password</label>
              <div className="relative">
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  minLength={4}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white/70 px-3.5 py-2.5 pr-10 text-sm outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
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
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">Confirm Password</label>
              <input
                required
                type={showPassword ? 'text' : 'password'}
                minLength={4}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white/70 px-3.5 py-2.5 text-sm outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
              />
            </div>
            <button type="submit" disabled={loading} className="btn-gradient w-full justify-center">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Reset Password
            </button>
          </form>
        )}

        {!done && (
          <p className="mt-5 text-center text-sm text-slate-500">
            <Link to="/login" className="font-medium text-primary hover:underline">Back to sign in</Link>
          </p>
        )}
      </motion.div>
    </div>
  )
}
