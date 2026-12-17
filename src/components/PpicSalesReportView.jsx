import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { RefreshCw, FileSpreadsheet, ArrowRight, TrendingUp, TrendingDown, ShieldAlert, Filter, Check, X } from 'lucide-react'
import { Card, CardContent } from './ui/Card'
import { Badge } from './ui/Badge'
import { apiGet } from '../utils/api'
import { useProduction1Store } from '../store/production1Store'
import { exportPpicSalesExcel } from '../utils/excelExport'
import { getChannelTheme } from './pos/channelThemes'
import SalesTrendChart from './SalesTrendChart'

const PERIOD_OPTIONS = [
  { key: 'TODAY', label: 'Hari ini' },
  { key: 'YESTERDAY', label: 'Kemarin' },
  { key: 'SINGLE', label: 'Pilih tanggal' },
  { key: 'RANGE', label: 'Rentang tanggal' }
]

const CHANNEL_FILTERS = [
  { id: 'ALL', label: 'Semua' },
  { id: 'OFFLINE', label: 'Offline' },
  { id: 'WEBSITE', label: 'Website' },
  { id: 'SHOPEEFOOD', label: 'ShopeeFood' },
  { id: 'GRABFOOD', label: 'GrabFood' },
  { id: 'GOFOOD', label: 'GoFood' }
]

const CHANNEL_LABELS = {
  OFFLINE: 'Offline (Kasir)',
  WEBSITE: 'Website',
  SHOPEEFOOD: 'ShopeeFood',
  GRABFOOD: 'GrabFood',
  GOFOOD: 'GoFood'
}

const PAYMENT_LABELS = {
  CASH: 'Tunai',
  QRIS: 'QRIS',
  TRANSFER: 'Transfer',
  EXTERNAL_PAID: 'Online Paid'
}

function getLocalIsoDate(offsetDays = 0) {
  const dt = new Date()
  dt.setDate(dt.getDate() + offsetDays)
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatRp(amount) {
  if (amount === null || amount === undefined) return '-'
  return `Rp ${new Intl.NumberFormat('id-ID').format(Number(amount) || 0)}`
}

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

function formatDateDividerLabel(isoDateStr) {
  const dt = parseIsoDateLocal(isoDateStr)
  if (!dt) return isoDateStr || 'Tanggal Lain'
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(dt)
}

function formatOrderTime(order) {
  const ts = order?.completed_at || order?.created_at
  if (!ts || ts.length < 16) return '-'
  return `${ts.slice(11, 16)} WIB`
}

function getPositiveDelta(currentVal, prevVal) {
  if (
    currentVal === null ||
    currentVal === undefined ||
    prevVal === null ||
    prevVal === undefined ||
    Number(prevVal) <= 0
  ) {
    return null
  }
  const pct = Math.round(((currentVal - prevVal) / prevVal) * 100)
  return {
    label: pct > 0 ? `+${pct}%` : `${pct}%`,
    tone: pct > 0 ? 'up' : pct < 0 ? 'down' : 'neutral'
  }
}

function ChannelPill({ channel }) {
  const ch = (channel || 'OFFLINE').toUpperCase()
  if (ch === 'OFFLINE') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border border-[#EDE8DF] bg-[#FAF8F4] text-[#2C3E50]">
        Offline
      </span>
    )
  }
  const theme = getChannelTheme(ch)
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${theme.badgeClass}`}>
      {theme.label || ch}
    </span>
  )
}

function DeltaPill({ delta }) {
  if (!delta) return null
  const cls =
    delta.tone === 'up'
      ? 'bg-[#EAF5EE] text-[#216347] border-[#BCE3CF]'
      : delta.tone === 'down'
      ? 'bg-red-50 text-red-700 border-red-200'
      : 'bg-[#F5F1EB] text-[#556575] border-[#EDE8DF]'

  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border tabular-nums ${cls}`}>
      {delta.tone === 'up' && <TrendingUp className="w-3 h-3" aria-hidden="true" />}
      {delta.tone === 'down' && <TrendingDown className="w-3 h-3" aria-hidden="true" />}
      <span>{delta.label}</span>
    </span>
  )
}

export default function PpicSalesReportView() {
  const operatorName = useProduction1Store((s) => s.operatorName)
  const operatorId = useProduction1Store((s) => s.operatorId)
  const currentUser = useProduction1Store((s) => s.currentUser)
  const setStation = useProduction1Store((s) => s.setStation)

  const [periodMode, setPeriodMode] = useState('TODAY')
  const [singleDate, setSingleDate] = useState(() => getLocalIsoDate(0))
  const [rangeStart, setRangeStart] = useState(() => getLocalIsoDate(-6))
  const [rangeEnd, setRangeEnd] = useState(() => getLocalIsoDate(0))
  const [channelFilter, setChannelFilter] = useState('ALL')
  const [isChannelMenuOpen, setIsChannelMenuOpen] = useState(false)
  const channelMenuRef = useRef(null)

  const [report, setReport] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isExporting, setIsExporting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (!isChannelMenuOpen) return undefined
    const handleOutside = (e) => {
      if (channelMenuRef.current && !channelMenuRef.current.contains(e.target)) {
        setIsChannelMenuOpen(false)
      }
    }
    const handleKey = (e) => {
      if (e.key === 'Escape') setIsChannelMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('touchstart', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('touchstart', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [isChannelMenuOpen])

  const activeChannelLabel = useMemo(
    () => CHANNEL_FILTERS.find((ch) => ch.id === channelFilter)?.label || 'Semua',
    [channelFilter]
  )

  const resolvedDates = useMemo(() => {
    const today = getLocalIsoDate(0)
    if (periodMode === 'YESTERDAY') {
      const yest = getLocalIsoDate(-1)
      return { startDate: yest, endDate: yest }
    }
    if (periodMode === 'SINGLE') {
      const d = singleDate || today
      return { startDate: d, endDate: d }
    }
    if (periodMode === 'RANGE') {
      const s = rangeStart || today
      const e = rangeEnd || s
      return s <= e ? { startDate: s, endDate: e } : { startDate: e, endDate: s }
    }
    return { startDate: today, endDate: today }
  }, [periodMode, singleDate, rangeStart, rangeEnd])

  const fetchSalesReport = useCallback(async ({ auditExport = false } = {}) => {
    if (!auditExport) setIsLoading(true)
    setErrorMsg('')
    try {
      const params = new URLSearchParams({
        start_date: resolvedDates.startDate,
        end_date: resolvedDates.endDate,
        channel: channelFilter,
        status_filter: 'COMPLETED'
      })
      if (auditExport) params.set('audit_export', 'true')
      const data = await apiGet(`/pos/sales-report?${params.toString()}`, { silent: auditExport })
      setReport(data)
      return data
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal memuat laporan penjualan.')
      return null
    } finally {
      if (!auditExport) setIsLoading(false)
    }
  }, [resolvedDates, channelFilter])

  useEffect(() => {
    fetchSalesReport()
  }, [fetchSalesReport])

  const handleExportExcel = async () => {
    setIsExporting(true)
    try {
      const freshReport = await fetchSalesReport({ auditExport: true })
      const target = freshReport || report
      if (target) {
        exportPpicSalesExcel({
          report: target,
          operatorName: currentUser?.full_name || operatorName || operatorId || 'PPIC'
        })
      }
    } finally {
      setIsExporting(false)
    }
  }

  const canViewRevenue = Boolean(report?.can_view_revenue)
  const summary = report?.summary || {}
  const skuList = useMemo(() => report?.by_sku || [], [report])
  const maxSkuPacks = useMemo(
    () => Math.max(1, ...skuList.map((s) => Number(s.qty_packs || 0))),
    [skuList]
  )

  const nonZeroPayments = useMemo(() => {
    if (!canViewRevenue || !report?.by_payment) return []
    return Object.entries(report.by_payment).filter(([, v]) => (v?.transactions || 0) > 0 || (v?.revenue || 0) > 0)
  }, [canViewRevenue, report])

  const groupedOrders = useMemo(() => {
    const orders = report?.orders || []
    const groups = new Map()
    orders.forEach((o) => {
      const ts = o.completed_at || o.created_at || ''
      const dateKey = ts ? ts.slice(0, 10) : 'LAINNYA'
      if (!groups.has(dateKey)) {
        groups.set(dateKey, {
          dateKey,
          label: formatDateDividerLabel(dateKey),
          items: []
        })
      }
      groups.get(dateKey).items.push(o)
    })
    return Array.from(groups.values())
  }, [report])

  const packsDelta = getPositiveDelta(summary.total_packs_sold, summary.prev_packs_sold)
  const txDelta = getPositiveDelta(summary.total_transactions, summary.prev_transactions)
  const revDelta = getPositiveDelta(summary.total_revenue, summary.prev_revenue)
  const periodText = formatCompactDateRange(resolvedDates.startDate, resolvedDates.endDate)
  const ordersCount = (report?.orders || []).length

  return (
    <div className="space-y-4 pb-4 md:pb-0">
      {/* Bar Aksi & Filter (Channel + Waktu) */}
      <div className="relative flex items-center justify-between gap-2 py-0.5 w-full">
        <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
          {periodMode !== 'TODAY' ? (
            <button
              type="button"
              onClick={() => setPeriodMode('TODAY')}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-white border border-[#EDE8DF] text-[11px] sm:text-xs font-medium text-[#2C3E50] inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#FAF8F4] transition-colors shadow-2xs whitespace-nowrap"
              title="Reset ke hari ini"
            >
              <span className="tabular-nums">
                <span className={periodMode === 'RANGE' ? 'hidden sm:inline' : 'inline'}>
                  Periode:&nbsp;
                </span>
                {periodText}
              </span>
              <X className="w-3.5 h-3.5 text-[#556575]" aria-hidden="true" />
            </button>
          ) : (
            <span className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-white border border-[#EDE8DF] text-[11px] sm:text-xs font-medium text-[#2C3E50] tabular-nums inline-flex items-center shadow-2xs whitespace-nowrap">
              Tanggal: {periodText}
            </span>
          )}
          {channelFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setChannelFilter('ALL')}
              className="h-8 px-2.5 rounded-xl bg-[#EEF5F9] text-[#3A6B80] border border-[#6A9DB3]/40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#E1EEF5] transition-colors"
              title="Hapus filter channel"
            >
              <span>Channel: {activeChannelLabel}</span>
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => fetchSalesReport()}
            disabled={isLoading}
            aria-label="Segarkan"
            title="Segarkan"
            className="w-9 h-9 rounded-xl border border-bg-cream-dark bg-white hover:bg-bg-cream text-[#2C3E50] flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[#3A6B80]' : ''}`} aria-hidden="true" />
          </button>

          <div className="sm:relative" ref={channelMenuRef}>
            <button
              type="button"
              onClick={() => setIsChannelMenuOpen((prev) => !prev)}
              aria-label="Filter channel dan waktu"
              aria-haspopup="menu"
              aria-expanded={isChannelMenuOpen}
              title="Filter"
              className="w-9 h-9 rounded-xl bg-[#3A6B80] hover:bg-[#2D5566] active:bg-[#234351] border border-[#3A6B80] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors shadow-xs relative"
            >
              <Filter className="w-4 h-4" aria-hidden="true" />
              {(channelFilter !== 'ALL' || periodMode !== 'TODAY') && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-white" />
              )}
            </button>

            {isChannelMenuOpen && (
              <div
                role="menu"
                aria-label="Filter penjualan"
                className="absolute right-0 top-full mt-1.5 z-30 w-full max-w-[304px] sm:w-[304px] bg-white border border-[#EDE8DF] rounded-2xl shadow-lg p-3"
              >
                {/* Bagian Channel */}
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#556575] mb-2">
                    Channel
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CHANNEL_FILTERS.map((ch) => {
                      const selected = channelFilter === ch.id
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selected}
                          onClick={() => setChannelFilter(ch.id)}
                          className={`px-2.5 py-2 rounded-xl text-xs flex items-center justify-between gap-1.5 border cursor-pointer transition-colors ${
                            selected
                              ? 'bg-[#EEF5F9] text-[#2C3E50] border-[#6A9DB3]/50 font-semibold'
                              : 'bg-[#FAF8F4] text-[#2C3E50] border-transparent hover:border-[#EDE8DF] hover:bg-[#F5F1EB]'
                          }`}
                        >
                          <span className="truncate">{ch.label}</span>
                          {selected && <Check className="w-3.5 h-3.5 text-[#3A6B80] shrink-0" aria-hidden="true" />}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Pemisah Channel & Waktu */}
                <div className="my-3 border-t border-[#EDE8DF]" />

                {/* Bagian Waktu */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#556575]">
                      Waktu
                    </span>
                    <span className="text-[11px] text-[#556575] tabular-nums">
                      {periodText}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PERIOD_OPTIONS.map((opt) => {
                      const selected = periodMode === opt.key
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selected}
                          onClick={() => setPeriodMode(opt.key)}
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

                  {periodMode === 'SINGLE' && (
                    <div className="mt-2.5 pt-2.5 border-t border-[#EDE8DF] flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#556575]">Tanggal</span>
                      <input
                        type="date"
                        value={singleDate}
                        onChange={(e) => setSingleDate(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl border border-bg-cream-dark text-xs font-semibold text-text-primary bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue-dark"
                      />
                    </div>
                  )}

                  {periodMode === 'RANGE' && (
                    <div className="mt-2.5 pt-2.5 border-t border-[#EDE8DF] grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-semibold text-[#556575]">Dari</span>
                        <input
                          type="date"
                          value={rangeStart}
                          onChange={(e) => setRangeStart(e.target.value)}
                          className="w-full px-2 py-1.5 rounded-xl border border-bg-cream-dark text-[11px] font-semibold text-text-primary bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue-dark"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-semibold text-[#556575]">Sampai</span>
                        <input
                          type="date"
                          value={rangeEnd}
                          onChange={(e) => setRangeEnd(e.target.value)}
                          className="w-full px-2 py-1.5 rounded-xl border border-bg-cream-dark text-[11px] font-semibold text-text-primary bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue-dark"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isLoading || isExporting || !report}
            aria-label="Unduh Excel"
            title="Unduh Excel"
            className="h-9 px-3 sm:px-3.5 bg-[#2F7D5B] hover:bg-[#256348] active:bg-[#1E523B] border border-[#2F7D5B] text-white text-xs sm:text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors shadow-xs disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
            <span>{isExporting ? 'Menyiapkan...' : 'Unduh Excel'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {report && !canViewRevenue && (
        <div className="bg-[#FAF8F4] border border-[#EDE8DF] text-[#556575] rounded-xl px-4 py-2 text-xs">
          Nominal Rupiah disembunyikan sesuai izin akun.
        </div>
      )}

      {/* Strip Metrik Terpadu */}
      <div
        className={`bg-white border border-[#EDE8DF] rounded-2xl shadow-2xs grid grid-cols-2 ${
          canViewRevenue ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
        } divide-y lg:divide-y-0 lg:divide-x divide-[#EDE8DF]`}
      >
        {canViewRevenue && (
          <div className="p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#556575]">Omzet</span>
              <DeltaPill delta={revDelta} />
            </div>
            <div className="mt-1.5 text-xl sm:text-2xl font-semibold text-[#216347] tabular-nums">
              {formatRp(summary.total_revenue)}
            </div>
            {Number(summary.prev_revenue || 0) > 0 && (
              <div className="mt-0.5 text-[11px] text-[#556575] tabular-nums">
                Sblmnya: {formatRp(summary.prev_revenue)}
              </div>
            )}
          </div>
        )}

        <div className="p-4 border-l border-[#EDE8DF] lg:border-l-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#556575]">Pack terjual</span>
            <DeltaPill delta={packsDelta} />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold text-[#2C3E50] tabular-nums">
            {summary.total_packs_sold ?? 0} <span className="text-sm font-medium text-[#556575]">pack</span>
          </div>
          {Number(summary.prev_packs_sold || 0) > 0 && (
            <div className="mt-0.5 text-[11px] text-[#556575] tabular-nums">
              Sblmnya: {summary.prev_packs_sold} pack
            </div>
          )}
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#556575]">Transaksi</span>
            <DeltaPill delta={txDelta} />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold text-[#3A6B80] tabular-nums">
            {summary.total_transactions ?? 0}
          </div>
          {Number(summary.prev_transactions || 0) > 0 && (
            <div className="mt-0.5 text-[11px] text-[#556575] tabular-nums">
              Sblmnya: {summary.prev_transactions} order
            </div>
          )}
        </div>

        <div className={`p-4 ${canViewRevenue ? 'border-l border-[#EDE8DF] lg:border-l-0' : 'col-span-2 lg:col-span-1'}`}>
          <span className="text-xs font-medium text-[#556575] block">Antrean</span>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold text-[#8F6A16] tabular-nums">
            {summary.pending_queue_count ?? 0}
          </div>
          <div className="mt-0.5 text-[11px] text-[#556575] tabular-nums">
            {Number(summary.pending_queue_packs || 0) > 0 ? `${summary.pending_queue_packs} pack` : 'Kosong'}
          </div>
        </div>
      </div>

      {/* Grid Analitik: Kiri (Chart Tren) | Kanan (Per SKU + Per Channel) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-6 flex flex-col">
          <SalesTrendChart
            dailyTrend={report?.daily_trend || []}
            hourlyTrend={report?.hourly_trend || null}
            canViewRevenue={canViewRevenue}
            isLoading={isLoading}
            className="flex-1 flex flex-col"
          />
        </div>

        <div className="lg:col-span-6 flex flex-col gap-4">
          <Card className="border border-[#EDE8DF] shadow-2xs">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#EDE8DF] pb-2">
              <h2 className="text-sm font-semibold text-[#2C3E50]">Per SKU</h2>
              <button
                type="button"
                onClick={() => setStation('PLAN')}
                className="text-xs font-semibold text-[#3A6B80] hover:text-[#2A5266] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Rencana</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {skuList.length === 0 ? (
              <div className="bg-[#FAF8F4] border border-[#EDE8DF] rounded-xl p-4 text-center text-xs text-[#556575]">
                Belum ada penjualan SKU.
              </div>
            ) : (
              <div className="space-y-3">
                {skuList.map((sku) => {
                  const pct = Math.round(((sku.qty_packs || 0) / maxSkuPacks) * 100)
                  return (
                    <div key={sku.product_id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-semibold text-[#2C3E50]">{sku.product_name}</span>
                          {sku.spec && <span className="text-[#556575] ml-1.5 text-[11px]">({sku.spec})</span>}
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <span className="font-semibold text-[#2C3E50]">{sku.qty_packs} pack</span>
                          {canViewRevenue && (
                            <span className="text-[11px] text-[#556575] ml-2">{formatRp(sku.revenue)}</span>
                          )}
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-[#F5F1EB] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#4685ac] transition-all duration-300"
                          style={{ width: `${sku.qty_packs > 0 ? Math.max(6, pct) : 0}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border border-[#EDE8DF] shadow-2xs flex-1">
          <CardContent className="p-4 space-y-3 h-full flex flex-col justify-between">
            <div className="space-y-3">
            <div className="border-b border-[#EDE8DF] pb-2">
              <h2 className="text-sm font-semibold text-[#2C3E50]">Per channel</h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#EDE8DF] text-[#556575]">
                    <th className="py-2 pr-3 font-medium">Channel</th>
                    <th className="py-2 px-3 font-medium text-right">Order</th>
                    <th className="py-2 px-3 font-medium text-right">Pack</th>
                    {canViewRevenue && <th className="py-2 pl-3 font-medium text-right">Omzet</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8DF]/70">
                  {Object.entries(report?.by_channel || {}).map(([chKey, chVal]) => {
                    const isEmpty = (chVal.transactions || 0) === 0 && (chVal.packs || 0) === 0
                    return (
                      <tr key={chKey} className={isEmpty ? 'opacity-60' : ''}>
                        <td className={`py-2 pr-3 font-medium ${isEmpty ? 'text-[#556575]' : 'text-[#2C3E50]'}`}>
                          {CHANNEL_LABELS[chKey] || chKey}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums text-[#556575]">{chVal.transactions || 0}</td>
                        <td className={`py-2 px-3 text-right tabular-nums font-semibold ${isEmpty ? 'text-[#556575]' : 'text-[#2C3E50]'}`}>
                          {chVal.packs || 0}
                        </td>
                        {canViewRevenue && (
                          <td className={`py-2 pl-3 text-right tabular-nums font-semibold ${isEmpty ? 'text-[#556575]' : 'text-[#216347]'}`}>
                            {formatRp(chVal.revenue)}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            </div>

            {canViewRevenue && (
              <div className="border-t border-[#EDE8DF] pt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
                <span className="text-[11px] font-medium text-[#556575]">Pembayaran:</span>
                {nonZeroPayments.length === 0 ? (
                  <span className="text-[#556575]">Belum ada pembayaran</span>
                ) : (
                  nonZeroPayments.map(([pmKey, pmVal]) => (
                    <span key={pmKey} className="inline-flex items-center gap-1.5 tabular-nums text-[#2C3E50]">
                      <span className="text-[#556575]">{PAYMENT_LABELS[pmKey] || pmKey}</span>
                      <strong className="font-semibold">{formatRp(pmVal?.revenue)}</strong>
                      <span className="text-[11px] text-[#556575]">({pmVal?.transactions || 0})</span>
                    </span>
                  ))
                )}
              </div>
            )}
          </CardContent>
        </Card>
        </div>
      </div>

      {/* Daftar Transaksi */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold text-[#2C3E50]">Transaksi</h2>
          {ordersCount > 0 && (
            <span className="text-xs text-[#556575] tabular-nums">{ordersCount} transaksi</span>
          )}
        </div>

        {groupedOrders.length === 0 ? (
          <Card className="border border-[#EDE8DF] shadow-2xs">
            <CardContent className="p-6 text-center text-xs text-[#556575]">
              {isLoading ? 'Memuat data transaksi...' : 'Belum ada transaksi pada periode ini.'}
            </CardContent>
          </Card>
        ) : (
          groupedOrders.map((group) => (
            <div key={group.dateKey} className="space-y-2.5">
              <div className="flex items-center gap-3 px-1 pt-1">
                <span className="text-xs font-semibold text-[#2C3E50] shrink-0">{group.label}</span>
                <div className="h-px bg-[#EDE8DF] flex-1" />
                <span className="text-xs text-[#556575] tabular-nums shrink-0">{group.items.length} transaksi</span>
              </div>

              {/* Desktop Table (lg+) */}
              <div className="hidden lg:block bg-white border border-[#EDE8DF] rounded-2xl overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF8F4] border-b border-[#EDE8DF] text-[#556575]">
                        <th className="py-2.5 px-4 font-medium">Jam</th>
                        <th className="py-2.5 px-3 font-medium">No. Order</th>
                        <th className="py-2.5 px-3 font-medium">Channel</th>
                        <th className="py-2.5 px-3 font-medium">Item</th>
                        <th className="py-2.5 px-3 font-medium">Kasir / Sumber</th>
                        {canViewRevenue && <th className="py-2.5 px-3 font-medium">Bayar</th>}
                        {canViewRevenue && <th className="py-2.5 px-4 font-medium text-right">Nominal</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDE8DF]/70">
                      {group.items.map((o) => (
                        <tr key={o.id} className="hover:bg-[#FAF8F4]/60 transition-colors">
                          <td className="py-3 px-4 tabular-nums text-[#556575] whitespace-nowrap">{formatOrderTime(o)}</td>
                          <td className="py-3 px-3 font-semibold text-[#2C3E50] tabular-nums whitespace-nowrap">
                            <span className="inline-flex items-center gap-2">
                              <span>{o.order_no || o.id}</span>
                              {o.status !== 'COMPLETED' && (
                                <Badge variant="warning" size="sm">{o.status}</Badge>
                              )}
                            </span>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap"><ChannelPill channel={o.channel} /></td>
                          <td className="py-3 px-3 text-[#2C3E50]">
                            <div className="flex flex-wrap gap-1.5">
                              {(o.items || []).map((it, idx) => (
                                <span
                                  key={`${o.id}-${idx}`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF8F4] border border-[#EDE8DF] text-[11px] tabular-nums"
                                >
                                  <span>{it.product_name}</span>
                                  <strong className="font-semibold">{it.qty_ordered}x</strong>
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-[#556575]">{o.cashier_name || '-'}</td>
                          {canViewRevenue && (
                            <td className="py-3 px-3 text-[#556575] whitespace-nowrap">
                              {PAYMENT_LABELS[o.payment_method] || o.payment_method || '-'}
                            </td>
                          )}
                          {canViewRevenue && (
                            <td className="py-3 px-4 text-right font-semibold text-[#216347] tabular-nums whitespace-nowrap">
                              {formatRp(o.total_amount)}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile & Tablet Cards (< lg) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
                {group.items.map((o) => (
                  <Card key={o.id} className="border border-[#EDE8DF] shadow-2xs">
                    <CardContent className="p-3.5 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <ChannelPill channel={o.channel} />
                          <span className="font-semibold text-[#2C3E50] truncate tabular-nums">{o.order_no || o.id}</span>
                        </div>
                        <span className="text-[11px] text-[#556575] tabular-nums shrink-0">{formatOrderTime(o)}</span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {(o.items || []).map((it, idx) => (
                          <span
                            key={`${o.id}-m-${idx}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF8F4] border border-[#EDE8DF] text-[11px] text-[#2C3E50] tabular-nums"
                          >
                            <span>{it.product_name}</span>
                            <strong className="font-semibold">{it.qty_ordered}x</strong>
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-[#EDE8DF]/70">
                        <span className="text-[11px] text-[#556575] truncate">
                          {o.cashier_name || '-'}
                          {canViewRevenue && o.payment_method ? ` · ${PAYMENT_LABELS[o.payment_method] || o.payment_method}` : ''}
                        </span>
                        {canViewRevenue ? (
                          <span className="font-semibold text-[#216347] tabular-nums shrink-0">{formatRp(o.total_amount)}</span>
                        ) : (
                          <span className="font-semibold text-[#2C3E50] tabular-nums shrink-0">{o.total_items} pack</span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
