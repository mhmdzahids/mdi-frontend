import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { X, Plus, Minus, ShoppingBag, Bike, AlertCircle, Loader2 } from 'lucide-react'
import { OJOL_PLATFORMS } from './channelThemes'

function formatRupiah(val) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(val || 0)
}

const PREFIX_STRIP_REGEX = /^(SPF|GRB|GF)-?/i

export default function POSNewOjolOrderModal({
  isOpen,
  onClose,
  products = [],
  inventoryStock = {},
  onSubmit
}) {
  const [channel, setChannel] = useState('SHOPEEFOOD')
  const [orderCode, setOrderCode] = useState('')
  const [driverName, setDriverName] = useState('')
  const [itemQtys, setItemQtys] = useState({})
  const [formError, setFormError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const orderInputRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    setChannel('SHOPEEFOOD')
    setOrderCode('')
    setDriverName('')
    setItemQtys({})
    setFormError(null)
    setIsSubmitting(false)
    const timer = setTimeout(() => orderInputRef.current?.focus(), 100)
    return () => clearTimeout(timer)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose?.()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isSubmitting, onClose])

  if (!isOpen) return null

  const selectedChannel = OJOL_PLATFORMS.find((c) => c.id === channel) || OJOL_PLATFORMS[0]

  const handleQtyChange = (productId, delta, maxStock) => {
    setFormError(null)
    setItemQtys((prev) => {
      const current = prev[productId] || 0
      const upperBound = maxStock !== null ? maxStock : Infinity
      const next = Math.min(upperBound, Math.max(0, current + delta))
      return { ...prev, [productId]: next }
    })
  }

  const cleanCode = orderCode.replace(PREFIX_STRIP_REGEX, '').trim()
  const totalPacks = Object.values(itemQtys).reduce((a, b) => a + b, 0)
  const totalAmount = products.reduce((acc, p) => {
    const qty = itemQtys[p.id] || 0
    return acc + qty * (p.price || 0)
  }, 0)

  const canSubmit = cleanCode.length > 0 && totalPacks > 0 && !isSubmitting

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!cleanCode) {
      setFormError('Masukkan kode nomor order atau resi terlebih dahulu.')
      orderInputRef.current?.focus()
      return
    }

    const items = []
    products.forEach((p) => {
      const q = itemQtys[p.id] || 0
      if (q > 0) {
        items.push({
          product_id: p.id,
          product_name: p.name,
          qty: q,
          price: p.price || 0
        })
      }
    })

    if (items.length === 0) {
      setFormError('Pilih minimal 1 kemasan produk.')
      return
    }

    setFormError(null)
    setIsSubmitting(true)
    try {
      await onSubmit({
        order_no: `${selectedChannel.prefix}${cleanCode}`.toUpperCase(),
        channel,
        customer_name: driverName.trim() || undefined,
        items
      })
    } catch (err) {
      setFormError(err?.message || 'Gagal memasukkan pesanan ke antrean.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 select-none">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !isSubmitting && onClose?.()}
          className="fixed inset-0 bg-black/55 backdrop-blur-xs"
        />

        {/* Modal Window */}
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-ojol-modal-title"
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ type: 'spring', damping: 28, stiffness: 360 }}
          className="relative w-full max-w-md bg-white rounded-2xl border border-[#EDE8DF] shadow-xl z-10 max-h-[92vh] flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-5 py-4 border-b border-[#EDE8DF] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#F5F1EB] border border-[#EDE8DF] flex items-center justify-center text-[#3A6B80] shrink-0">
                <Bike className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="new-ojol-modal-title"
                  className="text-base font-extrabold text-[#2C3E50] font-heading truncate"
                >
                  Pesanan Ojol
                </h2>
                <p className="text-xs text-[#6B7B8D]">
                  Catat order aplikasi untuk antrean scan.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              aria-label="Tutup dialog pesanan ojol"
              className="w-11 h-11 -mr-2 rounded-xl text-[#6B7B8D] hover:text-[#2C3E50] hover:bg-[#F5F1EB] flex items-center justify-center cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A6B80] disabled:opacity-50"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col min-h-0 flex-1">
            <div className="px-5 py-4 overflow-y-auto space-y-4">
              {/* Inline Validation Alert */}
              <AnimatePresence>
                {formError && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    role="alert"
                    className="p-2.5 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-[#B42318] text-xs font-medium flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{formError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFormError(null)}
                      aria-label="Tutup pesan error"
                      className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-black/5 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Platform Selector */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-[#2C3E50] block">
                  Platform
                </span>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Pilih platform ojol">
                  {OJOL_PLATFORMS.map((c) => {
                    const active = channel === c.id
                    return (
                      <button
                        key={c.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setChannel(c.id)
                          setFormError(null)
                          orderInputRef.current?.focus()
                        }}
                        className={`min-h-[44px] px-2 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer flex items-center justify-center ${
                          active
                            ? c.activeButton
                            : 'border-[#EDE8DF] bg-[#F5F1EB] text-[#556575] hover:bg-[#EDE8DF]'
                        }`}
                      >
                        {c.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Nomor Order dengan Prefiks Platform */}
              <div className="space-y-1.5">
                <label
                  htmlFor="ojol-order-code"
                  className="text-xs font-bold text-[#2C3E50] block"
                >
                  Nomor order / resi <span className="text-[#D92D20]">*</span>
                </label>
                <div className={`flex items-center h-11 rounded-xl border-2 border-[#DED8CE] focus-within:ring-2 bg-white overflow-hidden transition-colors ${selectedChannel.ringClass}`}>
                  <span className={`h-full px-3 bg-[#F5F1EB] border-r border-[#EDE8DF] flex items-center font-mono font-extrabold text-xs shrink-0 select-none ${selectedChannel.prefixText}`}>
                    {selectedChannel.prefix}
                  </span>
                  <input
                    id="ojol-order-code"
                    ref={orderInputRef}
                    type="text"
                    value={orderCode}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase()
                      setOrderCode(val.replace(PREFIX_STRIP_REGEX, ''))
                      if (formError) setFormError(null)
                    }}
                    placeholder="Contoh: 8821"
                    className="flex-1 min-w-0 h-full px-3 text-xs sm:text-sm font-mono font-bold text-[#2C3E50] placeholder:font-sans placeholder:font-normal placeholder:text-[#8C9BA8] focus:outline-none bg-white"
                  />
                </div>
              </div>

              {/* Nama Driver (Opsional) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="ojol-driver-name"
                  className="text-xs font-bold text-[#2C3E50] block"
                >
                  Nama driver <span className="font-normal text-[#6B7B8D]">(opsional)</span>
                </label>
                <input
                  id="ojol-driver-name"
                  type="text"
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="Contoh: Budi"
                  className="w-full h-11 bg-white border border-[#DED8CE] focus:border-[#3A6B80] focus:ring-2 focus:ring-[#3A6B80]/15 rounded-xl px-3.5 text-xs sm:text-sm text-[#2C3E50] placeholder:text-[#8C9BA8] focus:outline-none transition-colors"
                />
              </div>

              {/* Daftar Produk & Total Terintegrasi */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-[#2C3E50] block">
                  Daftar kemasan
                </span>

                {products.length === 0 ? (
                  <div className="p-4 rounded-xl border border-[#EDE8DF] bg-[#FAF8F4] text-xs text-[#556575] text-center">
                    Belum ada produk aktif untuk dipilih.
                  </div>
                ) : (
                  <div className="border border-[#EDE8DF] rounded-xl bg-white overflow-hidden">
                    <div className="divide-y divide-[#EDE8DF]">
                      {products.map((p) => {
                        const qty = itemQtys[p.id] || 0
                        const stockInfo = inventoryStock?.[p.id]
                        const verifiedStock = stockInfo ? (stockInfo.verified_sales_stock ?? 0) : null
                        const remaining = verifiedStock !== null ? Math.max(0, verifiedStock - qty) : null
                        const isAtMax = verifiedStock !== null && qty >= verifiedStock
                        const isOutOfStock = verifiedStock !== null && verifiedStock <= 0

                        return (
                          <div
                            key={p.id}
                            className={`p-3 flex items-center justify-between gap-2.5 transition-colors ${
                              qty > 0 ? 'bg-[#F4FAF6]' : 'bg-white'
                            }`}
                          >
                            <div className="min-w-0">
                              <span className="text-xs sm:text-sm font-bold text-[#2C3E50] block truncate">
                                {p.name}
                              </span>
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#6B7B8D] mt-0.5">
                                <span>{p.spec || 'Pack'}</span>
                                <span>·</span>
                                <span className="font-semibold text-[#2C3E50] tabular-nums">
                                  {formatRupiah(p.price)}
                                </span>
                                {verifiedStock !== null && (
                                  <>
                                    <span>·</span>
                                    <span
                                      className={`font-semibold tabular-nums ${
                                        isOutOfStock
                                          ? 'text-[#B42318]'
                                          : remaining <= 5
                                            ? 'text-amber-700'
                                            : 'text-[#2F7D5B]'
                                      }`}
                                    >
                                      {isOutOfStock ? 'Stok habis' : `Stok: ${remaining}`}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Stepper -/+ dengan target sentuh 40-44px */}
                            <div className="inline-flex items-center bg-[#F5F1EB] rounded-xl p-0.5 border border-[#DED8CE] shrink-0">
                              <button
                                type="button"
                                onClick={() => handleQtyChange(p.id, -1, verifiedStock)}
                                disabled={qty <= 0 || isSubmitting}
                                aria-label={`Kurangi jumlah ${p.name}`}
                                className="w-10 h-10 rounded-lg bg-white border border-[#EDE8DF] text-[#2C3E50] flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer hover:bg-[#FAF8F4] transition-colors"
                              >
                                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <span className="w-8 text-center text-xs sm:text-sm font-mono font-extrabold text-[#2C3E50] tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleQtyChange(p.id, 1, verifiedStock)}
                                disabled={isAtMax || isSubmitting}
                                aria-label={`Tambah jumlah ${p.name}`}
                                className="w-10 h-10 rounded-lg bg-[#2C3E50] text-white flex items-center justify-center disabled:bg-[#E5E0D8] disabled:text-[#6B7B8D] disabled:cursor-not-allowed cursor-pointer hover:bg-[#1E2B37] transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    {/* Ringkasan Total Ringan */}
                    <div className="px-3.5 py-2.5 bg-[#FAF8F4] border-t border-[#EDE8DF] flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#556575] tabular-nums">
                        Total ({totalPacks} pack)
                      </span>
                      <span className="text-sm font-extrabold text-[#2C3E50] tabular-nums">
                        {formatRupiah(totalAmount)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-3.5 bg-[#FAF8F4] border-t border-[#EDE8DF] flex items-center justify-between gap-2.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl border border-[#DED8CE] bg-white text-[#2C3E50] hover:bg-[#F5F1EB] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A6B80]"
              >
                Batal
              </button>

              <button
                type="submit"
                disabled={!canSubmit}
                className={`flex-1 min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A6B80] ${
                  canSubmit
                    ? 'bg-[#3A6B80] hover:bg-[#2F586B] text-white cursor-pointer shadow-xs'
                    : 'bg-[#E5E0D8] text-[#4E5965] border border-[#D4CEC3] cursor-not-allowed'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                    <span>Masuk ke Antrean</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}
