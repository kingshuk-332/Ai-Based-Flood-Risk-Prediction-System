// Explicit frontend runtime mode configuration.
// Defaults to backend mode ("true") unless VITE_USE_BACKEND is explicitly "false".

const rawUseBackend = import.meta.env.VITE_USE_BACKEND

if (rawUseBackend === undefined || rawUseBackend === '') {
  console.warn(
    '[FloodPred] VITE_USE_BACKEND is undefined; defaulting to live backend mode ("true"). ' +
      'Set VITE_USE_BACKEND=false explicitly to run in offline DEMO MODE.'
  )
}

export const IS_DEMO_MODE = String(rawUseBackend).trim().toLowerCase() === 'false'
export const USE_BACKEND = !IS_DEMO_MODE
export const API_BASE_URL =
  import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '/api'

export function isAuthCookieMode() {
  return import.meta.env.VITE_AUTH_COOKIE_MODE === 'true'
}
