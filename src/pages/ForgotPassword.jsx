import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Waves, Mail, Loader2, ArrowLeft } from 'lucide-react'
import { useAuth } from '@/context/AuthContext.jsx'

export default function ForgotPassword() {
  const { forgotPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await forgotPassword(email)
      setResult(data)
    } catch (err) {
      setError(err.message || 'Something went wrong')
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
          <h1 className="text-xl font-bold text-slate-800 dark:text-white">Forgot your password?</h1>
          <p className="text-sm text-slate-500">Enter your account email and we'll help you reset it.</p>
        </div>

        {error && (
          <p className="mb-4 rounded-lg bg-risk-extreme/10 px-3 py-2 text-sm text-risk-extreme">{error}</p>
        )}

        {!result ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white/70 py-2.5 pl-9 pr-3.5 text-sm outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
                  autoFocus
                />
              </div>
            </div>
            <button type="submit" disabled={loading} className="btn-gradient w-full justify-center">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Send Reset Link
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">{result.message}</p>
            {result.devOnlyResetToken && (
              <div className="rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-500 dark:border-slate-700">
                <p className="mb-1 font-semibold text-slate-600 dark:text-slate-300">Dev/demo mode — no email service configured</p>
                <p className="mb-2">Normally this token would be emailed to you. For now, use it directly:</p>
                <Link
                  to={`/reset-password?token=${encodeURIComponent(result.devOnlyResetToken)}`}
                  className="font-medium text-primary hover:underline"
                >
                  Continue to reset password →
                </Link>
              </div>
            )}
          </div>
        )}

        <Link to="/login" className="mt-5 flex items-center justify-center gap-1.5 text-sm text-slate-500 hover:text-primary">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
        </Link>
      </motion.div>
    </div>
  )
}
