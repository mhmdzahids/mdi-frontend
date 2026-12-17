import { useProduction1Store } from '../store/production1Store'
import { getLotDateString, getDaysDiffFromToday } from '../utils/dateFilter'
import { canAccess } from '../utils/rbac'
import { Card, CardContent } from './ui/Card'
import { Badge } from './ui/Badge'

export default function StationTargetBanner({ type = 'MEAT' }) {
  const currentUser = useProduction1Store((s) => s.currentUser)
  const canEditPlan = canAccess('plan:update', currentUser)
  const setStation = useProduction1Store((s) => s.setStation)
  const dailyPlan = useProduction1Store((s) => s.dailyPlan) || {}
  const meatLots = useProduction1Store((s) => s.meatLots) || []
  const doughLots = useProduction1Store((s) => s.doughLots) || []
  const finishedGoodsLots = useProduction1Store((s) => s.finishedGoodsLots) || []
  const targetGilinganStore = useProduction1Store((s) => s.targetGilingan)

  // Tanggal kalender hari ini (WIB/Lokal)
  const now = new Date()
  const yyyy = now.getFullYear()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const todayDateStr = `${yyyy}-${mm}-${dd}`
  const todayCodeStr = `${yyyy}${mm}${dd}`

  const targetGilingan = dailyPlan.targetGilingan ?? targetGilinganStore ?? 0

  // 1. Tampilan Stasiun Daging & Mixer (Giling & Mix)
  if (type === 'MEAT') {
    // Hitung seluruh adonan kalis (AD-) dan gilingan (DG-) yang diproses HARI INI
    const allGilinganLots = [...doughLots, ...meatLots]
    const todayGilinganLots = allGilinganLots.filter((lot) => {
      const code = String(lot.lotCode || lot.lot_qr_code || '')
      if (code.includes(`-${todayCodeStr}-`)) return true
      const dStr = getLotDateString(lot)
      if (dStr === todayDateStr) return true
      return getDaysDiffFromToday(dStr) === 0
    })

    const sentOrDoneLots = todayGilinganLots.filter(
      (l) =>
        l.status === 'IN_TRANSIT_TO_ASSEMBLY' ||
        l.status === 'IN_ASSEMBLY_STATION' ||
        l.status === 'CONSUMED' ||
        l.status === 'CLOSED'
    )
    const terkirimCount = sentOrDoneLots.length
    const totalQrCount = todayGilinganLots.length
    const belumKirimCount = Math.max(0, totalQrCount - terkirimCount)

    const pct = totalQrCount > 0 ? Math.min(100, Math.round((terkirimCount / totalQrCount) * 100)) : 0
    const isCompleted = totalQrCount > 0 && terkirimCount >= totalQrCount

    return (
      <Card className="border border-[#EDE8DF] bg-white shadow-2xs min-h-[var(--size-hero-card,96px)] flex flex-col justify-center">
        <CardContent className="p-3.5 space-y-2">
          {/* Baris Ringkasan Target & Progres Adonan Eksplisit */}
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-xs font-bold text-[#2C3E50] font-heading">
                  Progres adonan
                </span>
                <span className="text-sm font-bold tabular-nums text-[#2C3E50]">
                  {terkirimCount} <span className="text-xs font-normal text-[#6B7B8D]">dari {totalQrCount}</span>
                </span>
              </div>
              <span className="text-[11px] text-[#6B7B8D] block mt-0.5 tabular-nums">
                {terkirimCount} terkirim ke cetak · {belumKirimCount} belum dikirim {targetGilingan ? `· Target: ${targetGilingan}` : ''}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Badge
                variant={isCompleted ? 'success' : pct > 0 ? 'info' : 'neutral'}
                size="sm"
                tabular
              >
                {pct}%
              </Badge>

              {canEditPlan && (
                <button
                  type="button"
                  onClick={() => setStation('PLAN')}
                  className="text-[11px] text-[#6B7B8D] hover:text-[#4685ac] underline underline-offset-2 cursor-pointer focus-visible:outline-none rounded transition-colors"
                >
                  Ubah
                </button>
              )}
            </div>
          </div>

          {/* Progress Bar Tunggal Horizontal */}
          <div className="w-full bg-[#EDE8DF] h-2.5 rounded-full overflow-hidden border border-[#EDE8DF]/60">
            <div
              className={`h-full transition-all duration-500 rounded-full ${isCompleted ? 'bg-[#2F7D5B]' : 'bg-[#4685ac]'
                }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </CardContent>
      </Card>
    )
  }

  // 2. Tampilan Stasiun Produksi 2 (Meja Cetak Finished Goods)
  if (type === 'PROD_2') {
    const totalMika = dailyPlan.totalMika || dailyPlan.targetMikaPax || 0
    const totalVakum = dailyPlan.totalVakum || dailyPlan.targetVakumPax || 0
    const totalVakum150 = dailyPlan.totalVakum150 || dailyPlan.targetVakum150Pax || 0

    // Filter produk jadi yang sudah diverifikasi packing / masuk POS hari ini (kecualikan stiker belum discan & VOID)
    const todayFgLots = finishedGoodsLots.filter((fg) => {
      const st = String(fg.status || fg.current_status || '').toUpperCase()
      if (!['PACKED_VERIFIED', 'IN_FREEZER_STORAGE', 'IN_SALES_STOCK', 'DISTRIBUTED', 'SOLD'].includes(st)) {
        return false
      }
      const code = String(fg.lotCode || fg.lot_qr_code || '')
      if (code.includes(`-${todayCodeStr}-`)) return true
      const dStr = getLotDateString(fg)
      if (dStr === todayDateStr) return true
      return getDaysDiffFromToday(dStr) === 0
    })

    const isVakum150Lot = (fg) => {
      const pt = String(fg.productType || fg.type || fg.lot_type || '').toUpperCase()
      const code = String(fg.lotCode || fg.lot_qr_code || '').toUpperCase()
      return pt === 'FG_VAKUM_150' || code.includes('VAKUM150') || code.includes('VAKUM_150')
    }

    const dibuatMika = todayFgLots.filter(
      (fg) => fg.productType === 'FG_MIKA' || fg.type === 'FG_MIKA' || String(fg.lotCode || '').includes('MIKA')
    ).length

    const dibuatVakum150 = todayFgLots.filter(isVakum150Lot).length

    const dibuatVakum = todayFgLots.filter(
      (fg) => !isVakum150Lot(fg) && (fg.productType === 'FG_VAKUM' || fg.type === 'FG_VAKUM' || String(fg.lotCode || '').includes('VAKUM'))
    ).length

    const targetCards = [
      { key: 'MIKA', label: 'Mika (50)', made: dibuatMika, target: totalMika },
      { key: 'VAKUM', label: 'Vakum (25)', made: dibuatVakum, target: totalVakum },
      { key: 'VAKUM_150', label: 'Vakum (150)', made: dibuatVakum150, target: totalVakum150 }
    ]

    return (
      <Card className="border border-[#EDE8DF] bg-white shadow-2xs min-h-[var(--size-hero-card,96px)] flex flex-col justify-center">
        <CardContent className="p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#2C3E50] font-heading">
              Target kemas hari ini
            </span>
            {canEditPlan && (
              <button
                type="button"
                onClick={() => setStation('PLAN')}
                className="text-[11px] text-[#6B7B8D] hover:text-[#4685ac] underline underline-offset-2 cursor-pointer focus-visible:outline-none rounded transition-colors"
              >
                Ubah
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {targetCards.map((item) => {
              const pct = item.target > 0 ? Math.min(100, Math.round((item.made / item.target) * 100)) : 0
              return (
                <div key={item.key} className="bg-[#F5F1EB] border border-[#EDE8DF] rounded-xl p-2.5 space-y-1.5">
                  <div className="flex justify-between items-baseline">
                    <span className="font-bold text-[#2C3E50] text-xs">{item.label}</span>
                    <span className="tabular-nums text-xs font-bold text-[#2C3E50]">
                      {item.made} <span className="text-[11px] font-normal text-[#6B7B8D]">/ {item.target}</span>
                    </span>
                  </div>
                  <div className="w-full bg-[#EDE8DF] rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-[#4685ac] h-2 rounded-full transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>
    )
  }

  return null
}
