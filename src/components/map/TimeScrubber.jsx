import { useState, useRef, useEffect, useCallback } from 'react'
import { Play, Pause, SkipForward, SkipBack, Clock } from 'lucide-react'

const TOTAL_HOURS = 96 // -24h historical + 72h forecast
const HISTORY_HOURS = 24

function formatHourLabel(hourOffset) {
  const relativeHour = hourOffset - HISTORY_HOURS
  if (relativeHour === 0) return 'Now'
  if (relativeHour < 0) return `${relativeHour}h`
  return `+${relativeHour}h`
}

function formatTimestamp(hourOffset) {
  const now = new Date()
  const target = new Date(now.getTime() + (hourOffset - HISTORY_HOURS) * 3600000)
  return target.toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export default function TimeScrubber({ onTimeChange, className = '' }) {
  const [currentHour, setCurrentHour] = useState(HISTORY_HOURS) // Start at "Now"
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const intervalRef = useRef(null)

  const handleChange = useCallback((hour) => {
    const clamped = Math.max(0, Math.min(TOTAL_HOURS - 1, hour))
    setCurrentHour(clamped)
    onTimeChange?.(clamped - HISTORY_HOURS)
  }, [onTimeChange])

  useEffect(() => {
    if (isPlaying) {
      intervalRef.current = setInterval(() => {
        setCurrentHour((prev) => {
          const next = prev + 1
          if (next >= TOTAL_HOURS) {
            setIsPlaying(false)
            return prev
          }
          onTimeChange?.(next - HISTORY_HOURS)
          return next
        })
      }, 1000 / speed)
    }
    return () => clearInterval(intervalRef.current)
  }, [isPlaying, speed, onTimeChange])

  const progressPercent = (currentHour / (TOTAL_HOURS - 1)) * 100
  const nowPercent = (HISTORY_HOURS / (TOTAL_HOURS - 1)) * 100

  return (
    <div className={`bg-eco-surface/90 backdrop-blur-md border-t border-eco-border px-4 py-3 ${className}`}>
      {/* Timestamp Display */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Clock className="h-3.5 w-3.5 text-eco-primary" />
          <span className="text-xs font-mono font-semibold text-eco-text">
            {formatTimestamp(currentHour)}
          </span>
          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
            currentHour < HISTORY_HOURS
              ? 'bg-eco-muted/15 text-eco-muted'
              : currentHour === HISTORY_HOURS
                ? 'bg-eco-primary/15 text-eco-primary'
                : 'bg-eco-coral/15 text-eco-coral'
          }`}>
            {currentHour < HISTORY_HOURS ? 'HISTORICAL' : currentHour === HISTORY_HOURS ? 'LIVE' : 'FORECAST'}
          </span>
        </div>

        {/* Speed Selector */}
        <div className="flex items-center gap-1">
          {[1, 2, 4].map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition ${
                speed === s
                  ? 'bg-eco-primary/20 text-eco-primary'
                  : 'text-eco-muted hover:text-eco-text'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      {/* Scrubber Track */}
      <div className="relative mb-2">
        {/* Background track */}
        <div className="h-1.5 rounded-full bg-eco-border relative overflow-hidden">
          {/* Progress fill */}
          <div
            className="absolute inset-y-0 left-0 rounded-full transition-all duration-150"
            style={{
              width: `${progressPercent}%`,
              background: currentHour <= HISTORY_HOURS
                ? '#06B6D4'
                : 'linear-gradient(90deg, #06B6D4, #F97316)',
            }}
          />
          {/* "Now" marker */}
          <div
            className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3 bg-eco-primary rounded-full"
            style={{ left: `${nowPercent}%` }}
          />
        </div>

        {/* Range input (invisible, overlays track) */}
        <input
          type="range"
          min={0}
          max={TOTAL_HOURS - 1}
          value={currentHour}
          onChange={(e) => handleChange(Number(e.target.value))}
          className="absolute inset-0 w-full opacity-0 cursor-pointer"
          style={{ height: '20px', top: '-4px' }}
        />
      </div>

      {/* Timeline Labels & Controls */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => handleChange(currentHour - 1)}
            className="p-1 rounded-md text-eco-muted hover:text-eco-primary hover:bg-eco-primary/10 transition"
            title="Previous hour"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className={`p-1.5 rounded-lg transition ${
              isPlaying
                ? 'bg-eco-primary text-white'
                : 'bg-eco-primary/15 text-eco-primary hover:bg-eco-primary/25'
            }`}
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>

          <button
            onClick={() => handleChange(currentHour + 1)}
            className="p-1 rounded-md text-eco-muted hover:text-eco-primary hover:bg-eco-primary/10 transition"
            title="Next hour"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Timeline span labels */}
        <div className="flex items-center gap-4 text-[10px] font-mono text-eco-muted">
          <span>-24h</span>
          <span className="text-eco-primary font-bold">NOW</span>
          <span>+72h</span>
        </div>

        {/* Jump to Now */}
        <button
          onClick={() => handleChange(HISTORY_HOURS)}
          className="px-2 py-0.5 rounded-md text-[10px] font-bold text-eco-primary bg-eco-primary/10 hover:bg-eco-primary/20 transition"
        >
          Jump to Now
        </button>
      </div>
    </div>
  )
}
