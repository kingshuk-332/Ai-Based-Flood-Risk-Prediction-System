import { Component, lazy } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

const failedLazyResetters = new Set()

export function resetFailedLazyComponents() {
  for (const reset of failedLazyResetters) {
    reset()
  }
  failedLazyResetters.clear()
}

/**
 * Wraps a dynamic `import()` factory for `React.lazy`. When `importer()` rejects,
 * the rejected `React.lazy` instance stays intact long enough for React Suspense
 * to surface the error to `ChunkErrorBoundary`, while registering a resetter
 * invoked when the user clicks "Retry" (or navigates away) so the next render
 * re-invokes `importer()` instead of reading a cached rejected payload.
 */
export function lazyWithRetry(importer) {
  let LazyComponent = lazy(loadWithTrack)

  function reset() {
    LazyComponent = lazy(loadWithTrack)
  }

  function loadWithTrack() {
    return importer().catch((error) => {
      failedLazyResetters.add(reset)
      throw error
    })
  }

  function RetryableLazyComponent(props) {
    return <LazyComponent {...props} />
  }

  RetryableLazyComponent.preload = () => importer().catch(() => {})
  return RetryableLazyComponent
}

export default class ChunkErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = {
      hasError: false,
      error: null,
    }
    this.handleRetry = this.handleRetry.bind(this)
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      error,
    }
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      resetFailedLazyComponents()
      this.setState({ hasError: false, error: null })
    }
  }

  componentDidCatch(error, errorInfo) {
    console.warn('[ChunkErrorBoundary] Caught lazy module failure:', error, errorInfo)
  }

  handleRetry() {
    resetFailedLazyComponents()
    this.setState({ hasError: false, error: null })
    if (typeof this.props.onRetry === 'function') {
      this.props.onRetry()
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    const {
      title = 'Unable to Load Module',
      description = 'A required application bundle could not be downloaded. Check your connection and try again.',
    } = this.props

    return (
      <div
        role="alert"
        data-testid="chunk-error-boundary"
        className="my-4 rounded-2xl border border-red-500/30 bg-eco-surface/90 p-6 text-eco-text shadow-lg"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-400 border border-red-500/30">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-eco-text">{title}</h3>
              <p className="text-xs text-eco-muted leading-relaxed">{description}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={this.handleRetry}
            data-testid="chunk-retry-button"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-eco-primary/40 bg-eco-primary/15 px-4 py-2 text-xs font-bold text-eco-primary hover:bg-eco-primary hover:text-white transition"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    )
  }
}
