import { useEffect } from 'react'
import { useProduction1Store } from '../store/production1Store'
import { CheckIcon, AlertIcon, XIcon } from './Icons'
import { Info } from 'lucide-react'

export default function ToastNotification() {
  const actionFeedback = useProduction1Store((s) => s.actionFeedback)
  const clearFeedback = useProduction1Store((s) => s.clearFeedback)

  // Auto-dismiss setelah 3.5 detik + Haptic getar di smartphone
  useEffect(() => {
    if (!actionFeedback) return

    // Haptic feedback jika didukung perangkat (misal HP Android di dapur pabrik)
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        if (actionFeedback.type === 'error') {
          navigator.vibrate([60, 50, 60])
        } else {
          navigator.vibrate(40)
        }
      }
    } catch {
      // ignore
    }

    const timer = setTimeout(() => {
      clearFeedback()
    }, 3500)
    return () => clearTimeout(timer)
  }, [actionFeedback, clearFeedback])

  if (!actionFeedback) return null

  const isError = actionFeedback.type === 'error'
  const isInfo = actionFeedback.type === 'info'

  return (
    <aside
      aria-label="Notifikasi sistem"
      className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-[10000] w-[calc(100vw-2rem)] max-w-sm pointer-events-none transition-opacity duration-200"
    >
      <div
        className={`pointer-events-auto relative overflow-hidden flex items-center justify-between text-xs px-4 py-3 rounded-xl border shadow-[0_8px_24px_rgba(44,62,80,0.08)] animate-in fade-in slide-in-from-bottom-2 duration-200 ${
          isError
            ? 'bg-rose-50 text-rose-950 border-rose-200'
            : isInfo
              ? 'bg-amber-50 text-amber-950 border-amber-200'
              : 'bg-emerald-50 text-emerald-950 border-emerald-200'
        }`}
      >
        <div className="flex items-center gap-2.5 truncate pr-2">
          <div
            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
              isError
                ? 'bg-rose-100 text-rose-700'
                : isInfo
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            {isError ? (
              <AlertIcon className="w-3.5 h-3.5 shrink-0 stroke-[1.75]" />
            ) : isInfo ? (
              <Info className="w-3.5 h-3.5 shrink-0 stroke-[1.75]" />
            ) : (
              <CheckIcon className="w-3.5 h-3.5 shrink-0 stroke-[1.75]" />
            )}
          </div>
          <span className="truncate font-medium text-xs leading-snug">
            {actionFeedback.message}
          </span>
        </div>

        <button
          type="button"
          onClick={clearFeedback}
          className="w-7 h-7 flex items-center justify-center hover:bg-black/5 rounded-lg text-neutral-500 hover:text-neutral-900 shrink-0 cursor-pointer transition-colors"
          title="Tutup"
          aria-label="Tutup notifikasi"
        >
          <XIcon className="w-3.5 h-3.5" />
        </button>

        {/* Garis Countdown Timer Halus */}
        <div
          className={`absolute bottom-0 left-0 right-0 h-[2px] ${
            isError ? 'bg-rose-500' : isInfo ? 'bg-amber-500' : 'bg-emerald-600'
          }`}
          style={{
            animation: 'shrinkWidth 3.5s linear forwards'
          }}
        />
      </div>

      <style>{`
        @keyframes shrinkWidth {
          from { width: 100%; }
          to { width: 0%; }
        }
      `}</style>
    </aside>
  )
}
