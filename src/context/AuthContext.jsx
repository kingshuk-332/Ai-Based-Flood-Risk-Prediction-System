import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import api from '@/services/api.js'
import { USE_BACKEND, isAuthCookieMode } from '@/lib/runtimeConfig.js'

const AuthContext = createContext(null)
const STORAGE_KEY = 'floodpred_auth'
const LEGACY_STORAGE_KEY = 'floodguard_auth'

// Fallback demo accounts — guarded behind import.meta.env.DEV so production
// builds (`npx vite build`) never bundle hardcoded demo credentials.
let DUMMY_ACCOUNTS = import.meta.env.DEV
  ? [
      { username: 'admin', password: 'admin123', user: { id: 1, username: 'admin', email: 'admin@aiflood.assam.gov.in', role: 'admin' } },
      { username: 'user', password: 'user123', user: { id: 2, username: 'user', email: 'user@aiflood.assam.gov.in', role: 'user' } },
    ]
  : []

export function listAccounts() {
  return import.meta.env.DEV ? DUMMY_ACCOUNTS.map((a) => a.user) : []
}

export function removeAccount(id) {
  if (import.meta.env.DEV) {
    DUMMY_ACCOUNTS = DUMMY_ACCOUNTS.filter((a) => a.user.id !== id)
  }
}

// FastAPI's 422 validation errors return `detail` as an array of
// { loc, msg, type } objects, not a string. Passed straight into
// `new Error(...)` that array stringifies to "[object Object]" for the
// user. Normalize any shape (string, validation-error array, or a plain
// Error) into a single readable string.
function extractErrorMessage(detailOrErr, fallback) {
  const detail = detailOrErr?.response?.data?.detail ?? detailOrErr
  if (Array.isArray(detail)) {
    return detail.map((d) => d?.msg || String(d)).join('; ') || fallback
  }
  if (typeof detail === 'string' && detail) return detail
  if (detailOrErr instanceof Error && detailOrErr.message) return detailOrErr.message
  return fallback
}

function sanitizeCookieProfile(user) {
  if (!user || typeof user !== 'object') return null
  return {
    username: user.username ?? '',
    email: user.email ?? '',
    role: user.role ?? 'user',
    full_name: user.full_name ?? null,
  }
}

function buildAuthState(token, user) {
  if (isAuthCookieMode()) {
    const profile = sanitizeCookieProfile(user)
    return profile ? { user: profile } : null
  }
  return { token, user }
}

function normalizeStoredSession(parsed, cookieMode) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null
  }
  if (cookieMode) {
    const profile = sanitizeCookieProfile(parsed.user)
    if (!profile || !profile.username) return null
    return { user: profile }
  }
  if (
    typeof parsed.token !== 'string' ||
    !parsed.token ||
    !parsed.user ||
    typeof parsed.user !== 'object'
  ) {
    return null
  }
  return parsed
}

function readStoredAuth() {
  const cookieMode = isAuthCookieMode()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw !== null) {
      localStorage.removeItem(LEGACY_STORAGE_KEY)
      const rawParsed = JSON.parse(raw)
      const normalized = normalizeStoredSession(rawParsed, cookieMode)
      if (!normalized) {
        localStorage.removeItem(STORAGE_KEY)
        return null
      }
      if (cookieMode && 'token' in rawParsed) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized))
      }
      return normalized
    }
    // One-time automatic migration from legacy 'floodguard_auth' key so existing
    // signed-in browser sessions continue seamlessly after the FloodPred rename.
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY)
    if (legacyRaw !== null) {
      const normalized = normalizeStoredSession(JSON.parse(legacyRaw), cookieMode)
      localStorage.removeItem(LEGACY_STORAGE_KEY)
      if (!normalized) {
        localStorage.removeItem(STORAGE_KEY)
        return null
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized))
      return normalized
    }
    return null
  } catch {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(LEGACY_STORAGE_KEY)
    return null
  }
}

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(readStoredAuth)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (auth) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(auth))
      localStorage.removeItem(LEGACY_STORAGE_KEY)
    } else {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(LEGACY_STORAGE_KEY)
    }
  }, [auth])

  const login = useCallback(async ({ username, password }) => {
    setLoading(true)
    setError(null)
    try {
      if (USE_BACKEND) {
        const data = await api.login({ username, password })
        setAuth(buildAuthState(data.token, data.user))
        return data.user
      }
      if (!import.meta.env.DEV) {
        throw new Error('Demo authentication is disabled in production builds.')
      }
      // Demo mode — validate against dev-only accounts.
      await new Promise((r) => setTimeout(r, 500))
      const match = DUMMY_ACCOUNTS.find((a) => a.username === username && a.password === password)
      if (!match) throw new Error('Invalid username or password')
      setAuth({ token: 'demo-token', user: match.user })
      return match.user
    } catch (err) {
      const message = extractErrorMessage(err, 'Login failed')
      setError(message)
      throw new Error(message)
    } finally {
      setLoading(false)
    }
  }, [])

  const register = useCallback(async ({ username, email, password }) => {
    setLoading(true)
    setError(null)
    try {
      if (USE_BACKEND) {
        const data = await api.register({ username, email, password })
        setAuth(buildAuthState(data.token, data.user))
        return data.user
      }
      if (!import.meta.env.DEV) {
        throw new Error('Demo registration is disabled in production builds.')
      }
      await new Promise((r) => setTimeout(r, 500))
      if (DUMMY_ACCOUNTS.some((a) => a.username === username)) {
        throw new Error('Username already taken')
      }
      const user = { id: Date.now(), username, email, role: 'user' }
      DUMMY_ACCOUNTS.push({ username, password, user })
      setAuth({ token: 'demo-token', user })
      return user
    } catch (err) {
      const message = extractErrorMessage(err, 'Registration failed')
      setError(message)
      throw new Error(message)
    } finally {
      setLoading(false)
    }
  }, [])

  const forgotPassword = useCallback(async (email) => {
    if (USE_BACKEND) {
      try {
        return await api.forgotPassword(email)
      } catch (err) {
        throw new Error(extractErrorMessage(err, 'Something went wrong'))
      }
    }
    if (!import.meta.env.DEV) {
      throw new Error('Demo password reset is disabled in production builds.')
    }
    // Demo mode — there's no email service, so just confirm the account exists
    // and hand back a fake token the demo reset page can use directly.
    await new Promise((r) => setTimeout(r, 400))
    const match = DUMMY_ACCOUNTS.find((a) => a.user.email === email)
    return {
      message: 'If that email is registered, a reset link has been issued.',
      devOnlyResetToken: match ? `demo-reset-${match.username}` : null,
    }
  }, [])

  const resetPassword = useCallback(async (token, newPassword) => {
    if (USE_BACKEND) {
      try {
        return await api.resetPassword(token, newPassword)
      } catch (err) {
        throw new Error(extractErrorMessage(err, 'Reset failed — the link may have expired'))
      }
    }
    if (!import.meta.env.DEV) {
      throw new Error('Demo password reset is disabled in production builds.')
    }
    await new Promise((r) => setTimeout(r, 400))
    const username = token.replace('demo-reset-', '')
    const account = DUMMY_ACCOUNTS.find((a) => a.username === username)
    if (!account) throw new Error('Invalid or expired reset token')
    account.password = newPassword
    return { message: 'Password updated. You can now log in with your new password.' }
  }, [])

  const logout = useCallback(() => {
    setAuth(null)
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(LEGACY_STORAGE_KEY)
    if (isAuthCookieMode() && USE_BACKEND) {
      api.logout().catch(() => {})
    }
  }, [])

  const cookieMode = isAuthCookieMode()
  const value = {
    user: auth?.user || null,
    token: cookieMode ? null : auth?.token || null,
    isAuthenticated: cookieMode ? Boolean(auth?.user?.username) : Boolean(auth?.token),
    isAdmin: auth?.user?.role === 'admin',
    loading,
    error,
    login,
    register,
    logout,
    forgotPassword,
    resetPassword,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
