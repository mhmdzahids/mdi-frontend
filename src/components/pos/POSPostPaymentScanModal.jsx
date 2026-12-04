import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  Scan,
  Camera,
  Check,
  AlertCircle,
  Trash2,
  Clock,
  Printer,
  Loader2,
  X,
  Minus,
  Plus,
  QrCode
} from 'lucide-react'
import { apiPost } from '../../utils/api'
import { playSuccessBeep, playErrorBeep, playOrderCompleteChime } from '../../utils/soundFx'
import POSCameraScannerModal from './POSCameraScannerModal'

function formatRupiah(val) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(val || 0)
}

export default function POSPostPaymentScanModal({
  isOpen,
  onClose,
  paymentMethod = 'CASH',
  cartItems = [],
  onUpdateCartItems,
  onUpdateItemQty,
  onFinalizeComplete,
  onSaveToQueue,
  isSubmitting,
  isAudioEnabled = true
}) {
  const [barcodeInput, setBarcodeInput] = useState('')
  const [isScanning, setIsScanning] = useState(false)
  const [isCameraOpen, setIsCameraOpen] = useState(false)
  const [scanFeedback, setScanFeedback] = useState(null)
  const inputRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    const timer = setTimeout(() => inputRef.current?.focus(), 120)
    return () => clearTimeout(timer)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isCameraOpen && !isSubmitting) {
        onClose?.()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isCameraOpen, isSubmitting, onClose])

  if (!isOpen) return null

  const totalItems = cartItems.reduce((acc, it) => acc + (it.qty || 1), 0)
  const totalScanned = cartItems.reduce(
    (acc, it) => acc + ((it.scanned_lots && it.scanned_lots.length) || 0),
    0
  )
  const totalAmount = cartItems.reduce(
    (acc, it) => acc + ((it.price || 0) * (it.qty || 1)),
    0
  )
  const isComplete = totalScanned >= totalItems && totalItems > 0

  const handleScanCode = async (code) => {
    const clean = (code || '').trim().toUpperCase()
    if (!clean) return

    // Cegah scan ganda dalam transaksi ini
    const isAlreadyScanned = cartItems.some((it) =>
      (it.scanned_lots || []).includes(clean)
    )
    if (isAlreadyScanned) {
      if (isAudioEnabled) playErrorBeep()
      setScanFeedback({
        type: 'error',
        text: `Kode ${clean} sudah discan pada pesanan ini.`
      })
      setBarcodeInput('')
      setTimeout(() => inputRef.current?.focus(), 50)
      return
    }

    setIsScanning(true)
    setScanFeedback(null)

    try {
      // 1. Validasi kemasan fisik ke backend
      const res = await apiPost('/pos/scan-lot', { lot_qr_code: clean })

      // 2. Cocokkan dengan item pesanan yang masih membutuhkan scan
      const targetIndex = cartItems.findIndex(
        (it) =>
          it.product_id === res.product_id &&
          (it.scanned_lots || []).length < it.qty
      )

      if (targetIndex < 0) {
        const isProductInCart = cartItems.some((it) => it.product_id === res.product_id)
        if (isAudioEnabled) playErrorBeep()
        setScanFeedback({
          type: 'error',
          text: isProductInCart
            ? `Kuota ${res.product_name} sudah lengkap.`
            : `Kode ${clean} milik ${res.product_name}, tidak ada di pesanan ini.`
        })
        setBarcodeInput('')
        return
      }

      // 3. Tambahkan lot ke item tersebut
      const updated = [...cartItems]
      const currentLots = updated[targetIndex].scanned_lots || []
      updated[targetIndex] = {
        ...updated[targetIndex],
        scanned_lots: [...currentLots, clean]
      }

      onUpdateCartItems(updated)

      const newTotalScanned = totalScanned + 1
      if (newTotalScanned >= totalItems) {
        if (isAudioEnabled) playOrderCompleteChime()
        setScanFeedback({
          type: 'success',
          text: `${res.product_name} (${clean}) terverifikasi. Semua kemasan lengkap.`
        })
      } else {
        if (isAudioEnabled) playSuccessBeep()
        setScanFeedback({
          type: 'success',
          text: `${res.product_name} (${clean}) terverifikasi.`
        })
      }

      setBarcodeInput('')
    } catch (err) {
      if (isAudioEnabled) playErrorBeep()
      setScanFeedback({
        type: 'error',
        text: err?.message || `Kode ${clean} tidak valid atau sudah terjual.`
      })
      setBarcodeInput('')
    } finally {
      setIsScanning(false)
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }

  const handleRemoveLot = (productId, lotCode) => {
    if (isAudioEnabled) playErrorBeep()
    const updated = cartItems.map((it) => {
      if (it.product_id !== productId) return it
      return {
        ...it,
        scanned_lots: (it.scanned_lots || []).filter((c) => c !== lotCode)
      }
    })
    onUpdateCartItems(updated)
    setScanFeedback({
      type: 'info',
      text: `Kode ${lotCode} dilepas.`
    })
    setTimeout(() => inputRef.current?.focus(), 50)
  }

  const handleAdjustItemQty = (item, delta) => {
    const scannedCount = (item.scanned_lots && item.scanned_lots.length) || 0
    const minQty = Math.max(cartItems.length === 1 ? 1 : 0, scannedCount)
    const nextQty = item.qty + delta
    if (nextQty < minQty) return

    if (onUpdateItemQty) {
      onUpdateItemQty(item.product_id, nextQty)
    } else {
      const updated = nextQty <= 0
        ? cartItems.filter((it) => it.product_id !== item.product_id)
        : cartItems.map((it) =>
            it.product_id === item.product_id ? { ...it, qty: nextQty } : it
          )
      onUpdateCartItems(updated)
    }

    setScanFeedback({
      type: 'info',
      text: nextQty <= 0
        ? `${item.product_name} dihapus dari pesanan.`
        : `Jumlah ${item.product_name} disesuaikan menjadi ${nextQty} pack.`
    })
    setTimeout(() => inputRef.current?.focus(), 50)
  }

  const isQrisFlow = paymentMethod === 'QRIS'

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 select-none">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !isSubmitting && onClose?.()}
          className="fixed inset-0 bg-black/55 backdrop-blur-xs"
        />

        {/* Modal Container */}
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="post-payment-scan-title"
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ type: 'spring', damping: 28, stiffness: 360 }}
          className="relative w-full max-w-lg z-10 flex flex-col bg-white border border-[#EDE8DF] shadow-xl rounded-2xl overflow-hidden max-h-[92vh]"
        >
          {/* Header */}
          <div className="px-5 pt-4 pb-3.5 border-b border-[#EDE8DF] flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="post-payment-scan-title"
                className="text-base font-extrabold text-[#2C3E50] font-heading"
              >
                Scan Kemasan Fisik
              </h2>
              <p className="text-xs text-[#6B7B8D] mt-0.5">
                {isQrisFlow
                  ? 'Scan semua kemasan sebelum menampilkan kode QRIS.'
                  : 'Scan semua kemasan sebelum mencetak struk.'}
              </p>
            </div>

            {onClose && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                aria-label="Tutup dialog"
                className="w-11 h-11 -mr-2 -mt-1 rounded-xl text-[#6B7B8D] hover:text-[#2C3E50] hover:bg-[#F5F1EB] flex items-center justify-center cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A6B80] disabled:opacity-50"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Body Content */}
          <div className="px-5 py-4 overflow-y-auto space-y-4 max-h-[58vh]">
            {/* Barcode Scanner Input */}
            <div className="space-y-2">
              <label htmlFor="post-scan-barcode-input" className="sr-only">
                Scan barcode atau ketik kode lot kemasan
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Scan
                    className="w-4 h-4 text-[#6B7B8D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="post-scan-barcode-input"
                    ref={inputRef}
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleScanCode(barcodeInput)
                      }
                    }}
                    placeholder="Scan barcode atau ketik kode lot..."
                    disabled={isComplete || isScanning}
                    className="w-full h-11 bg-[#F5F1EB] border border-[#DED8CE] focus:border-[#4685ac] focus:bg-white focus:ring-2 focus:ring-[#4685ac]/20 rounded-xl pl-10 pr-3 text-xs sm:text-sm font-mono font-semibold text-[#2C3E50] placeholder:font-sans placeholder:text-[#6B7B8D] focus:outline-none transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setIsCameraOpen(true)}
                  disabled={isComplete || isScanning}
                  aria-label="Scan lewat kamera"
                  className="w-11 h-11 rounded-xl bg-white border border-[#DED8CE] hover:bg-[#F5F1EB] text-[#2C3E50] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A6B80]"
                  title="Scan lewat kamera"
                >
                  <Camera className="w-5 h-5 text-[#3A6B80]" aria-hidden="true" />
                </button>
              </div>

              {/* Feedback Alert */}
              <AnimatePresence>
                {scanFeedback && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    role={scanFeedback.type === 'error' ? 'alert' : 'status'}
                    aria-live="polite"
                    className={`pl-3 pr-1.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 border ${
                      scanFeedback.type === 'success'
                        ? 'bg-[#F4FAF6] text-[#1F5D42] border-[#CDE5D7]'
                        : scanFeedback.type === 'error'
                          ? 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                          : 'bg-[#F2F7FA] text-[#2E596B] border-[#D1E3ED]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {scanFeedback.type === 'success' ? (
                        <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">{scanFeedback.text}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setScanFeedback(null)}
                      aria-label="Tutup notifikasi scan"
                      className="w-8 h-8 rounded-lg flex items-center justify-center opacity-75 hover:opacity-100 hover:bg-black/5 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A6B80]"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Daftar Kemasan + Ringkasan Total */}
            {cartItems.length === 0 ? (
              <div className="p-5 rounded-xl border border-[#EDE8DF] bg-[#FAF8F4] text-xs text-[#556575] text-center">
                Belum ada kemasan yang perlu discan.
              </div>
            ) : (
              <div className="border border-[#EDE8DF] rounded-xl overflow-hidden bg-white">
                <div className="divide-y divide-[#EDE8DF]">
                  {cartItems.map((it) => {
                    const scannedCount = (it.scanned_lots && it.scanned_lots.length) || 0
                    const isItemDone = scannedCount >= it.qty
                    const minQty = Math.max(cartItems.length === 1 ? 1 : 0, scannedCount)
                    const canDecrement = it.qty > minQty

                    return (
                      <div
                        key={it.product_id}
                        className={`p-3.5 transition-colors space-y-2 ${
                          isItemDone ? 'bg-[#F4FAF6]' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="text-sm font-bold text-[#2C3E50] block truncate">
                              {it.product_name}
                            </span>
                            {it.spec && (
                              <span className="text-xs text-[#6B7B8D] block mt-0.5">
                                {it.spec}
                              </span>
                            )}
                          </div>

                          {/* Kontrol terpadu: Kurangi / Progress Scan / Tambah */}
                          <div
                            className={`inline-flex items-center rounded-xl border p-0.5 shrink-0 ${
                              isItemDone
                                ? 'bg-[#EAF5EE] border-[#BCE3CF]'
                                : 'bg-[#F5F1EB] border-[#DED8CE]'
                            }`}
                          >
                            <button
                              type="button"
                              disabled={!canDecrement || isSubmitting}
                              onClick={() => handleAdjustItemQty(it, -1)}
                              aria-label={`Kurangi jumlah ${it.product_name}`}
                              title={
                                canDecrement
                                  ? 'Kurangi jumlah jika stok lemari kurang'
                                  : scannedCount >= it.qty
                                    ? 'Lepas kode kemasan dulu untuk mengurangi'
                                    : 'Minimal 1 item di pesanan'
                              }
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#2C3E50] hover:bg-white cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                            >
                              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>

                            <span
                              className={`px-2.5 text-xs font-bold tabular-nums inline-flex items-center gap-1 select-none ${
                                isItemDone ? 'text-[#1F5D42]' : 'text-[#2C3E50]'
                              }`}
                            >
                              {isItemDone && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                              <span>{scannedCount} / {it.qty} pack</span>
                            </span>

                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => handleAdjustItemQty(it, 1)}
                              aria-label={`Tambah jumlah ${it.product_name}`}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#2C3E50] hover:bg-white cursor-pointer disabled:opacity-35 transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {/* Kode Kemasan Terscan */}
                        {scannedCount > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#EDE8DF]">
                            {(it.scanned_lots || []).map((code) => (
                              <span
                                key={code}
                                className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-lg bg-white border border-[#CDE5D7] text-[11px] font-mono font-bold text-[#1F5D42]"
                              >
                                <span>{code}</span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveLot(it.product_id, code)}
                                  aria-label={`Lepas kode ${code}`}
                                  className="w-6 h-6 rounded flex items-center justify-center text-[#B42318] hover:bg-[#FEF3F2] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B42318]"
                                  title={`Lepas kode ${code}`}
                                >
                                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                {/* Ringkasan progres & tagihan di bagian bawah daftar */}
                <div className="px-3.5 py-2.5 bg-[#FAF8F4] border-t border-[#EDE8DF] flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#556575] tabular-nums">
                    Total ({totalScanned}/{totalItems} pack terscan)
                  </span>
                  <span className="text-sm font-extrabold text-[#2C3E50] tabular-nums">
                    {formatRupiah(totalAmount)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="px-5 py-3.5 bg-[#FAF8F4] border-t border-[#EDE8DF] flex items-center justify-between gap-3">
            {onSaveToQueue ? (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onSaveToQueue}
                className="min-h-[44px] px-3.5 rounded-xl bg-white border border-[#DED8CE] hover:bg-[#F5F1EB] text-[#2C3E50] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A6B80] disabled:opacity-50"
              >
                <Clock className="w-4 h-4 text-[#556575]" aria-hidden="true" />
                <span>Simpan ke Antrean</span>
              </button>
            ) : (
              <span />
            )}

            <button
              type="button"
              disabled={isSubmitting || !isComplete}
              onClick={onFinalizeComplete}
              className={`min-h-[44px] px-5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F7D5B] ml-auto ${
                isComplete && !isSubmitting
                  ? 'bg-[#2F7D5B] hover:bg-[#256348] text-white cursor-pointer shadow-xs'
                  : 'bg-[#E5E0D8] text-[#4E5965] border border-[#D4CEC3] cursor-not-allowed'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Menyimpan...</span>
                </>
              ) : isQrisFlow ? (
                <>
                  <QrCode className="w-4 h-4" aria-hidden="true" />
                  <span>Lanjut Bayar QRIS</span>
                </>
              ) : (
                <>
                  <Printer className="w-4 h-4" aria-hidden="true" />
                  <span>Selesai &amp; Cetak Struk</span>
                </>
              )}
            </button>
          </div>
        </motion.div>

        {/* Camera Scanner Support */}
        <POSCameraScannerModal
          isOpen={isCameraOpen}
          onClose={() => {
            setIsCameraOpen(false)
            setTimeout(() => inputRef.current?.focus(), 80)
          }}
          onScan={(code) => {
            setIsCameraOpen(false)
            handleScanCode(code)
          }}
        />
      </div>
    </AnimatePresence>
  )
}
