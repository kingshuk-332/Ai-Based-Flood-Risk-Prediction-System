import { createContext, useCallback, useContext, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react'

const ToastContext = createContext(null)

const ICONS = {
  success: CheckCircle2,
  info: Info,
  warning: AlertTriangle,
  error: AlertTriangle,
}
const ICON_CLASSES = {
  success: 'text-emerald-500',
  info: 'text-blue-500',
  warning: 'text-orange-500',
  error: 'text-red-500',
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const showToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500)
  }, [])

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed bottom-6 right-6 z-[100] flex flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => {
            const Icon = ICONS[t.type] || Info
            const iconClass = ICON_CLASSES[t.type] || ICON_CLASSES.info
            return (
              <motion.div
                key={t.id}
                role={t.type === 'error' ? 'alert' : 'status'}
                data-testid="toast-item"
                data-toast-type={t.type}
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 40 }}
                className={`glass-card flex items-center gap-2 px-4 py-3 text-sm font-medium ${
                  t.type === 'error' ? 'border-red-500/40' : ''
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${iconClass}`} />
                <span>{t.message}</span>
                <button type="button" onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}>
                  <X className="h-3.5 w-3.5 text-slate-400" />
                </button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
