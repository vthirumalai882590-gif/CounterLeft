import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import { CheckCircleIcon, InfoIcon, AlertTriangleIcon, XIcon } from '../components/Icons'

export interface ToastMessage {
  id: number
  kind: 'success' | 'info' | 'warning'
  text: string
}

interface ToastContextValue {
  notify: (text: string, kind?: ToastMessage['kind']) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const notify = useCallback((text: string, kind: ToastMessage['kind'] = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000)
    setToasts((prev) => [...prev.slice(-2), { id, kind, text }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id))
    }, 4500)
  }, [])

  const value = useMemo(() => ({ notify }), [notify])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed right-4 bottom-20 z-50 flex max-w-sm flex-col gap-2 md:bottom-6"
      >
        {toasts.map((toast) => {
          const style =
            toast.kind === 'warning'
              ? 'border-amber-300 bg-amber-50 text-amber-950'
              : toast.kind === 'info'
                ? 'border-slate-300 bg-white text-slate-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-950'
          const Icon =
            toast.kind === 'warning'
              ? AlertTriangleIcon
              : toast.kind === 'info'
                ? InfoIcon
                : CheckCircleIcon
          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-md panel-enter ${style}`}
            >
              <Icon className="mt-0.5 size-4 shrink-0" />
              <span className="flex-1">{toast.text}</span>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="rounded p-0.5 opacity-70 hover:opacity-100"
              >
                <XIcon className="size-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    return { notify: () => {} }
  }
  return ctx
}
