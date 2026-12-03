const BASE_CONNECT_ORIGINS = [
  "'self'",
  'https://api.open-meteo.com',
  'https://flood-api.open-meteo.com',
  'https://geocoding-api.open-meteo.com',
  'https://nominatim.openstreetmap.org',
]

const DEV_CONNECT_ORIGINS = [
  'http://localhost:8000',
  'http://127.0.0.1:8000',
  'ws://localhost:5173',
  'ws://127.0.0.1:5173',
]

export function buildCspPolicy({ mode = 'production', extraConnectSrc = '' } = {}) {
  const isDev = mode === 'development'
  const extraTokens = String(extraConnectSrc || '')
    .split(/[\s,]+/)
    .map((token) => token.trim())
    .filter(Boolean)

  if (!isDev && extraTokens.includes('*')) {
    throw new Error("Wildcard '*' is forbidden in VITE_CSP_CONNECT_SRC for production builds.")
  }

  const connectList = [
    ...BASE_CONNECT_ORIGINS,
    ...(isDev ? DEV_CONNECT_ORIGINS : []),
    ...extraTokens.filter((token) => token !== '*'),
  ]
  const dedupedConnect = Array.from(new Set(connectList))

  const scriptSrc = isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    : "script-src 'self'"

  const styleDirectives = isDev
    ? ["style-src 'self' 'unsafe-inline' https://fonts.googleapis.com"]
    : [
        "style-src 'self' https://fonts.googleapis.com",
        "style-src-elem 'self' https://fonts.googleapis.com",
        "style-src-attr 'none'",
      ]

  return [
    "default-src 'self'",
    scriptSrc,
    ...styleDirectives,
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com https://*.tile.opentopomap.org https://server.arcgisonline.com https://unpkg.com",
    "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    `connect-src ${dedupedConnect.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}
