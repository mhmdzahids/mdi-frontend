import { useProduction1Store } from '../store/production1Store'
import { ScanInIcon, ScanOutIcon } from './Icons'
import ScanFeedbackBanner from './ScanFeedbackBanner'

/**
 * Komponen Bersama ScanActionBar untuk 4 Halaman Karyawan MES:
 * - Giling & Mix (Daging & Adonan)
 * - Bumbu Sparta
 * - Kulit Pangsit
 * - Saos Dimsum
 * 
 * Karakteristik Visual & Perilaku:
 * - Menekan tombol langsung membuka window kamera pemindai
 * - Tinggi seragam min-h-[var(--size-hero-card,96px)] sejajar kartu ringkasan
 * - Latar solid brand-blue (#4685ac), teks & ikon putih dari lucide-react
 * - Responsive & tahan skala font 130%
 */
export default function ScanActionBar({
  stationId,
  stationName,
  targetName = 'Divisi Tujuan',
  scanMode = '1X',
  readyCount = 0,
  pendingCount = 0,
  inTransitCount = 0,
  scanInSubtext,
  className = ''
}) {
  const startScanSession = useProduction1Store((s) => s.startScanSession)
  const openCameraScanner = useProduction1Store((s) => s.openCameraScanner)

  // Aturan tampil tombol:
  // - Di Giling & Mix (MEAT_STATION), Bumbu Sparta (SEASONING_STATION), & Kulit Pangsit (WRAPPER_STATION): Scan In SELALU tampil berdampingan dengan Scan Out.
  // - Di Saos: Scan In tampil jika mode 2x ATAU ada kiriman barang masuk transit (inTransitCount > 0).
  const isDualScanStation = stationId === 'MEAT_STATION' || stationId === 'SEASONING_STATION' || stationId === 'WRAPPER_STATION'
  const showScanIn = isDualScanStation || scanMode === '2X' || inTransitCount > 0
  const isSingleButton = !showScanIn

  // Keterangan teks Scan In (Scan Out bersih tanpa badge)
  const resolvedScanInText = scanInSubtext !== undefined
    ? scanInSubtext
    : (inTransitCount > 0
        ? `${inTransitCount} kiriman masuk`
        : (scanMode === '2X' && pendingCount > 0
            ? `${pendingCount} perlu scan in`
            : null))

  // Klik langsung buka modal kamera pemindai
  const handleScanIn = () => {
    startScanSession(stationId, 'SCAN_IN')
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate(50)
    }
    openCameraScanner({
      mode: 'UNIVERSAL',
      title: `Scan In ${stationName}`
    })
  }

  const handleScanOut = () => {
    startScanSession(stationId, 'SCAN_OUT')
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate(50)
    }
    openCameraScanner({
      mode: 'UNIVERSAL',
      title: `Scan Out ${stationName}`
    })
  }

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Grid Tombol Scan: sejajar, permukaan solid bersih */}
      <div className={`grid gap-3 ${isSingleButton ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {showScanIn && (
          <button
            type="button"
            onClick={handleScanIn}
            className="min-h-[88px] sm:min-h-[96px] rounded-2xl p-4 flex flex-col items-center justify-center text-center transition-[background-color,transform] duration-150 ease-out cursor-pointer active:scale-[0.98] select-none bg-[#3A6B80] hover:bg-[#2E5566] text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2C3E50] focus-visible:ring-offset-2"
            title="Scan in untuk menerima atau memasukkan barang ke stok fisik"
          >
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center mb-2 border border-white/15 shrink-0">
              <ScanInIcon size={20} strokeWidth={1.75} className="text-white" />
            </div>

            <span className="text-sm sm:text-base font-semibold text-white leading-tight block">
              Scan in
            </span>

            {resolvedScanInText && (
              <span className="mt-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-white/95 text-[#2C3E50] tabular-nums block max-w-full truncate leading-tight">
                {resolvedScanInText}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={handleScanOut}
          className={`min-h-[88px] sm:min-h-[96px] ${
            isSingleButton ? 'w-full' : ''
          } rounded-2xl p-4 flex flex-col items-center justify-center text-center transition-[background-color,transform] duration-150 ease-out cursor-pointer active:scale-[0.98] select-none bg-[#8F6A16] hover:bg-[#7A5912] text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8F6A16] focus-visible:ring-offset-2`}
          title={`Scan out untuk mengirim barang menuju ${targetName}`}
        >
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center mb-2 border border-white/15 shrink-0">
            <ScanOutIcon size={20} strokeWidth={1.75} className="text-white" />
          </div>

          <span className="text-sm sm:text-base font-semibold text-white leading-tight block">
            Scan out
          </span>
        </button>
      </div>

      {/* Hasil Scan Semantik dengan Tombol Undo */}
      <ScanFeedbackBanner />
    </div>
  )
}
