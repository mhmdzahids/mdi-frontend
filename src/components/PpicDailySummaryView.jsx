import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { gsap } from 'gsap'
import { useGSAP } from '@gsap/react'
import { useProduction1Store } from '../store/production1Store'
import { Button } from './ui/Button'
import { Input } from './ui/Input'
import { exportPpicRecapExcel } from '../utils/excelExport'
import { SummaryCardSkeleton, DivisionCardSkeleton } from './ui/Skeleton'
import { SquarePen, Lock, ChevronRight, RefreshCw, Info, FileSpreadsheet, Filter, Check } from 'lucide-react'
import { canAccess } from '../utils/rbac'
import { apiGet } from '../utils/api'
import { getTodayWibStr, getYesterdayWibStr } from '../utils/dateFilter'

const SEGMENTS = [
  { id: 'produksi', label: 'Produksi' },
  { id: 'bahan', label: 'Bahan Baku' },
  { id: 'stok', label: 'Stok' }
]

const DIVISION_CONFIG = [
  { id: 'DAGING', name: 'Daging (Giling & Mix)', defaultUnit: 'Gilingan', unitLabel: 'gilingan', station: 'MEAT', stage: 'PROD_1', perm: 'meat:view' },
  { id: 'BUMBU', name: 'Bumbu Sparta', defaultUnit: 'Karung', unitLabel: 'karung', station: 'SEASONING', stage: 'PROD_1', perm: 'seasoning:view' },
  { id: 'KULIT', name: 'Kulit Pangsit', defaultUnit: 'BAL', unitLabel: 'bal', station: 'WRAPPER', stage: 'PROD_1', perm: 'wrapper:view' },
  { id: 'SAOS', name: 'Saos Dimsum', defaultUnit: 'BAL', unitLabel: 'bal', station: 'SAUCE', stage: 'PROD_1', perm: 'sauce:view' },
  { id: 'CETAK', name: 'Meja Cetak', defaultUnit: 'PCS', unitLabel: 'pcs', prod2Tab: 'INBOUND', stage: 'PROD_2', perm: 'prod2_assembly:view' },
  { id: 'PACKING', name: 'Meja Packing', defaultUnit: 'PACK', unitLabel: 'pack', prod2Tab: 'FREEZER', stage: 'PROD_2', perm: 'prod2_packing:view' }
]

const getTodayStr = () => getTodayWibStr()
const getYesterdayStr = () => getYesterdayWibStr()

function parseIsoDateLocal(isoDateStr) {
  if (!isoDateStr || isoDateStr.length < 10) return null
  const parts = isoDateStr.slice(0, 10).split('-')
  if (parts.length !== 3) return null
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  return isNaN(dt.getTime()) ? null : dt
}

function formatCompactDateRange(startIso, endIso) {
  const startDt = parseIsoDateLocal(startIso)
  const endDt = parseIsoDateLocal(endIso)
  if (!startDt || !endDt) return `${startIso} - ${endIso}`
  const fmtFull = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
  if (startIso === endIso) return fmtFull.format(startDt)
  if (startDt.getFullYear() === endDt.getFullYear() && startDt.getMonth() === endDt.getMonth()) {
    const fmtMonthYear = new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric' })
    return `${startDt.getDate()} - ${endDt.getDate()} ${fmtMonthYear.format(endDt)}`
  }
  const fmtShort = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' })
  return `${fmtShort.format(startDt)} - ${fmtFull.format(endDt)}`
}

export default function PpicDailySummaryView() {
  const [filterPreset, setFilterPreset] = useState('today') // 'today' | 'yesterday' | 'single' | 'range'
  const [selectedDate, setSelectedDate] = useState(getTodayStr())
  const [rangeStartDate, setRangeStartDate] = useState(getTodayStr())
  const [rangeEndDate, setRangeEndDate] = useState(getTodayStr())
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false)
  const filterMenuRef = useRef(null)

  const [selectedDivForEdit, setSelectedDivForEdit] = useState(null)
  const [rejectCountInput, setRejectCountInput] = useState('')
  const [rejectNotesInput, setRejectNotesInput] = useState('')
  const [opNotesInput, setOpNotesInput] = useState('')
  const [savingNote, setSavingNote] = useState(false)
  const [noteSuccess, setNoteSuccess] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [loadingRecap, setLoadingRecap] = useState(true)

  // State untuk Rekonsiliasi / Void Sisa QR yang tidak diproduksi
  const [selectedDivForVoid, setSelectedDivForVoid] = useState(null)
  const [selectedVoidLots, setSelectedVoidLots] = useState(() => new Set())
  const [voidReason, setVoidReason] = useState('Sisa rencana harian tidak terealisasi')
  const [isVoiding, setIsVoiding] = useState(false)
  const [voidSuccess, setVoidSuccess] = useState(false)

  const dailyRecapData = useProduction1Store((s) => s.dailyRecapData)
  const fetchDailyRecap = useProduction1Store((s) => s.fetchDailyRecap)
  const saveDailyNote = useProduction1Store((s) => s.saveDailyNote)
  const voidLots = useProduction1Store((s) => s.voidLots)
  const operatorName = useProduction1Store((s) => s.operatorName)
  const operatorId = useProduction1Store((s) => s.operatorId)
  const currentUser = useProduction1Store((s) => s.currentUser)
  const isDevMode = useProduction1Store((s) => s.isDevMode)
  const navigateToRoute = useProduction1Store((s) => s.navigateToRoute)

  const todayStr = getTodayStr()
  const isRange = filterPreset === 'range'
  const isHistorical = filterPreset === 'range' || filterPreset === 'yesterday' || (filterPreset === 'single' && selectedDate !== todayStr)

  const activeExportDateStr = isRange
    ? `${rangeStartDate} s/d ${rangeEndDate}`
    : selectedDate

  // State Switch 3 Segmen Tampilan dengan sinkronisasi URL query (?tampil=produksi|bahan|stok)
  const getInitialSegment = () => {
    if (typeof window === 'undefined') return 'produksi'
    const p = new URLSearchParams(window.location.search).get('tampil')
    if (p === 'bahan' || p === 'stok' || p === 'produksi') return p
    if (p === 'stasiun') return 'produksi'
    return 'produksi'
  }

  const [activeSegment, setActiveSegment] = useState(getInitialSegment)
  const switchRowRef = useRef(null)

  // State Real-Time Inventory Finished Goods (Stok Gudang Sales & Freezer)
  const [inventoryList, setInventoryList] = useState([])
  const [loadingInventory, setLoadingInventory] = useState(false)
  const [lastInventoryUpdated, setLastInventoryUpdated] = useState(null)
  const lastInventoryFetchedAtRef = useRef(0)

  const fetchInventory = useCallback(async (force = false) => {
    if (!force && lastInventoryFetchedAtRef.current > 0 && Date.now() - lastInventoryFetchedAtRef.current < 30000) {
      return
    }
    try {
      setLoadingInventory(true)
      const res = await apiGet('/pos/inventory-summary', { silent: true })
      if (res && res.success && Array.isArray(res.data)) {
        setInventoryList(res.data)
        lastInventoryFetchedAtRef.current = Date.now()
        const now = new Date()
        const hh = String(now.getHours()).padStart(2, '0')
        const mm = String(now.getMinutes()).padStart(2, '0')
        setLastInventoryUpdated(`${hh}.${mm}`)
      }
    } catch (err) {
      console.warn('Failed to load inventory in PPIC Recap:', err?.message)
    } finally {
      setLoadingInventory(false)
    }
  }, [])

  const loadRecap = useCallback(async () => {
    setLoadingRecap(true)
    try {
      if (filterPreset === 'range') {
        await fetchDailyRecap(rangeStartDate, rangeEndDate, { force: true })
      } else {
        await fetchDailyRecap(selectedDate, null, { force: true })
      }
      if (activeSegment === 'stok') {
        fetchInventory(true)
      }
    } finally {
      setLoadingRecap(false)
    }
  }, [fetchDailyRecap, filterPreset, rangeStartDate, rangeEndDate, selectedDate, activeSegment, fetchInventory])

  useEffect(() => {
    fetchDailyRecap(todayStr)
  }, [fetchDailyRecap, todayStr])

  useEffect(() => {
    if (activeSegment === 'stok') {
      fetchInventory(false)
    }
  }, [activeSegment, fetchInventory])

  useEffect(() => {
    if (!isFilterMenuOpen) return undefined
    const handleOutside = (e) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target)) {
        setIsFilterMenuOpen(false)
      }
    }
    const handleKey = (e) => {
      if (e.key === 'Escape') setIsFilterMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('touchstart', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('touchstart', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [isFilterMenuOpen])

  const applyPreset = (preset) => {
    setFilterPreset(preset)
    if (preset === 'today') {
      const t = getTodayStr()
      setSelectedDate(t)
      fetchDailyRecap(t, null, { force: true })
    } else if (preset === 'yesterday') {
      const y = getYesterdayStr()
      setSelectedDate(y)
      fetchDailyRecap(y, null, { force: true })
    } else if (preset === 'single') {
      fetchDailyRecap(selectedDate, null, { force: true })
    } else if (preset === 'range') {
      fetchDailyRecap(rangeStartDate, rangeEndDate, { force: true })
    }
  }

  // Buka Sheet / Modal Void Sisa QR (diizinkan baik untuk hari ini maupun rekonsiliasi sisa hari lalu)
  const openVoidModal = (divConfig, divData) => {
    setSelectedDivForVoid({ config: divConfig, data: divData })
    const pending = divData.pending_lots || []
    setSelectedVoidLots(new Set(pending.map((p) => p.lot_qr_code)))
    setVoidReason('Sisa rencana harian tidak terealisasi')
  }

  const toggleSelectAllVoid = () => {
    if (!selectedDivForVoid) return
    const pending = selectedDivForVoid.data?.pending_lots || []
    if (selectedVoidLots.size === pending.length) {
      setSelectedVoidLots(new Set())
    } else {
      setSelectedVoidLots(new Set(pending.map((p) => p.lot_qr_code)))
    }
  }

  const toggleVoidLot = (code) => {
    setSelectedVoidLots((prev) => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })
  }

  const handleConfirmVoid = async () => {
    if (!selectedDivForVoid || selectedVoidLots.size === 0) return
    setIsVoiding(true)
    try {
      const codes = Array.from(selectedVoidLots)
      const ok = await voidLots(codes, voidReason)
      if (ok) {
        setVoidSuccess(true)
        try {
          if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate(40)
          }
        } catch {
          // ignore
        }
        await new Promise((resolve) => setTimeout(resolve, 600))
        setSelectedDivForVoid(null)
        setVoidSuccess(false)
        setFeedback({
          type: 'success',
          message: `${codes.length} QR berhasil dibatalkan (VOID). Scanner stasiun otomatis menolak stiker ini jika discan.`
        })
        loadRecap()
      } else {
        setFeedback({
          type: 'error',
          message: 'Gagal membatalkan QR terpilih. Silakan coba lagi.'
        })
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Terjadi kesalahan saat membatalkan QR.'
      })
    } finally {
      setIsVoiding(false)
    }
  }

  const openEditModal = (divConfig) => {
    if (isHistorical) return
    const currentRecap = dailyRecapData?.divisions?.[divConfig.id] || {}
    setSelectedDivForEdit(divConfig)
    setRejectCountInput(currentRecap.reject_count !== undefined ? String(currentRecap.reject_count) : '0')
    setRejectNotesInput(currentRecap.reject_notes || '')
    setOpNotesInput(currentRecap.operational_notes || '')
    setFeedback(null)
  }

  const handleSaveNote = async (e) => {
    e.preventDefault()
    if (!selectedDivForEdit || isHistorical) return

    setSavingNote(true)
    setFeedback(null)
    try {
      await saveDailyNote({
        division: selectedDivForEdit.id,
        reject_count: parseInt(rejectCountInput, 10) || 0,
        reject_notes: rejectNotesInput.trim() || null,
        operational_notes: opNotesInput.trim() || null,
        created_by: operatorName || operatorId || 'PPIC-AYU'
      })
      setNoteSuccess(true)
      try {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(40)
        }
      } catch {
        // ignore
      }
      await new Promise((resolve) => setTimeout(resolve, 600))
      setSelectedDivForEdit(null)
      setNoteSuccess(false)
      setFeedback({ type: 'success', message: `Catatan divisi ${selectedDivForEdit.name} berhasil disimpan.` })
      loadRecap()
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Gagal menyimpan catatan.' })
    } finally {
      setSavingNote(false)
    }
  }

  const handleExportExcel = () => {
    exportPpicRecapExcel({
      dateStr: activeExportDateStr,
      recapData: dailyRecapData,
      operatorName: operatorName || 'Ayu (PPIC)'
    })
  }

  const divisions = useMemo(() => dailyRecapData?.divisions || {}, [dailyRecapData?.divisions])
  const rawMaterialUsage = useMemo(() => dailyRecapData?.raw_material_usage || {
    total_records: 0,
    records: [],
    by_division: { DAGING: [], BUMBU: [], KULIT: [], SAOS: [], CETAK: [], PACKING: [] },
    summary_by_item: []
  }, [dailyRecapData?.raw_material_usage])

  const [rawMaterialTab, setRawMaterialTab] = useState('ALL')
  const filteredMaterialRecords = useMemo(() => {
    const list = rawMaterialUsage.records || []
    if (rawMaterialTab === 'ALL') return list
    return list.filter((r) => r.division === rawMaterialTab)
  }, [rawMaterialUsage.records, rawMaterialTab])

  const divisionFilterTabs = useMemo(() => {
    const byDiv = rawMaterialUsage.by_division || {}
    const tabs = [{ id: 'ALL', label: 'Semua' }]
    if ((byDiv.DAGING?.length || 0) > 0) tabs.push({ id: 'DAGING', label: 'Giling & Mix' })
    if ((byDiv.BUMBU?.length || 0) > 0) tabs.push({ id: 'BUMBU', label: 'Bumbu' })
    if ((byDiv.KULIT?.length || 0) > 0) tabs.push({ id: 'KULIT', label: 'Kulit' })
    if ((byDiv.SAOS?.length || 0) > 0) tabs.push({ id: 'SAOS', label: 'Saos' })
    if ((byDiv.CETAK?.length || 0) > 0) tabs.push({ id: 'CETAK', label: 'Meja Cetak' })
    if ((byDiv.PACKING?.length || 0) > 0) tabs.push({ id: 'PACKING', label: 'Meja Packing' })

    return tabs
  }, [rawMaterialUsage])

  useEffect(() => {
    if (rawMaterialTab !== 'ALL' && !divisionFilterTabs.some((t) => t.id === rawMaterialTab)) {
      setRawMaterialTab('ALL')
    }
  }, [divisionFilterTabs, rawMaterialTab])

  useEffect(() => {
    const handlePopState = () => {
      const p = new URLSearchParams(window.location.search).get('tampil')
      if (p === 'bahan' || p === 'stok' || p === 'produksi') {
        setActiveSegment(p)
      } else if (p === 'stasiun') {
        setActiveSegment('produksi')
      } else {
        setActiveSegment('produksi')
      }
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const handleSelectSegment = useCallback((segId) => {
    if (segId === activeSegment) return
    setActiveSegment(segId)
    const url = new URL(window.location.href)
    if (segId === 'produksi') {
      url.searchParams.delete('tampil')
    } else {
      url.searchParams.set('tampil', segId)
    }
    window.history.pushState({}, '', url.toString())

    if (switchRowRef.current) {
      const rect = switchRowRef.current.getBoundingClientRect()
      if (rect.top < 0) {
        switchRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }
  }, [activeSegment])

  const handleSegmentKeyDown = (e, index) => {
    let nextIndex
    if (e.key === 'ArrowRight') {
      nextIndex = (index + 1) % SEGMENTS.length
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (index - 1 + SEGMENTS.length) % SEGMENTS.length
    } else if (e.key === 'Home') {
      nextIndex = 0
    } else if (e.key === 'End') {
      nextIndex = SEGMENTS.length - 1
    } else {
      return
    }
    e.preventDefault()
    handleSelectSegment(SEGMENTS[nextIndex].id)
    const tabElements = switchRowRef.current?.querySelectorAll('[role="tab"]')
    if (tabElements && tabElements[nextIndex]) {
      tabElements[nextIndex].focus()
    }
  }
  const primaryOfficer = useMemo(() => {
    const officers = DIVISION_CONFIG.map((d) => divisions[d.id]?.updated_by).filter(Boolean)
    if (officers.length === 0) return operatorName || operatorId || 'PPIC-AYU'
    const counts = {}
    officers.forEach((o) => {
      counts[o] = (counts[o] || 0) + 1
    })
    let top = officers[0]
    let max = 0
    for (const [name, count] of Object.entries(counts)) {
      if (count > max) {
        max = count
        top = name
      }
    }
    return top || operatorName || operatorId || 'PPIC-AYU'
  }, [divisions, operatorName, operatorId])
  const totalReject = Object.values(divisions).reduce(
    (acc, div) => acc + (typeof div.reject_count === 'number' ? div.reject_count : 0),
    0
  )
  const totalLots = Object.values(divisions).reduce(
    (acc, div) => acc + (typeof div.total_lots === 'number' ? div.total_lots : 0),
    0
  )

  const containerRef = useRef(null)
  const hasAnimatedRef = useRef(false)

  // Animasi masuk ringan hanya SEKALI saat mount pertama (tanpa scroll-triggered reveal per card)
  useGSAP(
    () => {
      if (typeof window === 'undefined') return
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      if (hasAnimatedRef.current) return
      hasAnimatedRef.current = true

      gsap.from(containerRef.current, {
        opacity: 0,
        y: 8,
        duration: 0.35,
        ease: 'power2.out',
        clearProps: 'all'
      })
    },
    { scope: containerRef, dependencies: [] }
  )

  return (
    <div ref={containerRef} className="w-full space-y-5 font-sans pb-28">
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between ${feedback.type === 'success'
            ? 'bg-[#EBF7EE] text-[#1E7E34] border border-[#C3E6CB]'
            : 'bg-[#FDF0ED] text-[#D32F2F] border border-[#F5C6CB]'
            }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline ml-3 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}


      {/* Skeletons saat data pertama kali dimuat */}
      {loadingRecap && !dailyRecapData ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <SummaryCardSkeleton />
            <SummaryCardSkeleton />
            <SummaryCardSkeleton />
            <SummaryCardSkeleton />
          </div>
          <div className="space-y-3">
            <DivisionCardSkeleton />
            <DivisionCardSkeleton />
            <DivisionCardSkeleton />
          </div>
        </div>
      ) : (
        <>
          {/* Ringkasan Ringkas: 2x2 di Mobile, 4 Kolom Seimbang di Desktop */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EDE8DF] shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#556575]">Barcode lot terbit</span>
                <span className="hidden sm:inline text-xs font-medium text-[#3A6B80] tabular-nums">
                  {dailyRecapData?.target_gilingan ? `Target ${dailyRecapData.target_gilingan} gil` : 'Semua divisi'}
                </span>
              </div>
              <div className="mt-2 text-xl sm:text-2xl font-semibold tabular-nums text-[#3A6B80] leading-none">
                {totalLots}
              </div>
              <div className="text-xs text-[#556575] mt-0.5">Total lot terbit</div>
            </div>

            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EDE8DF] shadow-2xs flex flex-col justify-between">
              <div className="text-xs font-medium text-[#556575]">
                Target gilingan
              </div>
              <div className="text-xl sm:text-2xl font-semibold tabular-nums text-[#2C3E50] mt-2">
                {dailyRecapData?.target_gilingan || 0}
              </div>
              <div className="text-xs text-[#556575] mt-0.5">Target shift</div>
            </div>

            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EDE8DF] shadow-2xs flex flex-col justify-between">
              <div className="text-xs font-medium text-[#556575]">
                Total reject
              </div>
              <div className={`text-xl sm:text-2xl font-semibold tabular-nums mt-2 ${totalReject > 0 ? 'text-[#D32F2F]' : 'text-[#2C3E50]'}`}>
                {totalReject}
              </div>
              <div className="text-xs text-[#556575] mt-0.5">Semua stasiun</div>
            </div>

            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EDE8DF] shadow-2xs flex flex-col justify-between">
              <div className="text-xs font-medium text-[#556575]">
                Barang masuk
              </div>
              <div className="text-xl sm:text-2xl font-semibold tabular-nums text-[#3A6B80] mt-2">
                {dailyRecapData?.supplier_inbound?.length || 0}
              </div>
              <div className="text-xs text-[#556575] mt-0.5">Inbound supplier</div>
            </div>
          </div>

          {/* Strip Ringkas Kontrol Anomali & Yield PPIC (Tampil hanya jika ada metrik relevan) */}
          {(() => {
            const anom = dailyRecapData?.anomalies || {}
            const yld = dailyRecapData?.yield_summary || {}
            const hasAnomalies =
              (anom.stale_unused_qr_count || 0) > 0 ||
              (anom.rejected_scans_count || 0) > 0 ||
              (anom.reprint_count || 0) > 0 ||
              (anom.pending_returns_count || 0) > 0
            const hasYield = (yld.daging_outbound_kg || 0) > 0 || (yld.fg_packed_pcs || 0) > 0 || (yld.adonan_completed || 0) > 0
            if (!hasAnomalies && !hasYield) return null
            return (
              <div className="rounded-2xl bg-white border border-[#EDE8DF] px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {hasYield && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF8F4] border border-[#EDE8DF] text-[#2C3E50] tabular-nums">
                      <span className="text-[#556575]">Yield:</span>
                      <strong>{yld.daging_outbound_kg || 0} kg</strong> daging
                      <span>·</span>
                      <strong>{yld.fg_packed_pcs || 0} pcs</strong> kemas
                      {(yld.expected_fg_pcs_from_adonan || 0) > 0 && (
                        <span className={yld.yield_variance_pcs < 0 ? 'text-[#D32F2F] font-semibold' : 'text-[#216347] font-semibold'}>
                          ({yld.yield_variance_pcs >= 0 ? `+${yld.yield_variance_pcs}` : yld.yield_variance_pcs} pcs)
                        </span>
                      )}
                    </span>
                  )}
                  {(anom.rejected_scans_count || 0) > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold tabular-nums">
                      {anom.rejected_scans_count} scan ditolak
                    </span>
                  )}
                  {(anom.reprint_count || 0) > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF4E6] border border-[#F3E5C1] text-[#8F6A16] font-semibold tabular-nums">
                      {anom.reprint_count} cetak ulang QR
                    </span>
                  )}
                  {(anom.stale_unused_qr_count || 0) > 0 && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF4E6] border border-[#F3E5C1] text-[#8F6A16] font-semibold tabular-nums">
                      {anom.stale_unused_qr_count} QR sisa kemarin belum dipakai
                    </span>
                  )}
                  {(anom.pending_returns_count || 0) > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF5F9] border border-[#D1E4EF] text-[#3A6B80] font-semibold tabular-nums">
                      {anom.pending_returns_count} retur menunggu
                    </span>
                  )}
                </div>
                {(anom.stale_unused_qr_count || 0) > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      const codes = (anom.stale_lots || []).map((s) => s.lot_qr_code)
                      if (codes.length === 0) return
                      const ok = await voidLots(codes, 'Sisa QR hari sebelumnya kedaluwarsa')
                      if (ok) {
                        setFeedback({ type: 'success', message: `${codes.length} sisa QR hari lalu berhasil di-VOID.` })
                        loadRecap()
                      }
                    }}
                    className="h-7 px-2.5 rounded-lg bg-[#8F6A16] hover:bg-[#7A5912] text-white text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Batalkan {anom.stale_unused_qr_count} QR sisa kemarin
                  </button>
                )}
              </div>
            )
          })()}

          {/* Baris Tanggal/Periode, Filter Waktu & Tombol Unduh Excel */}
          <div className="relative flex items-center justify-between gap-2 w-full">
            <div className="min-w-0 flex items-center">
              {(() => {
                const periodText =
                  filterPreset === 'range'
                    ? formatCompactDateRange(rangeStartDate, rangeEndDate)
                    : formatCompactDateRange(selectedDate, selectedDate)
                return (
                  <span className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-white border border-[#EDE8DF] text-[11px] sm:text-xs font-medium text-[#2C3E50] tabular-nums inline-flex items-center shadow-2xs whitespace-nowrap">
                    <span className={filterPreset === 'range' ? 'hidden sm:inline' : 'inline'}>
                      {filterPreset === 'today' ? 'Tanggal:' : 'Periode:'}&nbsp;
                    </span>
                    {periodText}
                  </span>
                )
              })()}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Tombol Filter Waktu (Ikon Corong Biru) */}
              <div className="sm:relative" ref={filterMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsFilterMenuOpen((prev) => !prev)}
                  aria-label="Filter waktu rekap"
                  aria-haspopup="menu"
                  aria-expanded={isFilterMenuOpen}
                  title="Filter waktu"
                  className="w-9 h-9 rounded-xl bg-[#3A6B80] hover:bg-[#2D5566] active:bg-[#234351] border border-[#3A6B80] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors shadow-xs relative"
                >
                  <Filter className="w-4 h-4" aria-hidden="true" />
                  {filterPreset !== 'today' && (
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </button>

                {isFilterMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Filter waktu rekap"
                    className="absolute right-0 top-full mt-1.5 z-30 w-full max-w-[296px] sm:w-[296px] bg-white border border-[#EDE8DF] rounded-2xl shadow-lg p-3"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#556575]">
                        Waktu
                      </span>
                      <span className="text-[11px] text-[#556575] tabular-nums">
                        {filterPreset === 'range'
                          ? formatCompactDateRange(rangeStartDate, rangeEndDate)
                          : formatCompactDateRange(selectedDate, selectedDate)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { key: 'today', label: 'Hari ini' },
                        { key: 'yesterday', label: 'Kemarin' },
                        { key: 'single', label: 'Pilih tanggal' },
                        { key: 'range', label: 'Rentang tanggal' }
                      ].map((opt) => {
                        const selected = filterPreset === opt.key
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            role="menuitemradio"
                            aria-checked={selected}
                            onClick={() => applyPreset(opt.key)}
                            className={`px-2.5 py-2 rounded-xl text-xs flex items-center justify-between gap-1.5 border cursor-pointer transition-colors ${
                              selected
                                ? 'bg-[#EEF5F9] text-[#2C3E50] border-[#6A9DB3]/50 font-semibold'
                                : 'bg-[#FAF8F4] text-[#2C3E50] border-transparent hover:border-[#EDE8DF] hover:bg-[#F5F1EB]'
                            }`}
                          >
                            <span className="truncate">{opt.label}</span>
                            {selected && <Check className="w-3.5 h-3.5 text-[#3A6B80] shrink-0" aria-hidden="true" />}
                          </button>
                        )
                      })}
                    </div>

                    {filterPreset === 'single' && (
                      <div className="mt-2.5 pt-2.5 border-t border-[#EDE8DF] flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#556575]">Tanggal</span>
                        <input
                          type="date"
                          value={selectedDate}
                          onChange={(e) => {
                            const val = e.target.value
                            setSelectedDate(val)
                            if (val) fetchDailyRecap(val, null, { force: true })
                          }}
                          className="px-2.5 py-1.5 rounded-xl border border-bg-cream-dark text-xs font-semibold text-text-primary bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue-dark"
                        />
                      </div>
                    )}

                    {filterPreset === 'range' && (
                      <div className="mt-2.5 pt-2.5 border-t border-[#EDE8DF] space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <label className="flex flex-col gap-1">
                            <span className="text-[11px] font-semibold text-[#556575]">Dari</span>
                            <input
                              type="date"
                              value={rangeStartDate}
                              onChange={(e) => setRangeStartDate(e.target.value)}
                              className="w-full px-2 py-1.5 rounded-xl border border-bg-cream-dark text-[11px] font-semibold text-text-primary bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue-dark"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-[11px] font-semibold text-[#556575]">Sampai</span>
                            <input
                              type="date"
                              value={rangeEndDate}
                              onChange={(e) => setRangeEndDate(e.target.value)}
                              className="w-full px-2 py-1.5 rounded-xl border border-bg-cream-dark text-[11px] font-semibold text-text-primary bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue-dark"
                            />
                          </label>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (rangeStartDate && rangeEndDate) {
                              fetchDailyRecap(rangeStartDate, rangeEndDate, { force: true })
                              setIsFilterMenuOpen(false)
                            }
                          }}
                          className="w-full h-8 bg-[#3A6B80] hover:bg-[#2D5566] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                        >
                          Terapkan
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Tombol Unduh Excel */}
              <button
                type="button"
                onClick={handleExportExcel}
                aria-label="Unduh Excel"
                title="Unduh Excel"
                className="h-9 px-3 sm:px-3.5 bg-[#2F7D5B] hover:bg-[#256348] active:bg-[#1E523B] border border-[#2F7D5B] text-white text-xs sm:text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F7D5B] shadow-xs"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>Unduh Excel</span>
              </button>
            </div>
          </div>

          {/* Pilihan Tampilan: Underline Ala Shopee di Mobile, Pill Chips di PC */}
          <div ref={switchRowRef} className="w-full">
            <div
              role="tablist"
              aria-label="Pilihan Tampilan Rekap PPIC"
              className="grid grid-cols-3 sm:flex sm:items-center sm:gap-1.5 bg-white sm:bg-transparent rounded-2xl sm:rounded-none border sm:border-0 border-[#EDE8DF] overflow-hidden sm:overflow-visible w-full"
            >
              {SEGMENTS.map((seg, idx) => {
                const isActive = activeSegment === seg.id
                return (
                  <button
                    key={seg.id}
                    role="tab"
                    id={`tab-${seg.id}`}
                    aria-selected={isActive}
                    aria-controls={`panel-${seg.id}`}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => handleSelectSegment(seg.id)}
                    onKeyDown={(e) => handleSegmentKeyDown(e, idx)}
                    className={`relative pt-2.5 pb-3.5 sm:py-0 sm:h-8 sm:px-3.5 sm:rounded-full sm:border text-xs font-semibold cursor-pointer transition-colors flex items-center justify-center whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue-dark ${
                      isActive
                        ? 'text-[#3A6B80] sm:bg-[#3A6B80] sm:text-white sm:border-[#3A6B80] sm:shadow-2xs'
                        : 'text-[#556575] hover:text-[#2C3E50] sm:bg-white sm:text-[#556575] sm:border-[#EDE8DF] sm:hover:bg-[#FAF8F4] sm:hover:text-[#2C3E50]'
                    }`}
                  >
                    {idx > 0 && (
                      <span
                        aria-hidden="true"
                        className="sm:hidden pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 w-px h-4 bg-[#EDE8DF]"
                      />
                    )}
                    <span>{seg.label}</span>
                    {isActive && (
                      <span className="sm:hidden absolute bottom-1.5 left-5 right-5 h-1 rounded-full bg-[#3A6B80]" />
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {activeSegment === 'bahan' && (
            <hr className="border-0 border-t border-[#DCD4C8] my-1" />
          )}

          {/* Area Konten Panel Sesuai Switch (Transisi Fade 150ms) */}
          <div className="transition-opacity duration-150 ease-out">
            {/* Panel 1: Produksi */}
            {activeSegment === 'produksi' && (
              <div
                role="tabpanel"
                id="panel-produksi"
                aria-labelledby="tab-produksi"
              >
                {/* Tabel Operasional Desktop (lg+) */}
                <div className="hidden lg:block bg-white border border-[#EDE8DF] rounded-2xl shadow-2xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#EDE8DF] bg-[#FAF8F4] text-[#556575] font-medium">
                          <th className="py-3 px-4">Divisi</th>
                          <th className="py-3 px-4 text-right">Target / Diterima</th>
                          <th className="py-3 px-4 text-right">Realisasi</th>
                          <th className="py-3 px-4 text-right">Sisa QR / Gudang</th>
                          <th className="py-3 px-4 text-right">Batal / Reject</th>
                          <th className="py-3 px-4">Catatan</th>
                          <th className="py-3 px-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EDE8DF]">
                        {DIVISION_CONFIG.map((divConfig) => {
                          const divData = divisions[divConfig.id] || {}
                          const hasDiffOfficer = Boolean(divData.updated_by && divData.updated_by !== primaryOfficer)
                          const canOpenStation = canAccess(divConfig.perm, currentUser, isDevMode)
                          const handleStationClick = () => {
                            if (!canOpenStation) return
                            if (divConfig.stage === 'PROD_2') {
                              navigateToRoute({ stage: 'PROD_2', prod2Tab: divConfig.prod2Tab })
                            } else {
                              navigateToRoute({ stage: 'PROD_1', station: divConfig.station })
                            }
                          }

                          const colTarget = divConfig.id === 'CETAK'
                            ? `${divData.adonan_received_count || 0} gilingan adonan`
                            : divConfig.id === 'PACKING'
                            ? `${divData.target_pack || 0} pack`
                            : `${divData.total_lots || 0} ${divConfig.unitLabel || 'lot'}`

                          const selisihGudang = Number(divData.selisih_sales || 0)

                          const colDone = divConfig.id === 'CETAK'
                            ? `${divData.kulit_received_count || 0} bal kulit`
                            : divConfig.id === 'PACKING'
                            ? (
                              <div className="flex flex-col items-end leading-snug">
                                <span>
                                  {divData.scan_pack || 0} pack dikemas · {divData.sales_pack || 0} masuk gudang
                                </span>
                                <span className="text-[11px] font-normal text-[#556575] mt-0.5">
                                  Mika {divData.scan_mika || 0} · Vakum 25: {divData.scan_vakum || 0} · Vakum 150: {divData.scan_vakum_150 || 0}
                                </span>
                              </div>
                            )
                            : `${divData.completed_count || 0} ${divConfig.unitLabel || 'lot'}`

                          const remainingVal = divConfig.id === 'PACKING'
                            ? (
                              <div className="flex flex-col items-end leading-snug">
                                <span>{divData.printed_count || 0} QR</span>
                                <span
                                  className={`text-[11px] font-normal mt-0.5 ${
                                    selisihGudang > 0
                                      ? 'text-[#B26A00]'
                                      : selisihGudang < 0
                                      ? 'text-[#D32F2F]'
                                      : 'text-[#556575]'
                                  }`}
                                >
                                  {selisihGudang > 0
                                    ? `${selisihGudang} belum masuk gudang`
                                    : selisihGudang < 0
                                    ? `Lebih ${Math.abs(selisihGudang)} di gudang`
                                    : 'Sesuai gudang'}
                                </span>
                              </div>
                            )
                            : divConfig.id === 'CETAK'
                            ? '-'
                            : `${divData.printed_count || 0} ${divConfig.unitLabel || 'lot'}`

                          const voidVal = divConfig.id === 'CETAK'
                            ? `${divData.reject_count || 0} reject`
                            : `${divData.void_count || 0} void${(divData.reject_count || 0) > 0 ? ` · ${divData.reject_count} reject` : ''}`

                          const hasRemainingQr = (divData.printed_count || 0) > 0 && ((divData.pending_lots || []).length > 0 || divConfig.id !== 'PACKING')

                          return (
                            <tr key={divConfig.id} className="hover:bg-[#FAF8F4]/70 transition-colors">
                              <td className="py-3.5 px-4 align-middle">
                                <div className="flex items-center gap-2">
                                  {canOpenStation ? (
                                    <button
                                      type="button"
                                      onClick={handleStationClick}
                                      className="font-semibold text-[#2C3E50] hover:text-[#3A6B80] inline-flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                      <span>{divConfig.name}</span>
                                      <ChevronRight className="w-3.5 h-3.5 text-[#556575]" />
                                    </button>
                                  ) : (
                                    <span className="font-semibold text-[#2C3E50]">{divConfig.name}</span>
                                  )}
                                  {hasDiffOfficer && (
                                    <span className="text-[11px] text-[#556575] bg-[#F5F1EB] px-2 py-0.5 rounded-md border border-[#EDE8DF]">
                                      {divData.updated_by}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-right tabular-nums text-[#2C3E50] font-medium align-middle">
                                {colTarget}
                              </td>
                              <td className="py-3.5 px-4 text-right tabular-nums text-[#216347] font-medium align-middle">
                                {colDone}
                              </td>
                              <td className={`py-3.5 px-4 text-right tabular-nums font-medium align-middle ${(divData.printed_count || 0) > 0 ? 'text-[#8F6A16]' : 'text-[#556575]'}`}>
                                {remainingVal}
                              </td>
                              <td className={`py-3.5 px-4 text-right tabular-nums font-medium align-middle ${((divData.void_count || 0) > 0 || (divData.reject_count || 0) > 0) ? 'text-[#D32F2F]' : 'text-[#556575]'}`}>
                                {voidVal}
                              </td>
                              <td className="py-3.5 px-4 max-w-[220px] align-middle">
                                {divData.reject_notes || divData.operational_notes ? (
                                  <p className="text-[11px] text-[#556575] line-clamp-2 m-0">
                                    {divData.reject_notes || divData.operational_notes}
                                  </p>
                                ) : (
                                  <span className="text-[11px] text-[#8C9BA8]">-</span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-right align-middle">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {hasRemainingQr && (
                                    <button
                                      type="button"
                                      onClick={() => openVoidModal(divConfig, divData)}
                                      className="h-8 px-2.5 bg-[#8F6A16] hover:bg-[#7A5912] text-white text-[11px] font-semibold rounded-lg cursor-pointer transition-colors whitespace-nowrap"
                                    >
                                      Batalkan {divData.printed_count} QR
                                    </button>
                                  )}
                                  {isHistorical ? (
                                    <span className="p-1.5 text-[#556575]/60 inline-flex" title="Arsip Riwayat">
                                      <Lock className="w-4 h-4" />
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(divConfig)}
                                      aria-label={`Catat reject & kendala ${divConfig.name}`}
                                      title="Catat reject & kendala"
                                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#3A6B80] hover:bg-[#EEF5F9] cursor-pointer transition-colors"
                                    >
                                      <SquarePen className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Kartu Responsif Mobile & Tablet (< lg) */}
                <div className="grid grid-cols-1 gap-3 items-start lg:hidden">
                {DIVISION_CONFIG.map((divConfig) => {
                  const divData = divisions[divConfig.id] || {}
                  const hasDiffOfficer = Boolean(divData.updated_by && divData.updated_by !== primaryOfficer)
                  const canOpenStation = canAccess(divConfig.perm, currentUser, isDevMode)

                  const handleStationClick = () => {
                    if (!canOpenStation) return
                    if (divConfig.stage === 'PROD_2') {
                      navigateToRoute({ stage: 'PROD_2', prod2Tab: divConfig.prod2Tab })
                    } else {
                      navigateToRoute({ stage: 'PROD_1', station: divConfig.station })
                    }
                  }

                  return (
                    <div
                      key={divConfig.id}
                      className="border border-bg-cream-dark shadow-2xs rounded-2xl bg-white overflow-hidden"
                    >
                      {/* Header Card Satu Baris */}
                      <div
                        onClick={canOpenStation ? handleStationClick : undefined}
                        className={`px-4 py-2 flex items-center justify-between border-b border-bg-cream-dark select-none ${
                          canOpenStation
                            ? 'cursor-pointer hover:bg-bg-cream/60 active:bg-bg-cream-dark/70 transition-colors'
                            : ''
                        }`}
                        title={canOpenStation ? `Buka Halaman ${divConfig.name}` : undefined}
                      >
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <h2 className="text-sm font-bold text-text-primary tracking-tight">
                            {divConfig.name}
                          </h2>
                          {canOpenStation && (
                            <ChevronRight className="w-4 h-4 text-brand-blue-dark shrink-0" />
                          )}
                          {hasDiffOfficer && (
                            <span className="text-[11px] font-medium text-text-secondary bg-bg-cream px-2 py-0.5 rounded-md border border-bg-cream-dark">
                              Petugas: {divData.updated_by}
                            </span>
                          )}
                          {divData.reject_count > 0 && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-brand-red/10 text-brand-red border border-brand-red/20">
                              {divData.reject_count} Reject
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {isHistorical ? (
                            <div
                              className="min-w-11 min-h-11 flex items-center justify-center text-text-secondary/60"
                              title="Arsip Riwayat"
                              aria-label="Arsip Riwayat"
                            >
                              <Lock className="w-5 h-5" />
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                openEditModal(divConfig)
                              }}
                              aria-label="Catat Reject & Kendala"
                              title="Catat Reject & Kendala"
                              className="min-w-11 min-h-11 flex items-center justify-center rounded-xl text-brand-blue hover:text-brand-blue-dark hover:bg-bg-cream active:scale-95 transition-colors cursor-pointer focus-visible:outline-none"
                            >
                              <SquarePen className="w-5 h-5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Metrik Satu Baris */}
                      {divConfig.id === 'CETAK' ? (
                        <div className="grid grid-cols-2 gap-3 px-4 py-3">
                          <div>
                            <div className="text-xs text-text-secondary leading-tight truncate">
                              Adonan diterima
                            </div>
                            <div className="text-lg font-semibold text-text-primary tabular-nums mt-0.5">
                              {divData.adonan_received_count || 0} <span className="text-xs font-normal text-text-secondary">gilingan</span>
                            </div>
                          </div>

                          <div>
                            <div className="text-xs text-text-secondary leading-tight truncate">
                              Kulit diterima
                            </div>
                            <div className="text-lg font-semibold text-text-primary tabular-nums mt-0.5">
                              {divData.kulit_received_count || 0} <span className="text-xs font-normal text-text-secondary">bal</span>
                            </div>
                          </div>
                        </div>
                      ) : divConfig.id === 'PACKING' ? (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-4 py-3">
                          <div>
                            <div className="text-xs text-text-secondary leading-tight truncate">
                              Target rencana
                            </div>
                            <div className="text-lg font-semibold text-text-primary tabular-nums mt-0.5">
                              {divData.target_pack || 0} <span className="text-xs font-normal text-text-secondary">pack</span>
                            </div>
                          </div>

                          <div>
                            <div className="text-xs text-text-secondary leading-tight truncate">
                              Selesai dikemas
                            </div>
                            <div className="text-lg font-semibold text-brand-blue-dark tabular-nums mt-0.5">
                              {divData.scan_pack || 0} <span className="text-xs font-normal text-text-secondary">pack</span>
                            </div>
                            <div className="text-[11px] text-text-secondary leading-tight mt-0.5">
                              Mika {divData.scan_mika || 0} · Vakum 25: {divData.scan_vakum || 0} · Vakum 150: {divData.scan_vakum_150 || 0}
                            </div>
                          </div>

                          <div>
                            <div className="text-xs text-text-secondary leading-tight truncate">
                              Masuk gudang
                            </div>
                            <div className="text-lg font-semibold text-brand-green-dark tabular-nums mt-0.5">
                              {divData.sales_pack || 0} <span className="text-xs font-normal text-text-secondary">pack</span>
                            </div>
                          </div>

                          <div>
                            <div className="text-xs text-text-secondary leading-tight truncate">
                              Selisih gudang
                            </div>
                            <div className={`text-lg font-semibold tabular-nums mt-0.5 ${
                              (divData.selisih_sales || 0) === 0
                                ? 'text-brand-green-dark'
                                : (divData.selisih_sales || 0) > 0
                                ? 'text-amber-600'
                                : 'text-brand-red'
                            }`}>
                              {(divData.selisih_sales || 0) > 0 ? `+${divData.selisih_sales}` : (divData.selisih_sales || 0)} <span className="text-xs font-normal text-text-secondary">pack</span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-4 py-3">
                          <div>
                            <div className="text-xs text-text-secondary leading-tight truncate">
                              Target
                            </div>
                            <div className="text-lg font-semibold text-text-primary tabular-nums mt-0.5">
                              {divData.total_lots || 0} <span className="text-xs font-normal text-text-secondary">{divConfig.unitLabel || 'lot'}</span>
                            </div>
                          </div>

                          <div>
                            <div className="text-xs text-text-secondary leading-tight truncate">
                              Realisasi selesai
                            </div>
                            <div className="text-lg font-semibold text-brand-green-dark tabular-nums mt-0.5">
                              {divData.completed_count || 0} <span className="text-xs font-normal text-text-secondary">{divConfig.unitLabel || 'lot'}</span>
                            </div>
                          </div>

                          <div>
                            <div className="text-xs text-text-secondary leading-tight truncate">
                              Sisa belum dibuat
                            </div>
                            <div className={`text-lg font-semibold tabular-nums mt-0.5 ${(divData.printed_count || 0) > 0 ? 'text-amber-600' : 'text-text-secondary'}`}>
                              {divData.printed_count || 0} <span className="text-xs font-normal text-text-secondary">{divConfig.unitLabel || 'lot'}</span>
                            </div>
                          </div>

                          <div>
                            <div className="text-xs text-text-secondary leading-tight truncate">
                              Batal (VOID)
                            </div>
                            <div className={`text-lg font-semibold tabular-nums mt-0.5 ${(divData.void_count || 0) > 0 ? 'text-brand-red' : 'text-text-secondary'}`}>
                              {divData.void_count || 0} <span className="text-xs font-normal text-text-secondary">{divConfig.unitLabel || 'lot'}</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Alert & Tombol Rekonsiliasi Sisa QR (Berlaku juga untuk sisa tanggal sebelumnya) */}
                      {(divData.printed_count || 0) > 0 && ((divData.pending_lots || []).length > 0 || divConfig.id !== 'PACKING') && (
                        <div className="px-4 py-2.5 bg-brand-gold/10 border-t border-brand-gold/30 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2 text-brand-gold-dark font-medium min-w-0">
                            <span className="w-2 h-2 rounded-full bg-brand-gold-dark shrink-0" />
                            <span className="truncate">
                              Ada <strong>{divData.printed_count} QR</strong> belum dikerjakan (sisa stiker fisik)
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => openVoidModal(divConfig, divData)}
                            className="shrink-0 px-3 py-1.5 bg-[#8F6A16] hover:bg-[#7A5912] active:scale-[0.98] text-white font-semibold rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-1.5"
                          >
                            <span>Batalkan sisa QR</span>
                          </button>
                        </div>
                      )}

                      {/* Catatan Reject & Operasional (Hanya jika ada isinya) */}
                      {(divData.reject_notes || divData.operational_notes) && (
                        <div className="px-4 pb-3 pt-2.5 border-t border-bg-cream-dark space-y-1 text-xs">
                          {divData.reject_notes && (
                            <div className="leading-relaxed">
                              <span className="font-semibold text-text-primary">Alasan Reject: </span>
                              <span className="text-text-secondary">{divData.reject_notes}</span>
                            </div>
                          )}
                          {divData.operational_notes && (
                            <div className="leading-relaxed">
                              <span className="font-semibold text-text-primary">Catatan Operasional: </span>
                              <span className="text-text-secondary">{divData.operational_notes}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
                </div>
              </div>
            )}

            {/* Panel 2: Bahan Baku */}
            {activeSegment === 'bahan' && (
              <div
                role="tabpanel"
                id="panel-bahan"
                aria-labelledby="tab-bahan"
                className="space-y-3"
              >
                {/* Filter Tab Divisi Bahan Baku (Chips tanpa angka) */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  {divisionFilterTabs.map((tab) => {
                    const isTabActive = rawMaterialTab === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setRawMaterialTab(tab.id)}
                        className={`min-h-8 px-3 py-1 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition active:scale-95 border ${
                          isTabActive
                            ? 'bg-chip-active-bg text-chip-active-fg border-chip-active-border shadow-xs'
                            : 'bg-white text-text-secondary border-bg-cream-dark hover:bg-bg-cream hover:text-text-primary'
                        }`}
                      >
                        {tab.label}
                      </button>
                    )
                  })}
                </div>

                {/* Tabel Bahan Baku Desktop (lg+) & Kartu Mobile (< lg) */}
                {filteredMaterialRecords.length === 0 ? (
                  <div className="py-8 text-center text-xs text-text-secondary bg-white rounded-2xl border border-bg-cream-dark">
                    Belum ada pemakaian
                  </div>
                ) : (
                  <>
                  <div className="hidden lg:block bg-white border border-[#EDE8DF] rounded-2xl shadow-2xs overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#EDE8DF] bg-[#FAF8F4] text-[#556575] font-medium">
                            <th className="py-3 px-4">Nama bahan</th>
                            <th className="py-3 px-4">Kode lot</th>
                            <th className="py-3 px-4">Divisi</th>
                            <th className="py-3 px-4 text-right">Dikirim</th>
                            <th className="py-3 px-4 text-right">Dipakai</th>
                            <th className="py-3 px-4 text-right">Sisa</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EDE8DF]">
                          {filteredMaterialRecords.map((item) => {
                            const unit = (item.unit || 'kg').toLowerCase()
                            const initial = Number(item.initial_quantity) || 0
                            const used = Number(item.quantity_used) || 0
                            const remaining = (item.remaining_quantity !== undefined && item.remaining_quantity !== null)
                              ? Number(item.remaining_quantity)
                              : Math.max(0, initial - used)
                            return (
                              <tr key={item.id} className="hover:bg-[#FAF8F4]/70 transition-colors">
                                <td className="py-3 px-4 font-semibold text-[#2C3E50]">{item.item_name}</td>
                                <td className="py-3 px-4 font-mono text-[11px] text-[#556575]">{item.lot_qr_code}</td>
                                <td className="py-3 px-4 text-[#556575]">{item.division_label || item.division}</td>
                                <td className="py-3 px-4 text-right tabular-nums text-[#2C3E50]">{initial} {unit}</td>
                                <td className="py-3 px-4 text-right tabular-nums text-[#3A6B80] font-medium">{used} {unit}</td>
                                <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#2C3E50]">
                                  {!isNaN(remaining) ? `${remaining} ${unit}` : '-'}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start lg:hidden">
                    {filteredMaterialRecords.map((item) => {
                      const unit = (item.unit || 'kg').toLowerCase()
                      const initial = Number(item.initial_quantity) || 0
                      const used = Number(item.quantity_used) || 0
                      const remaining = (item.remaining_quantity !== undefined && item.remaining_quantity !== null)
                        ? Number(item.remaining_quantity)
                        : Math.max(0, initial - used)
                      const hasRemaining = !isNaN(remaining)
                      const pct = initial > 0 ? Math.min(100, Math.max(0, (used / initial) * 100)) : 0

                      return (
                        <div
                          key={item.id}
                          className="border border-bg-cream-dark shadow-2xs rounded-2xl bg-white p-4 space-y-3"
                        >
                          {/* Header: Nama Bahan + Tag Divisi (Hanya saat filter 'Semua' aktif) */}
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <div className="font-bold text-sm text-text-primary truncate">
                              {item.item_name}
                            </div>
                            {rawMaterialTab === 'ALL' && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-bg-cream text-text-secondary border border-bg-cream-dark shrink-0">
                                {item.division_label || item.division}
                              </span>
                            )}
                          </div>

                          {/* Kode Lot Muted Satu Baris, Tidak Patah */}
                          <div className="text-[11px] font-mono text-text-secondary truncate leading-tight">
                            {item.lot_qr_code}
                          </div>

                          <div className="border-t border-bg-cream-dark" />

                          {/* Grid 3 Kolom ala Kartu Stasiun: DIKIRIM | DIPAKAI | SISA */}
                          <div className={`grid ${hasRemaining ? 'grid-cols-3' : 'grid-cols-2'} gap-3`}>
                            <div>
                              <div className="text-xs text-text-secondary leading-tight truncate">
                                Dikirim
                              </div>
                              <div className="text-base sm:text-lg font-semibold text-text-primary tabular-nums mt-0.5">
                                {initial} <span className="text-xs font-normal text-text-secondary">{unit}</span>
                              </div>
                            </div>

                            <div>
                              <div className="text-xs text-text-secondary leading-tight truncate">
                                Dipakai
                              </div>
                              <div className="text-base sm:text-lg font-semibold text-text-primary tabular-nums mt-0.5">
                                {used} <span className="text-xs font-normal text-text-secondary">{unit}</span>
                              </div>
                            </div>

                            {hasRemaining && (
                              <div>
                                <div className="text-xs text-text-secondary leading-tight truncate">
                                  Sisa
                                </div>
                                <div className="text-base sm:text-lg font-semibold text-text-primary tabular-nums mt-0.5">
                                  {remaining} <span className="text-xs font-normal text-text-secondary">{unit}</span>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Progress bar tipis */}
                          {initial > 0 && (
                            <div className="w-full h-1 bg-bg-cream rounded-full overflow-hidden mt-1">
                              <div
                                className="h-full rounded-full bg-brand-blue transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  </>
                )}
              </div>
            )}

            {/* Panel 3: Stok Barang Jadi */}
            {activeSegment === 'stok' && (
              <div
                role="tabpanel"
                id="panel-stok"
                aria-labelledby="tab-stok"
                className="space-y-3"
              >
                {/* Baris Tipis: Diperbarui + Info di kiri, Refresh di kanan */}
                <div className="flex items-center justify-between py-1 px-0.5 text-xs text-text-secondary">
                  <div className="flex items-center gap-1.5">
                    {lastInventoryUpdated && (
                      <span className="text-[11px] text-text-secondary">
                        Diperbarui {lastInventoryUpdated}
                      </span>
                    )}
                    <span
                      title="Stok aktif hasil verifikasi ACC Sales vs antrean di Packing"
                      className="cursor-help text-text-secondary hover:text-text-primary transition-colors"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {canAccess('freezer_sales:view', currentUser, isDevMode) && (
                      <button
                        type="button"
                        onClick={() => navigateToRoute({ stage: 'PROD_2', prod2Tab: 'PRODUCTS' })}
                        className="h-8 px-2.5 rounded-lg border border-bg-cream-dark bg-white hover:bg-bg-cream text-xs font-semibold text-[#3A6B80] inline-flex items-center gap-1 cursor-pointer transition-colors"
                        title="Buka halaman Gudang"
                      >
                        <span>Gudang</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => fetchInventory(true)}
                      disabled={loadingInventory}
                      className="p-1.5 rounded-lg text-text-secondary hover:text-brand-blue-dark hover:bg-bg-cream active:scale-95 cursor-pointer transition-all focus-visible:outline-none"
                      title="Perbarui stok"
                      aria-label="Perbarui stok"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingInventory ? 'animate-spin text-brand-blue-dark' : ''}`} />
                    </button>
                  </div>
                </div>

                {inventoryList.length === 0 ? (
                  <div className="py-8 text-center text-xs text-text-secondary bg-white rounded-2xl border border-bg-cream-dark">
                    Belum ada data stok barang jadi
                  </div>
                ) : (
                  <>
                  <div className="hidden lg:block bg-white border border-[#EDE8DF] rounded-2xl shadow-2xs overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#EDE8DF] bg-[#FAF8F4] text-[#556575] font-medium">
                            <th className="py-3 px-4">Produk</th>
                            <th className="py-3 px-4">Kemasan</th>
                            <th className="py-3 px-4 text-right">Menunggu ACC</th>
                            <th className="py-3 px-4 text-right">Siap jual</th>
                            <th className="py-3 px-4 text-right">Terjual hari ini</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EDE8DF]">
                          {inventoryList.map((item) => {
                            const waitingAcc = Number(item.staged_from_kitchen) || 0
                            const readyStock = Number(item.verified_sales_stock) || 0
                            const soldToday = Number(item.sold_today) || 0
                            return (
                              <tr key={item.product_id} className="hover:bg-[#FAF8F4]/70 transition-colors">
                                <td className="py-3 px-4 font-semibold text-[#2C3E50]">{item.product_name}</td>
                                <td className="py-3 px-4 text-[#556575]">{item.spec || '-'}</td>
                                <td className={`py-3 px-4 text-right tabular-nums font-semibold ${waitingAcc > 0 ? 'text-[#8F6A16]' : 'text-[#556575]'}`}>
                                  {waitingAcc} pack
                                </td>
                                <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#216347]">
                                  {readyStock} pack
                                </td>
                                <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#3A6B80]">
                                  {soldToday} pack
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
                    {inventoryList.map((item) => {
                      const waitingAcc = Number(item.staged_from_kitchen) || 0
                      const readyStock = Number(item.verified_sales_stock) || 0
                      const soldToday = Number(item.sold_today) || 0
                      const hasWaiting = waitingAcc > 0

                      return (
                        <div
                          key={item.product_id}
                          className="border border-bg-cream-dark shadow-2xs rounded-2xl bg-white p-4 space-y-3"
                        >
                          <div className="flex items-baseline justify-between gap-2 min-w-0">
                            <span className="font-bold text-sm text-text-primary truncate">
                              {item.product_name}
                            </span>
                            {item.spec && (
                              <span className="text-xs text-text-secondary shrink-0">
                                {item.spec}
                              </span>
                            )}
                          </div>

                          <div className="border-t border-bg-cream-dark" />

                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <div className="text-xs text-text-secondary leading-tight truncate flex items-center gap-1">
                                {hasWaiting && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-brand-gold-dark shrink-0" />
                                )}
                                <span>Menunggu ACC</span>
                              </div>
                              <div className={`text-base sm:text-lg font-semibold tabular-nums mt-0.5 ${
                                hasWaiting ? 'text-brand-gold-dark' : 'text-text-primary'
                              }`}>
                                {waitingAcc} <span className="text-xs font-normal text-text-secondary">pack</span>
                              </div>
                            </div>

                            <div>
                              <div className="text-xs text-text-secondary leading-tight truncate">
                                Siap jual
                              </div>
                              <div className="text-base sm:text-lg font-semibold text-text-primary tabular-nums mt-0.5">
                                {readyStock} <span className="text-xs font-normal text-text-secondary">pack</span>
                              </div>
                            </div>

                            <div>
                              <div className="text-xs text-text-secondary leading-tight truncate">
                                Terjual
                              </div>
                              <div className="text-base sm:text-lg font-semibold text-text-primary tabular-nums mt-0.5">
                                {soldToday} <span className="text-xs font-normal text-text-secondary">pack</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  </>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal Edit Catatan & Reject */}
      {selectedDivForEdit && !isHistorical && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-xl border border-[#EDE8DF] overflow-hidden">
            <div className="p-4 sm:p-5 bg-[#F5F1EB] border-b border-[#EDE8DF] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#2C3E50]">
                  Catatan & Reject: {selectedDivForEdit.name}
                </h3>
                <p className="text-xs text-[#6B7B8D] mt-0.5">
                  Pencatatan reject dan kendala operasional.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDivForEdit(null)}
                className="w-8 h-8 rounded-full bg-white border border-[#EDE8DF] text-[#6B7B8D] hover:text-[#2C3E50] flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveNote} className="p-4 sm:p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#2C3E50] mb-1.5 uppercase tracking-wide">
                  Jumlah Reject
                </label>
                <Input
                  type="number"
                  min="0"
                  value={rejectCountInput}
                  onChange={(e) => setRejectCountInput(e.target.value)}
                  placeholder="0"
                  required
                  disabled={savingNote}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2C3E50] mb-1.5 uppercase tracking-wide">
                  Alasan Reject
                </label>
                <textarea
                  value={rejectNotesInput}
                  onChange={(e) => setRejectNotesInput(e.target.value)}
                  placeholder="Contoh: Daging berlemak keras dipisahkan, kulit kering tepi, sobek saat cetak..."
                  rows={2}
                  disabled={savingNote}
                  className="w-full p-3 rounded-2xl border border-[#EDE8DF] text-xs sm:text-sm text-[#2C3E50] placeholder:text-[#6B7B8D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4685ac]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2C3E50] mb-1.5 uppercase tracking-wide">
                  Catatan Kendala Operasional
                </label>
                <textarea
                  value={opNotesInput}
                  onChange={(e) => setOpNotesInput(e.target.value)}
                  placeholder="Contoh: Selesai shift tepat waktu, mesin giling sempat mati listrik 10 menit..."
                  rows={3}
                  disabled={savingNote}
                  className="w-full p-3 rounded-2xl border border-[#EDE8DF] text-xs sm:text-sm text-[#2C3E50] placeholder:text-[#6B7B8D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4685ac]"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedDivForEdit(null)}
                  disabled={savingNote}
                  className="flex-1 min-h-[44px]"
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={savingNote}
                  isSuccess={noteSuccess}
                  successText="Catatan Tersimpan!"
                  disabled={savingNote}
                  className="flex-1 min-h-[44px] bg-[#4685ac] hover:bg-[#3A6B80]"
                >
                  Simpan Catatan
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Rekonsiliasi & Batalkan Sisa QR (Void) */}
      {selectedDivForVoid && !isHistorical && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-xl border border-[#EDE8DF] overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="p-4 sm:p-5 bg-[#F5F1EB] border-b border-[#EDE8DF] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#2C3E50]">
                  Rekonsiliasi Sisa QR - {selectedDivForVoid.config.name}
                </h3>
                <p className="text-xs text-[#556575] mt-0.5">
                  Batalkan stiker QR yang tidak diproduksi untuk mencegah scan fiktif.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDivForVoid(null)}
                className="w-8 h-8 rounded-full bg-white border border-[#EDE8DF] text-[#6B7B8D] hover:text-[#2C3E50] flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Content */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
              {/* Ringkasan Status */}
              <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-[#F5F1EB]/50 border border-[#EDE8DF] text-center text-xs">
                <div>
                  <div className="text-text-secondary text-[11px]">Terbit</div>
                  <div className="font-bold text-[#2C3E50] text-sm mt-0.5">{selectedDivForVoid.data.total_lots || 0} lot</div>
                </div>
                <div>
                  <div className="text-text-secondary text-[11px]">Selesai</div>
                  <div className="font-bold text-emerald-700 text-sm mt-0.5">{selectedDivForVoid.data.completed_count || 0} lot</div>
                </div>
                <div>
                  <div className="text-text-secondary text-[11px]">Belum Dibuat</div>
                  <div className="font-bold text-amber-600 text-sm mt-0.5">{selectedDivForVoid.data.printed_count || 0} lot</div>
                </div>
              </div>

              {/* Warning Box */}
              <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-2xl text-xs text-amber-900 leading-relaxed">
                <span className="font-bold">Instruksi SOP: </span>
                Stiker fisik yang belum dipakai harus ditarik/dibuang. Barcode yang dibatalkan otomatis ditolak scanner di seluruh stasiun kerja.
              </div>

              {/* Daftar Lot Pending */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-[#2C3E50]">
                    Pilih QR yang Dibatalkan ({selectedVoidLots.size}/{selectedDivForVoid.data.pending_lots?.length || 0})
                  </label>
                  <button
                    type="button"
                    onClick={toggleSelectAllVoid}
                    className="text-xs font-semibold text-[#3A6B80] hover:underline cursor-pointer"
                  >
                    {selectedVoidLots.size === (selectedDivForVoid.data.pending_lots?.length || 0)
                      ? 'Lepas Semua'
                      : 'Pilih Semua'}
                  </button>
                </div>

                <div className="max-h-48 overflow-y-auto border border-[#EDE8DF] rounded-2xl divide-y divide-[#EDE8DF] bg-white">
                  {(selectedDivForVoid.data.pending_lots || []).length === 0 ? (
                    <div className="p-4 text-center text-xs text-[#556575]">
                      Tidak ada stiker pending ditemukan.
                    </div>
                  ) : (
                    (selectedDivForVoid.data.pending_lots || []).map((lot) => {
                      const isChecked = selectedVoidLots.has(lot.lot_qr_code)
                      return (
                        <label
                          key={lot.lot_qr_code}
                          className={`flex items-center justify-between p-3 cursor-pointer select-none text-xs transition-colors ${
                            isChecked ? 'bg-[#EEF5F9]' : 'hover:bg-[#FAF7F2]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleVoidLot(lot.lot_qr_code)}
                              className="w-4 h-4 rounded border-[#B7C3CE] text-[#3A6B80] accent-[#3A6B80] cursor-pointer"
                            />
                            <span className="font-mono font-bold text-[#2C3E50]">{lot.lot_qr_code}</span>
                          </div>
                          <span className="text-text-secondary">
                            {lot.quantity} {lot.unit}
                          </span>
                        </label>
                      )
                    })
                  )}
                </div>
              </div>

              {/* Alasan Pembatalan */}
              <div>
                <label className="block text-xs font-bold text-[#2C3E50] mb-1">
                  Alasan Pembatalan
                </label>
                <input
                  type="text"
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="Misal: Sisa rencana harian tidak terealisasi / mesin dicuci"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#EDE8DF] bg-white text-[#2C3E50] focus:outline-none focus:ring-2 focus:ring-[#3A6B80]"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-[#F5F1EB] border-t border-[#EDE8DF] flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedDivForVoid(null)}
                disabled={isVoiding}
              >
                Tutup
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={handleConfirmVoid}
                loading={isVoiding}
                isSuccess={voidSuccess}
                successText="Berhasil Dibatalkan!"
                disabled={isVoiding || selectedVoidLots.size === 0}
              >
                Batalkan {selectedVoidLots.size} QR (VOID)
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
