import { useState } from 'react'
import { useProduction1Store } from '../store/production1Store'
import { filterAndSortLots, groupLotsByDay, getTodayWibStr } from '../utils/dateFilter'
import { PrinterIcon, ScanIcon, MinusIcon, PlusIcon } from './Icons'
import BatchPrintSelectionBar from './BatchPrintSelectionBar'
import { useLotMultiSelect } from '../hooks/useLotMultiSelect'
import { useLongPress } from '../hooks/useLongPress'
import { Card, CardContent } from './ui/Card'
import { Badge } from './ui/Badge'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'
import { groupStationLots, getLotSemanticBadge } from '../utils/scanMode'
import { canOpenQr, canManualDispatch, canExportExcel } from '../utils/permissions'
import { exportStationLotsExcel } from '../utils/excelExport'
import ScanActionBar from './ScanActionBar'
import StationRawMaterialList from './StationRawMaterialList'

function SauceLotCard({
  lot,
  variantLabel,
  countDesc,
  isReady,
  scanMode = '1X',
  isSelected,
  isSelecting,
  isEligible = true,
  onToggle,
  onStartSelecting,
  canOpenQr: hasQrPermission = false,
  onPrint
}) {
  const longPressHandlers = useLongPress(
    () => {
      if (!isEligible) return
      if (!isSelecting) {
        onStartSelecting()
      }
      onToggle()
    },
    () => {
      if (isSelecting) {
        if (isEligible) onToggle()
      } else if (hasQrPermission) {
        onPrint()
      }
    }
  )

  return (
    <div
      {...(isEligible ? longPressHandlers : {})}
      className={`bg-[#F5F1EB] border rounded-xl p-3 flex items-center justify-between text-xs transition-all duration-150 select-none ${
        isSelected
          ? 'border-[#4685ac] bg-[#EEF5F9] ring-1 ring-[#4685ac]'
          : 'border-[#EDE8DF]'
      } ${isEligible ? 'cursor-pointer active:scale-[0.99]' : 'opacity-85'}`}
    >
      <div className="flex items-center gap-2">
        {isSelecting && isEligible && (
          <input
            type="checkbox"
            checked={isSelected}
            onChange={onToggle}
            onClick={(e) => e.stopPropagation()}
            className="w-4 h-4 rounded border-[#EDE8DF] text-[#4685ac] focus:ring-0 accent-[#4685ac] cursor-pointer"
          />
        )}
        <div>
          <span className="tabular-nums font-bold text-[#2C3E50] block text-xs">
            {lot.lotCode}
          </span>
          <span className="text-[11px] text-[#6B7B8D] tabular-nums block mt-0.5">
            {variantLabel} · 1 bal ({countDesc})
          </span>
        </div>
      </div>

      <div
        className="flex items-center gap-2"
        onClick={(e) => isSelecting && e.stopPropagation()}
      >
        {(() => {
          const badge = getLotSemanticBadge(lot.status, scanMode)
          return (
            <Badge variant={badge.variant} size="sm">
              {badge.label}
            </Badge>
          )
        })()}

        {hasQrPermission && (
          <button
            type="button"
            onClick={onPrint}
            className="w-10 h-10 rounded-xl border border-[#EDE8DF] bg-white hover:bg-[#EDE8DF] flex items-center justify-center text-[#2C3E50] hover:text-[#2C3E50] transition-all active:scale-95 cursor-pointer shadow-2xs"
            title="Cetak Ulang Barcode"
            aria-label="Cetak ulang barcode"
          >
            <PrinterIcon className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  )
}

export default function SauceStation() {
  const [activeSauceTab, setActiveSauceTab] = useState('BAL') // 'BAL' | 'BAHAN'
  const [isSending, setIsSending] = useState(false)

  // State Modal 3-Metrik Pemakaian Bahan Baku
  const [rawModalLot, setRawModalLot] = useState(null)
  const [rawQtySent, setRawQtySent] = useState('0')
  const [rawQtyUsed, setRawQtyUsed] = useState('1')
  const [rawRemainingAction, setRawRemainingAction] = useState('STORE_IN_ROOM')
  const [rawNotes, setRawNotes] = useState('')
  const [isSavingRaw, setIsSavingRaw] = useState(false)

  const userRole = useProduction1Store((s) => s.userRole)
  const currentUser = useProduction1Store((s) => s.currentUser)
  const operatorName = useProduction1Store((s) => s.operatorName)
  const operatorId = useProduction1Store((s) => s.operatorId)
  const isPIC = canManualDispatch(userRole, currentUser)
  const canExport = canExportExcel(userRole, currentUser)
  const hasQrPermission = canOpenQr(userRole, currentUser)
  const sauceLots = useProduction1Store((s) => s.sauceLots)
  const scanOutSauceLot = useProduction1Store((s) => s.scanOutSauceLot)
  const setPrintModal = useProduction1Store((s) => s.setPrintModal)
  const lastBatchPrintModal = useProduction1Store((s) => s.lastBatchPrintModal)
  const reopenLastBatchPrintModal = useProduction1Store((s) => s.reopenLastBatchPrintModal)
  const openBatchPrintModal = useProduction1Store((s) => s.openBatchPrintModal)
  const openCameraScanner = useProduction1Store((s) => s.openCameraScanner)
  const startScanSession = useProduction1Store((s) => s.startScanSession)
  const recordMaterialUsage = useProduction1Store((s) => s.recordMaterialUsage)

  const scanModeSettings = useProduction1Store((s) => s.scanModeSettings)

  const filteredSauceLots = filterAndSortLots(sauceLots, 'TODAY', 'OPERATOR')

  const rawMaterialLots = filteredSauceLots.filter(
    (l) => l.isRawMaterial || (l.lotCode && l.lotCode.startsWith('OUT-'))
  )
  const outputSauceLots = filteredSauceLots.filter(
    (l) => !l.isRawMaterial && (!l.lotCode || !l.lotCode.startsWith('OUT-'))
  )

  const incomingRawLots = rawMaterialLots.filter(
    (l) => l.status === 'IN_TRANSIT_TO_SAUCE' || l.status === 'IN_TRANSIT_TO_SAUCE_STATION'
  )
  const availableRawMaterials = rawMaterialLots.filter(
    (l) =>
      (l.status === 'READY_IN_SAUCE_STATION' || l.status === 'IN_SAUCE_STATION') &&
      l.status !== 'CONSUMED' &&
      l.status !== 'VOID' &&
      Number(l.quantity) > 0
  )

  const { mode: scanMode, pendingConfirmation, onHandStock } = groupStationLots(
    outputSauceLots,
    'SAUCE_STATION',
    scanModeSettings
  )
  const incomingTransitLots = outputSauceLots.filter(
    (s) => s.status === 'IN_TRANSIT_TO_SAUCE' || s.status === 'IN_TRANSIT_TO_SAUCE_STATION'
  )
  const readySauces = onHandStock

  // Hanya lot yang siap di stasiun saos yang memenuhi syarat untuk di-scan out
  const eligibleSauceLots = outputSauceLots.filter(
    (s) =>
      s.status === 'READY_IN_SAUCE_STATION' ||
      (scanMode === '1X' && s.status === 'PRINTED_PENDING_STOCK_IN')
  )
  const eligibleCodesSet = new Set(eligibleSauceLots.map((s) => s.lotCode))
  const sauceSelect = useLotMultiSelect(eligibleSauceLots)

  const handleOpenRawModal = (item) => {
    setRawModalLot(item)
    const currentQ = Number(item.quantity) || 0
    setRawQtySent(currentQ.toString())
    setRawQtyUsed(Math.min(currentQ, 1).toString())
    setRawRemainingAction('STORE_IN_ROOM')
    setRawNotes('')
  }

  const handleSubmitRawUsage = async () => {
    if (!rawModalLot || isSavingRaw) return
    const sent = Number(rawQtySent) || 0
    const used = Number(rawQtyUsed) || 0
    if (used <= 0 || used > sent) {
      alert('Jumlah digunakan tidak valid (harus > 0 dan tidak boleh melebihi jumlah tersedia).')
      return
    }

    setIsSavingRaw(true)
    try {
      const ok = await recordMaterialUsage({
        lotCode: rawModalLot.lotCode,
        quantitySent: sent,
        quantityUsed: used,
        remainingAction: rawRemainingAction,
        notes: rawNotes.trim()
      })
      if (ok) {
        setRawModalLot(null)
      }
    } finally {
      setIsSavingRaw(false)
    }
  }

  const handleExportExcel = () => {
    exportStationLotsExcel({
      stationName: 'Divisi Saos Dimsum',
      divisionCode: 'SAOS',
      dateStr: getTodayWibStr(),
      lots: activeSauceTab === 'BAHAN' ? rawMaterialLots : outputSauceLots,
      operatorName: operatorName || operatorId || 'Operator Saos'
    })
  }

  const handleSendSelected = async () => {
    if (isSending || sauceSelect.selectedCount === 0) return
    setIsSending(true)
    try {
      for (const s of sauceSelect.selectedLots) {
        await scanOutSauceLot(s.lotCode)
      }
      sauceSelect.clearSelection()
    } finally {
      setIsSending(false)
    }
  }

  return (
    <>
    <div className="pb-24 md:pb-8 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Kolom Kiri (Desktop): Status Saos Siap Kirim + Tombol Scan */}
      <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
        <Card className="border-[#EDE8DF] bg-white shadow-2xs min-h-[88px] flex flex-col justify-center">
          <CardContent className="p-4 text-center space-y-1">
            <span className="text-xs text-[#556575] font-medium block">
              Saos siap kirim ke finishing
            </span>
            <span className="text-2xl sm:text-3xl font-semibold tabular-nums text-[#2C3E50] block">
              {readySauces.length} <span className="text-sm font-normal text-[#556575]">bal</span>
            </span>
          </CardContent>
        </Card>

        <ScanActionBar
          stationId="SAUCE_STATION"
          stationName="Saos Dimsum"
          targetName="Finishing / Packing"
          scanMode={scanMode}
          readyCount={readySauces.length}
          pendingCount={pendingConfirmation.length}
          inTransitCount={incomingTransitLots.length + incomingRawLots.length}
          scanInSubtext={
            (incomingTransitLots.length + incomingRawLots.length) > 0
              ? `${incomingTransitLots.length + incomingRawLots.length} kiriman masuk`
              : undefined
          }
        />
      </div>

      {/* Kolom Kanan (Desktop): Switch Tab & Daftar Saos / Bahan Baku */}
      <div className="lg:col-span-7 space-y-3.5 min-w-0">
        {/* Switch Tab Bal Saos & Bahan Baku */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {[
            { id: 'BAL', label: 'Bal Saos' },
            { id: 'BAHAN', label: 'Bahan Baku', badgeCount: incomingRawLots.length }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSauceTab(tab.id)}
              className={`px-4 py-2 text-xs rounded-xl border font-semibold transition-colors cursor-pointer active:scale-[0.98] flex items-center gap-1.5 ${
                activeSauceTab === tab.id
                  ? 'bg-[#4685ac] text-white border-[#4685ac] shadow-2xs'
                  : 'bg-white text-[#2C3E50] border-[#EDE8DF] hover:bg-[#EDE8DF]'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badgeCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-semibold tabular-nums ${
                    activeSauceTab === tab.id ? 'bg-white text-[#3A6B80]' : 'bg-[#8F6A16] text-white'
                  }`}
                >
                  {tab.badgeCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {activeSauceTab === 'BAL' && incomingTransitLots.length > 0 && (
          <div className="bg-[#FAF4E6] border border-[#F3E5C1] rounded-xl p-3 sm:p-3.5 space-y-2.5 shadow-2xs">
            <div className="border-b border-[#F3E5C1] pb-2">
              <span className="text-xs font-semibold text-[#8F6A16] block">
                Ada {incomingTransitLots.length} kiriman saos dalam pengiriman
              </span>
            </div>
            <div className="space-y-1.5">
              {incomingTransitLots.map((s) => (
                <div
                  key={s.lotCode}
                  className="bg-white border border-[#F3E5C1] rounded-xl p-2.5 sm:p-3 flex items-center justify-between text-xs shadow-2xs"
                >
                  <div className="min-w-0 pr-2">
                    <span className="font-mono font-semibold text-[#2C3E50] text-sm block">
                      {s.lotCode}
                    </span>
                    <span className="text-[11px] text-[#556575] block">
                      {s.typeName || 'Saos'} · {s.balQty || 1} bal
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      startScanSession('SAUCE_STATION', 'SCAN_IN')
                      openCameraScanner({
                        mode: 'UNIVERSAL',
                        title: `Scan In ${s.lotCode}`
                      })
                    }}
                    className="h-8 px-3 rounded-xl bg-[#8F6A16] hover:bg-[#7A5912] active:bg-[#664A0E] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-[0.98] shrink-0"
                    title={`Scan in lot ${s.lotCode}`}
                  >
                    <ScanIcon className="w-3.5 h-3.5 text-white stroke-[1.75]" />
                    <span>Scan in</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

      {activeSauceTab === 'BAL' ? (
        <>
          {/* 2. Daftar Lot Saos Dimsum */}
          <Card className="border-[#EDE8DF] bg-white shadow-2xs">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EDE8DF] pb-2.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-bold text-[#2C3E50] font-heading whitespace-nowrap">
                    Daftar Saos
                  </span>
                  <span className="text-xs text-[#6B7B8D] tabular-nums font-medium">
                    ({outputSauceLots.length})
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {canExport && (
                    <button
                      type="button"
                      onClick={handleExportExcel}
                      className="h-8 px-2.5 text-xs font-semibold rounded-lg text-[#556575] hover:text-[#2C3E50] hover:bg-[#F5F1EB] border border-[#EDE8DF] bg-white transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                      title="Unduh laporan Excel"
                      aria-label="Unduh laporan Excel"
                    >
                      <svg className="w-3.5 h-3.5 text-[#556575]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <span className="text-[11px] font-bold">Excel</span>
                    </button>
                  )}

                  {isPIC && lastBatchPrintModal?.lotList?.length > 1 && (
                    <button
                      type="button"
                      onClick={reopenLastBatchPrintModal}
                      className="h-8 px-2.5 text-[11px] font-semibold text-[#556575] hover:text-[#2C3E50] bg-[#EDE8DF] hover:bg-[#EFE6D9] border border-[#EDE8DF] rounded-lg cursor-pointer transition-all active:scale-95"
                      title="Buka kembali QR batch terakhir"
                    >
                      Rekap ({lastBatchPrintModal.lotList.length})
                    </button>
                  )}

                  {outputSauceLots.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        sauceSelect.isSelecting
                          ? sauceSelect.clearSelection()
                          : sauceSelect.startSelecting()
                      }
                      className={`h-8 px-3 text-xs font-bold rounded-lg border transition-all cursor-pointer active:scale-95 ${
                        sauceSelect.isSelecting
                          ? 'bg-[#4685ac] text-white border-[#4685ac]'
                          : 'bg-white text-[#2C3E50] border-[#EDE8DF] hover:bg-[#EDE8DF]'
                      }`}
                    >
                      {sauceSelect.isSelecting ? 'Selesai' : 'Pilih'}
                    </button>
                  )}
                </div>
              </div>

              {/* Section Menunggu Konfirmasi jika Mode 2x aktif */}
              {scanMode === '2X' && pendingConfirmation.length > 0 && (
                <div className="bg-[#FAF4E6] border border-[#F3E5C1] rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between border-b border-[#F3E5C1] pb-2">
                    <span className="text-xs font-bold text-[#A8862E]">
                      Menunggu Konfirmasi Stok ({pendingConfirmation.length} bal)
                    </span>
                    <Badge variant="warning" size="sm">
                      Perlu Scan Masuk
                    </Badge>
                  </div>
                  <div className="space-y-1.5">
                    {pendingConfirmation.map((s) => (
                      <div
                        key={s.lotCode}
                        className="bg-white/90 border border-[#F3E5C1] rounded-xl p-2.5 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="tabular-nums font-bold text-[#2C3E50] block">{s.lotCode}</span>
                          <span className="text-[11px] text-[#6B7B8D]">
                            {s.typeName || (s.type === 'MINI' ? 'Saos mini' : 'Saos reguler')} · 1 bal
                          </span>
                        </div>
                        <Badge variant="warning" size="sm">
                          Belum di-scan
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {outputSauceLots.length === 0 ? (
                <div className="bg-[#F5F1EB] border border-[#EDE8DF] rounded-xl p-5 text-center text-[#6B7B8D] text-xs">
                  Belum ada data saos hari ini.
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Baris 1: Pilih Semua */}
                  {sauceSelect.isSelecting && eligibleSauceLots.length > 0 && (
                    <div
                      onClick={() =>
                        sauceSelect.isAllSelected
                          ? sauceSelect.clearSelection()
                          : sauceSelect.selectAll()
                      }
                      className="bg-[#EEF5F9] border border-[#D1E4EF] rounded-xl p-3 flex items-center justify-between text-xs cursor-pointer active:scale-[0.99] transition-all select-none"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={sauceSelect.isAllSelected}
                          onChange={() =>
                            sauceSelect.isAllSelected
                              ? sauceSelect.clearSelection()
                              : sauceSelect.selectAll()
                          }
                          onClick={(e) => e.stopPropagation()}
                          className="w-4 h-4 rounded border-[#EDE8DF] text-[#4685ac] focus:ring-0 accent-[#4685ac] cursor-pointer"
                        />
                        <span className="font-bold text-[#2C3E50]">Pilih semua</span>
                      </div>
                      <Badge variant="neutral" size="sm" tabular>
                        {eligibleSauceLots.length} siap
                      </Badge>
                    </div>
                  )}

                  {groupLotsByDay(outputSauceLots).map((group) => (
                    <div key={group.dateKey} className="space-y-2">
                      <div className="flex items-center justify-between px-0.5 pt-1">
                        <span className="text-[11px] font-bold text-[#6B7B8D]">
                          {group.label}
                        </span>
                        <span className="text-[11px] tabular-nums text-[#6B7B8D]">
                          {group.items.length} bal
                        </span>
                      </div>

                      {group.items.map((s) => {
                        const isReady = s.status === 'READY_IN_SAUCE_STATION'
                        const itemIsMini = s.type === 'MINI'
                        const variantLabel = itemIsMini ? 'Mini' : 'Reguler'
                        const countDesc = itemIsMini ? '200 plastik' : '50 pouch'

                        return (
                          <SauceLotCard
                            key={s.lotCode}
                            lot={s}
                            variantLabel={variantLabel}
                            countDesc={countDesc}
                            isReady={isReady}
                            scanMode={scanMode}
                            isSelected={sauceSelect.selectedCodes.has(s.lotCode)}
                            isSelecting={sauceSelect.isSelecting}
                            isEligible={eligibleCodesSet.has(s.lotCode)}
                            onToggle={() => sauceSelect.toggleSelect(s.lotCode)}
                            onStartSelecting={() => sauceSelect.startSelecting()}
                            canOpenQr={hasQrPermission}
                            onPrint={() =>
                              setPrintModal({
                                lotCode: s.lotCode,
                                title: 'LOT SAOS DIMSUM',
                                detail:
                                  s.typeName ||
                                  (itemIsMini
                                    ? 'Saos Dimsum Mini (200 Plastik)'
                                    : 'Saos Dimsum Reguler (50 Pouch)'),
                                weight: `1 Bal (${countDesc})`,
                                createdAt: s.createdAt,
                                lotList: [
                                  {
                                    lotCode: s.lotCode,
                                    title: 'LOT SAOS DIMSUM',
                                    detail:
                                      s.typeName ||
                                      (itemIsMini
                                        ? 'Saos Dimsum Mini (200 Plastik)'
                                        : 'Saos Dimsum Reguler (50 Pouch)'),
                                    weight: `1 Bal (${countDesc})`,
                                    createdAt: s.createdAt
                                  }
                                ]
                              })
                            }
                          />
                        )
                      })}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Floating Action Bar untuk Cetak Batch QR & Aksi Pengiriman */}
          <BatchPrintSelectionBar
            selectedCount={sauceSelect.selectedCount}
            canOpenQr={hasQrPermission}
            onPrint={() => openBatchPrintModal(sauceSelect.selectedLots, 'LOT SAOS DIMSUM')}
            onScanOut={() => {
              startScanSession('SAUCE_STATION', 'SCAN_OUT')
              openCameraScanner({
                mode: 'UNIVERSAL',
                title: `Scan out ${sauceSelect.selectedCount} saos terpilih`
              })
            }}
            scanOutLabel="Scan out"
            onManualDispatch={isPIC ? handleSendSelected : undefined}
          />
        </>
      ) : (
        /* TAB 2: BAHAN BAKU DI RUANGAN SAOS */
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
            <Card className="border-[#EDE8DF] bg-white shadow-2xs min-h-[var(--size-hero-card,96px)] flex flex-col justify-center">
              <CardContent className="p-3 sm:p-4 text-center space-y-1">
                <span className="text-[11px] sm:text-xs text-[#6B7B8D] font-medium block leading-tight">
                  Bahan di Ruangan
                </span>
                <span className="text-xl sm:text-2xl md:text-3xl font-bold tabular-nums text-[#2C3E50] block">
                  {availableRawMaterials.length} <span className="text-[11px] sm:text-xs font-normal text-[#6B7B8D]">jenis</span>
                </span>
              </CardContent>
            </Card>

            <Card className="border-[#EDE8DF] bg-white shadow-2xs min-h-[var(--size-hero-card,96px)] flex flex-col justify-center">
              <CardContent className="p-3 sm:p-4 text-center space-y-1">
                <span className="text-[11px] sm:text-xs text-[#6B7B8D] font-medium block leading-tight">
                  Dalam Pengiriman
                </span>
                <span className="text-xl sm:text-2xl md:text-3xl font-bold tabular-nums text-[#2C3E50] block">
                  {incomingRawLots.length} <span className="text-[11px] sm:text-xs font-normal text-[#6B7B8D]">kiriman</span>
                </span>
              </CardContent>
            </Card>
          </div>

          {incomingRawLots.length > 0 && (
            <div className="bg-[#FAF4E6] border border-[#F3E5C1] rounded-xl p-3 sm:p-3.5 space-y-2.5 shadow-2xs">
              <div className="border-b border-[#F3E5C1] pb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-[#A8862E] block">
                  Kiriman bahan masuk ({incomingRawLots.length})
                </span>
              </div>
              <div className="space-y-1.5">
                {incomingRawLots.map((b) => (
                  <div
                    key={b.lotCode}
                    className="bg-white border border-[#F3E5C1] rounded-xl p-2.5 sm:p-3 flex items-center justify-between text-xs shadow-2xs gap-2"
                  >
                    <div className="min-w-0 pr-1">
                      <span className="font-bold text-[#2C3E50] text-xs block truncate">
                        {b.itemName || 'Bahan Baku Saos'}
                      </span>
                      <span className="font-mono text-[11px] text-[#6B7B8D] block">
                        {b.lotCode} · {b.quantity} {b.unit || 'KG'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        startScanSession('SAUCE_STATION', 'SCAN_IN')
                        openCameraScanner({
                          mode: 'UNIVERSAL',
                          title: `Scan In ${b.lotCode}`
                        })
                      }}
                      className="h-8 px-3 rounded-xl bg-[#d4a340] hover:bg-[#c29334] active:bg-[#b08328] text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95 shrink-0"
                      title={`Scan kamera untuk terima ${b.lotCode}`}
                    >
                      <ScanIcon className="w-3.5 h-3.5 text-white stroke-[2.2]" />
                      <span>Scan in</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <Card className="border-[#EDE8DF] bg-white shadow-2xs">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EDE8DF] pb-2.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-bold text-[#2C3E50] font-heading whitespace-nowrap">
                    Bahan Baku di Ruangan
                  </span>
                  <span className="text-xs text-[#6B7B8D] tabular-nums font-medium">
                    ({availableRawMaterials.length})
                  </span>
                </div>
              </div>

              <StationRawMaterialList
                items={availableRawMaterials.map((item) => ({
                  key: item.lotCode,
                  lotCode: item.lotCode,
                  itemName: item.itemName || 'Bahan Baku Saos',
                  quantity: item.quantity,
                  unit: item.unit || 'KG',
                  onUse: () => handleOpenRawModal(item)
                }))}
              />
            </CardContent>
          </Card>
        </div>
      )}
      </div>
    </div>

      {/* Modal Pemakaian Bahan Baku (3-Metrik) */}
      <Modal
        isOpen={Boolean(rawModalLot)}
        onClose={() => setRawModalLot(null)}
        title="Catat pemakaian bahan"
        subtitle={rawModalLot ? `${rawModalLot.itemName || 'Bahan'} · ${rawModalLot.lotCode}` : ''}
        size="sm"
      >
        {rawModalLot && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 text-center text-xs">
              <div className="bg-[#F5F1EB] border border-[#EDE8DF] rounded-xl p-3">
                <span className="text-[11px] text-[#6B7B8D] font-medium block">Tersedia</span>
                <span className="font-bold text-[#2C3E50] text-xl tabular-nums block my-0.5">
                  {rawQtySent}
                </span>
                <span className="text-[10px] text-[#6B7B8D] block">{rawModalLot.unit || 'KG'}</span>
              </div>

              <div className="bg-[#F5F1EB] border border-[#EDE8DF] rounded-xl p-3">
                <span className="text-[11px] text-[#6B7B8D] font-medium block">Sisa</span>
                <span className="font-bold text-[#2C3E50] text-xl tabular-nums block my-0.5">
                  {Math.max(0, Math.round(((Number(rawQtySent) || 0) - (Number(rawQtyUsed) || 0)) * 100) / 100)}
                </span>
                <span className="text-[10px] text-[#6B7B8D] block">{rawModalLot.unit || 'KG'}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-bold text-[#2C3E50]">Jumlah digunakan</label>
                <span className="text-[11px] text-[#6B7B8D] tabular-nums">
                  Maks {rawQtySent} {rawModalLot.unit || 'KG'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={(Number(rawQtyUsed) || 0) <= 0}
                  onClick={() => {
                    const stepVal = (rawModalLot.unit || '').toUpperCase() === 'KG' ? 0.5 : 1
                    setRawQtyUsed((val) => Math.max(0, Math.round(((Number(val) || 0) - stepVal) * 100) / 100).toString())
                  }}
                  className="w-12 h-12 rounded-xl border-[1.5px] border-[#B7C3CE] bg-[#F5F1EB] hover:bg-[#EDE8DF] flex items-center justify-center text-[#2C3E50] disabled:opacity-40 cursor-pointer shrink-0"
                  aria-label="Kurangi jumlah"
                >
                  <MinusIcon className="w-5 h-5" />
                </button>

                <input
                  type="number"
                  step="any"
                  min="0"
                  max={rawQtySent}
                  value={rawQtyUsed}
                  onChange={(e) => {
                    const v = e.target.value
                    const max = Number(rawQtySent) || 0
                    if (v === '' || Number(v) <= max) setRawQtyUsed(v)
                    else setRawQtyUsed(String(max))
                  }}
                  className="flex-1 h-12 text-center text-lg font-bold tabular-nums bg-white border border-[#EDE8DF] rounded-xl text-[#2C3E50] focus:outline-none focus:border-[#4685ac]"
                />

                <button
                  type="button"
                  disabled={(Number(rawQtyUsed) || 0) >= (Number(rawQtySent) || 0)}
                  onClick={() => {
                    const stepVal = (rawModalLot.unit || '').toUpperCase() === 'KG' ? 0.5 : 1
                    setRawQtyUsed((val) => Math.min(Number(rawQtySent) || 0, Math.round(((Number(val) || 0) + stepVal) * 100) / 100).toString())
                  }}
                  className="w-12 h-12 rounded-xl border-[1.5px] border-[#B7C3CE] bg-[#F5F1EB] hover:bg-[#EDE8DF] flex items-center justify-center text-[#2C3E50] disabled:opacity-40 cursor-pointer shrink-0"
                  aria-label="Tambah jumlah"
                >
                  <PlusIcon className="w-5 h-5" />
                </button>
              </div>
            </div>

            {(Number(rawQtySent) || 0) - (Number(rawQtyUsed) || 0) > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#2C3E50] block">Tindakan sisa bahan</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'STORE_IN_ROOM', label: 'Simpan di ruangan' },
                    { id: 'RETURN_TO_FRONTDESK', label: 'Retur ke Frontdesk' }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRawRemainingAction(opt.id)}
                      className={`h-10 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        rawRemainingAction === opt.id
                          ? 'bg-[#EEF5F9] border-[#4685ac] text-[#2C3E50]'
                          : 'bg-white border-[#EDE8DF] text-[#6B7B8D] hover:bg-[#F5F1EB]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-bold text-[#2C3E50] block">Catatan (opsional)</label>
              <input
                type="text"
                value={rawNotes}
                onChange={(e) => setRawNotes(e.target.value)}
                placeholder="Keterangan pemakaian..."
                className="w-full h-10 px-3 bg-white border border-[#EDE8DF] rounded-xl text-xs text-[#2C3E50] focus:outline-none focus:border-[#4685ac]"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <Button type="button" variant="secondary" fullWidth onClick={() => setRawModalLot(null)}>
                Batal
              </Button>
              <Button type="button" variant="primary" fullWidth loading={isSavingRaw} disabled={isSavingRaw} onClick={handleSubmitRawUsage}>
                Simpan pemakaian
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
