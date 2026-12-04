import { motion, AnimatePresence } from 'motion/react'
import { QrCode, X, CheckCircle2, Loader2, AlertCircle } from 'lucide-react'

function formatRupiah(val) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(val || 0)
}

export default function POSQrisModal({
  isOpen,
  onClose,
  totalAmount,
  customerName,
  qrisImageUrl,
  onConfirmComplete,
  isSubmitting
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 select-none">
          {/* Backdrop blur kuat agar buyer tidak bisa melihat credentials di layar belakang */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/75 backdrop-blur-xl"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', damping: 25, stiffness: 320 }}
            className="relative w-full max-w-sm z-10 flex flex-col bg-white border border-[#EDE8DF] shadow-2xl rounded-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-[#EDE8DF] bg-[#F5F1EB]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#2C3E50] text-white flex items-center justify-center shadow-2xs">
                  <QrCode className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-bold font-heading text-[#2C3E50] block">
                    PEMBAYARAN QRIS
                  </span>
                  <span className="text-[10px] text-[#6B7B8D]">
                    QRIS Resmi Toko
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                aria-label="Tutup overlay QRIS"
                className="w-7 h-7 rounded-lg bg-white border border-[#EDE8DF] hover:bg-[#EDE8DF] text-[#6B7B8D] hover:text-[#2C3E50] flex items-center justify-center cursor-pointer transition-colors disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content */}
            <div className="p-5 text-center space-y-4">
              <div className="space-y-0.5">
                <span className="text-[11px] font-medium text-[#6B7B8D] block">
                  Total Tagihan ({customerName || 'Walk-in'}):
                </span>
                <span className="text-2xl font-black text-[#2C3E50] font-heading tabular-nums block">
                  {formatRupiah(totalAmount)}
                </span>
              </div>

              {qrisImageUrl ? (
                <div className="inline-block p-2.5 bg-white rounded-2xl border border-[#EDE8DF] shadow-md">
                  <img
                    src={qrisImageUrl}
                    alt="QRIS Toko"
                    className="w-60 h-60 sm:w-64 sm:h-64 object-contain rounded-xl mx-auto"
                  />
                </div>
              ) : (
                <div className="py-10 px-4 space-y-2 text-center bg-[#F5F1EB] rounded-2xl border border-[#EDE8DF]">
                  <AlertCircle className="w-7 h-7 text-[#E8352D] mx-auto" />
                  <span className="text-xs text-[#2C3E50] font-semibold block">
                    PNG QRIS Toko Belum Diatur
                  </span>
                  <span className="text-[11px] text-[#6B7B8D] block">
                    Unggah gambar QRIS toko melalui halaman Pengelola &rarr; Pembayaran.
                  </span>
                </div>
              )}

              <p className="text-[11px] text-[#6B7B8D]">
                Tunjukkan QRIS di atas kepada pembeli, lalu tekan <strong>Selesai</strong> setelah pembayaran diterima.
              </p>
            </div>

            {/* Footer Actions */}
            <div className="p-4 bg-[#F5F1EB] border-t border-[#EDE8DF] flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="h-10 px-4 rounded-xl bg-white border border-[#EDE8DF] hover:bg-[#EDE8DF] text-[#2C3E50] text-xs font-bold cursor-pointer transition-colors disabled:opacity-40"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={onConfirmComplete}
                className="flex-1 h-10 rounded-xl bg-[#2F7D5B] hover:bg-[#256348] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Selesai</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
