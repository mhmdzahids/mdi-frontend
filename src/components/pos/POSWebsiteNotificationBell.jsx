import { useState, useEffect, useRef, useCallback } from 'react'
import { Bell, Globe, ArrowRight, CheckCheck, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { apiGet } from '../../utils/api'
import { useProduction1Store } from '../../store/production1Store'

const POLL_INTERVAL_MS = 5000
const MAX_STORED_SEEN_IDS = 120

function loadSeenIds(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveSeenIds(storageKey, ids) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(ids.slice(-MAX_STORED_SEEN_IDS)))
  } catch {
    // ignore storage quota errors
  }
}

function formatNotifTime(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit'
  }) + ' WIB'
}

function formatOrderItemsSummary(items = []) {
  if (!Array.isArray(items) || items.length === 0) return ''
  return items
    .map((it) => `${it.product_name || it.product_id} x${it.qty_ordered}`)
    .join(', ')
}

/**
 * Lonceng notifikasi pada navbar kasir untuk pesanan masuk dari channel Website.
 * Menampilkan badge lingkaran merah saat ada pesanan website baru yang belum dilihat.
 */
export default function POSWebsiteNotificationBell() {
  const currentUser = useProduction1Store((s) => s.currentUser)
  const setProd2Tab = useProduction1Store((s) => s.setProd2Tab)
  const setPendingQueueChannelFilter = useProduction1Store((s) => s.setPendingQueueChannelFilter)

  const userKey = currentUser?.username || currentUser?.id || 'pos'
  const storageKey = `mdi_seen_web_orders_${userKey}`

  const [pendingOrders, setPendingOrders] = useState([])
  const [seenIds, setSeenIds] = useState(() => loadSeenIds(storageKey))
  const [highlightIds, setHighlightIds] = useState([])
  const [isOpen, setIsOpen] = useState(false)

  const containerRef = useRef(null)

  useEffect(() => {
    setSeenIds(loadSeenIds(storageKey))
  }, [storageKey])

  const fetchPendingWebsiteOrders = useCallback(async () => {
    try {
      const data = await apiGet('/pos/orders?status=PENDING_SCAN&channel=WEBSITE', { silent: true })
      if (Array.isArray(data)) {
        setPendingOrders(data)
      }
    } catch {
      // silent polling failure; retry on next tick
    }
  }, [])

  useEffect(() => {
    fetchPendingWebsiteOrders()

    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchPendingWebsiteOrders()
      }
    }, POLL_INTERVAL_MS)

    const handleVisibilityOrUpdate = () => {
      if (document.visibilityState === 'visible') {
        fetchPendingWebsiteOrders()
      }
    }

    const handleOrdersUpdated = () => {
      fetchPendingWebsiteOrders()
    }

    document.addEventListener('visibilitychange', handleVisibilityOrUpdate)
    window.addEventListener('mdi:pos-orders-updated', handleOrdersUpdated)

    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', handleVisibilityOrUpdate)
      window.removeEventListener('mdi:pos-orders-updated', handleOrdersUpdated)
    }
  }, [fetchPendingWebsiteOrders])

  // Tutup panel saat klik di luar area popover atau menekan tombol Escape
  useEffect(() => {
    if (!isOpen) return

    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const unreadOrders = pendingOrders.filter((ord) => !seenIds.includes(ord.id))
  const unreadCount = unreadOrders.length

  const markOrdersSeen = useCallback((orders) => {
    if (!orders || orders.length === 0) return
    setSeenIds((prev) => {
      const merged = Array.from(new Set([...prev, ...orders.map((o) => o.id)]))
      saveSeenIds(storageKey, merged)
      return merged
    })
  }, [storageKey])

  const handleTogglePanel = () => {
    setIsOpen((prev) => {
      const next = !prev
      if (next) {
        // Tandai item baru untuk disorot di dalam panel, lalu bersihkan badge lingkaran di navbar
        setHighlightIds(unreadOrders.map((o) => o.id))
        markOrdersSeen(pendingOrders)
        fetchPendingWebsiteOrders()
      }
      return next
    })
  }

  const handleOpenWebsiteQueue = () => {
    markOrdersSeen(pendingOrders)
    setIsOpen(false)
    setPendingQueueChannelFilter('WEBSITE')
    setProd2Tab('POS_QUEUE')
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleTogglePanel}
        aria-expanded={isOpen}
        aria-label={
          unreadCount > 0
            ? `Notifikasi pesanan website: ${unreadCount} pesanan baru`
            : 'Notifikasi pesanan website'
        }
        title="Notifikasi Pesanan Website"
        className={`relative min-w-[44px] min-h-[44px] w-10 h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4685ac] ${
          isOpen
            ? 'bg-[#EEF5F9] border-[#4685ac]/50 text-[#3A6B80]'
            : unreadCount > 0
            ? 'bg-white border-[#FECACA] text-[#2C3E50] hover:bg-[#FEF2F2]'
            : 'bg-white border-[#EDE8DF] text-[#556575] hover:bg-[#F5F1EB] hover:text-[#2C3E50]'
        }`}
      >
        <Bell className="w-[18px] h-[18px] stroke-[2.2]" aria-hidden="true" />

        {/* Badge lingkaran ketika ada notifikasi pesanan website baru */}
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E8352D] text-white border-2 border-white text-[10px] font-extrabold leading-none flex items-center justify-center tabular-nums shadow-xs"
          >
            <span className="absolute inset-0 rounded-full bg-[#E8352D] animate-ping opacity-45" />
            <span className="relative">{unreadCount > 9 ? '9+' : unreadCount}</span>
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="fixed left-3 right-3 top-[64px] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 bg-white border border-[#EDE8DF] rounded-2xl shadow-xl z-50 overflow-hidden"
          >
            {/* Header Panel */}
            <div className="px-3.5 py-2.5 border-b border-[#EDE8DF] bg-[#FDFCFB] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Globe className="w-4 h-4 text-[#4685ac] shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold text-[#2C3E50] truncate">
                  Pesanan Website
                </span>
                {pendingOrders.length > 0 && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#EEF5F9] text-[#4685ac] tabular-nums shrink-0">
                    {pendingOrders.length}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Tutup notifikasi"
                className="w-7 h-7 rounded-lg text-[#6B7B8D] hover:text-[#2C3E50] hover:bg-[#F5F1EB] flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Daftar Pesanan Website (Summary Ringkas) */}
            <div className="max-h-60 overflow-y-auto divide-y divide-[#EDE8DF]/70">
              {pendingOrders.length === 0 ? (
                <div className="px-3.5 py-5 text-center flex items-center justify-center gap-2 text-[#6B7B8D]">
                  <CheckCheck className="w-4 h-4 text-[#B7C3CE] shrink-0" aria-hidden="true" />
                  <span className="text-xs font-medium">
                    Tidak ada pesanan website menunggu
                  </span>
                </div>
              ) : (
                pendingOrders.map((ord) => {
                  const isNewlyArrived = highlightIds.includes(ord.id)
                  const itemsSummary = formatOrderItemsSummary(ord.items)

                  return (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={handleOpenWebsiteQueue}
                      className={`w-full text-left px-3.5 py-2.5 hover:bg-[#F5F1EB]/70 transition-colors cursor-pointer space-y-1 ${
                        isNewlyArrived ? 'bg-[#EEF5F9]/45' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isNewlyArrived && (
                            <span className="w-2 h-2 rounded-full bg-[#E8352D] shrink-0" aria-label="Baru" />
                          )}
                          <span className="text-[11px] font-mono font-bold text-[#2C3E50] shrink-0">
                            #{ord.order_no}
                          </span>
                          <span className="text-[11px] text-[#556575] truncate">
                            • {ord.customer_name || 'Pembeli Web'}
                          </span>
                        </div>
                        <span className="text-[10px] text-[#6B7B8D] tabular-nums shrink-0">
                          {formatNotifTime(ord.created_at)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#6B7B8D] truncate min-w-0">
                          {itemsSummary || 'Pesanan website'}
                        </span>
                        <span className="text-[11px] font-bold text-[#4685ac] tabular-nums shrink-0">
                          {ord.total_items} pack
                        </span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>

            {/* Footer Action */}
            <div className="px-3 py-2 border-t border-[#EDE8DF] bg-[#FDFCFB]">
              <button
                type="button"
                onClick={handleOpenWebsiteQueue}
                className="w-full min-h-[36px] px-3 rounded-xl bg-[#4685ac] hover:bg-[#3A6B80] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
              >
                <span>Buka Antrean Website</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
