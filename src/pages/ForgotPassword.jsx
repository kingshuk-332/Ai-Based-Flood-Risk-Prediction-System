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
          <h1 className="text-xl font-bold text-eco-text">Reset Password</h1>
          <p className="text-xs text-eco-muted mt-1">Enter your account email to receive a recovery token.</p>
        </div>

        {error && (
          <p className="mb-4 rounded-xl border border-eco-coral/30 bg-eco-coral/10 px-3 py-2 text-xs text-eco-coral">{error}</p>
        )}

        {!result ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-eco-muted">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-eco-muted" />
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-eco-border bg-eco-bg py-2.5 pl-9 pr-3.5 text-xs text-eco-text outline-none focus:border-eco-primary focus:ring-1 focus:ring-eco-primary"
                  autoFocus
                />
              </div>
            </div>
            <button type="submit" disabled={loading} className="btn-gradient w-full justify-center shadow-eco-glow">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Send Recovery Link</span>
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="rounded-xl border border-eco-primary/30 bg-eco-primary/10 px-3 py-2 text-xs text-eco-primary">{result.message}</p>
            {result.devOnlyResetToken && (
              <div className="rounded-xl border border-dashed border-eco-border bg-eco-bg/60 p-3 text-xs text-eco-muted">
                <p className="mb-1 font-semibold text-eco-text">Demo Recovery Token</p>
                <p className="mb-2">Use the generated token to reset your password:</p>
                <Link
                  to={`/reset-password?token=${encodeURIComponent(result.devOnlyResetToken)}`}
                  className="font-semibold text-eco-primary hover:underline"
                >
                  Proceed to password reset →
                </Link>
              </div>
            )}
          </div>
        )}

        <Link to="/login" className="mt-5 flex items-center justify-center gap-1.5 text-xs text-eco-muted hover:text-eco-primary transition">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
        </Link>
      </motion.div>
    </div>
  )
}
