import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { CheckCircle2, Info, X, TriangleAlert } from 'lucide-react'
import { cn } from '~/lib/cn'

export type ToastVariant = 'info' | 'success' | 'error'

interface ToastItem {
  id: number
  message: string
  variant: ToastVariant
  action?: { label: string; onClick: () => void }
}

interface ToastContextValue {
  show: (message: string, options?: { variant?: ToastVariant; action?: ToastItem['action'] }) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

const AUTO_DISMISS_MS = 5_000

const ICONS: Record<ToastVariant, typeof Info> = {
  info: Info,
  success: CheckCircle2,
  error: TriangleAlert,
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const show = useCallback<ToastContextValue['show']>((message, options) => {
    const id = Date.now() + Math.random()
    setToasts((current) => [...current, { id, message, variant: options?.variant ?? 'info', action: options?.action }])
  }, [])

  useEffect(() => {
    if (toasts.length === 0) return
    const timer = window.setTimeout(() => {
      setToasts((current) => current.slice(1))
    }, AUTO_DISMISS_MS)
    return () => window.clearTimeout(timer)
  }, [toasts])

  const value = useMemo<ToastContextValue>(() => ({ show }), [show])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 px-4 pb-[calc(var(--nav-height)+1rem+var(--spacing-safe-b))] md:pb-6"
      >
        {toasts.map((toast) => {
          const Icon = ICONS[toast.variant]
          return (
            <div
              key={toast.id}
              className={cn(
                'pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl border bg-popover px-4 py-3 text-sm shadow-lg',
                toast.variant === 'error' && 'border-destructive/40',
              )}
            >
              <Icon
                aria-hidden
                className={cn(
                  'size-4 shrink-0',
                  toast.variant === 'success' && 'text-success',
                  toast.variant === 'error' && 'text-destructive',
                  toast.variant === 'info' && 'text-muted-foreground',
                )}
              />
              <span className="flex-1">{toast.message}</span>
              {toast.action ? (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick()
                    dismiss(toast.id)
                  }}
                  className="rounded-md px-2 py-1 font-medium text-primary hover:underline"
                >
                  {toast.action.label}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Tutup notifikasi"
                className="rounded-md p-1 text-muted-foreground hover:bg-accent"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast harus dipakai di dalam ToastProvider')
  return context
}