import { useState, useEffect, useCallback, useRef } from 'react'
import { RefreshCw, ChevronDown, ArrowRight, Wrench, ShieldAlert } from 'lucide-react'
import { Card, CardContent } from './ui/Card'
import { Badge } from './ui/Badge'
import { apiGet } from '../utils/api'
import { canAccess } from '../utils/rbac'
import { useProduction1Store } from '../store/production1Store'

function formatReceiptTime(ts) {
  if (!ts) return '-'
  const dt = new Date(ts)
  if (isNaN(dt.getTime())) return String(ts).slice(0, 16)
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(dt)
}

function formatSyncTime(ts) {
  if (!ts) return ''
  const dt = new Date(ts)
  if (isNaN(dt.getTime())) return ''
  const hhmm = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit'
  }).format(dt)
  return `Diperbarui ${hhmm} WIB`
}

function formatAvgRate(val) {
  const num = Number(val || 0)
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(num)}/hr`
}

function formatSupplyDays(days) {
  if (days === null || days === undefined) return '-'
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(Number(days))} hr`
}

function StockStatusBadge({ status }) {
  if (status === 'KRITIS') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-[#B91C1C] border border-red-200">
        Kritis
      </span>
    )
  }
  if (status === 'MENIPIS') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FFFBEB] text-[#8F6A16] border border-[#F3E5C1]">
        Menipis
      </span>
    )
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EAF5EE] text-[#216347] border border-[#BCE3CF]">
      Aman
    </span>
  )
}

export default function PpicFinishedGoodsView() {
  const currentUser = useProduction1Store((s) => s.currentUser)
  const setStation = useProduction1Store((s) => s.setStation)
  const setProd2Tab = useProduction1Store((s) => s.setProd2Tab)

  const [stockData, setStockData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [isBackupMenuOpen, setIsBackupMenuOpen] = useState(false)
  const backupRef = useRef(null)

  const backupOptions = [
    { key: 'INBOUND', label: 'Meja Cetak', perm: 'prod2_assembly:view' },
    { key: 'FREEZER', label: 'Meja Packing', perm: 'prod2_packing:view' },
    { key: 'PRODUCTS', label: 'Verifikasi Gudang', perm: 'freezer_sales:view' }
  ].filter((opt) => canAccess(opt.perm, currentUser))

  const fetchStockMonitor = useCallback(async () => {
    setIsLoading(true)
    setErrorMsg('')
    try {
      const data = await apiGet('/pos/fg-stock-monitor')
      setStockData(data)
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal memuat data stok barang jadi.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchStockMonitor()
  }, [fetchStockMonitor])

  useEffect(() => {
    if (!isBackupMenuOpen) return undefined
    const handleOutsideClick = (e) => {
      if (backupRef.current && !backupRef.current.contains(e.target)) {
        setIsBackupMenuOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsBackupMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isBackupMenuOpen])

  const totals = stockData?.totals || {}
  const items = stockData?.items || []
  const recentReceipts = stockData?.recent_receipts || []
  const syncLabel = formatSyncTime(stockData?.as_of)

  return (
    <div className="space-y-4 pb-4 md:pb-0">
      {/* Baris Aksi Atas */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-[#556575] tabular-nums flex items-center gap-2">
          <span className="font-medium text-[#2C3E50]">{items.length} SKU aktif</span>
          {syncLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span>{syncLabel}</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={fetchStockMonitor}
            disabled={isLoading}
            className="min-h-[40px] px-3 rounded-xl border border-[#EDE8DF] bg-white hover:bg-[#FAF8F4] text-xs font-medium text-[#2C3E50] inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[#3A6B80]' : ''}`} aria-hidden="true" />
            <span>Sinkron</span>
          </button>

          {backupOptions.length > 0 && (
            <div className="relative" ref={backupRef}>
              <button
                type="button"
                onClick={() => setIsBackupMenuOpen((v) => !v)}
                aria-expanded={isBackupMenuOpen}
                className="min-h-[40px] px-3 rounded-xl border border-[#CBDDE6] bg-[#EEF5F9] hover:bg-[#DFECF4] text-xs font-semibold text-[#2A5266] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Backup Lapangan</span>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              {isBackupMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-48 bg-white border border-[#EDE8DF] rounded-xl shadow-md py-1 z-30">
                  {backupOptions.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setIsBackupMenuOpen(false)
                        setProd2Tab(opt.key)
                      }}
                      className="w-full text-left px-3 py-2 text-xs text-[#2C3E50] hover:bg-[#F5F1EB] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <span>{opt.label}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#556575]" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Ringkasan 1-Baris Khusus Mobile & Tablet (< lg) */}
      <div className="lg:hidden bg-white border border-[#EDE8DF] rounded-2xl shadow-2xs grid grid-cols-4 divide-x divide-[#EDE8DF] text-center tabular-nums">
        <div className="py-2.5 px-2">
          <span className="text-[11px] text-[#556575] block">Siap jual</span>
          <span className="text-base font-semibold text-[#216347]">{totals.verified_sales_stock ?? 0}</span>
        </div>
        <div className="py-2.5 px-2">
          <span className="text-[11px] text-[#556575] block">Tunggu ACC</span>
          <span className="text-base font-semibold text-[#8F6A16]">{totals.staged_from_kitchen ?? 0}</span>
        </div>
        <div className="py-2.5 px-2">
          <span className="text-[11px] text-[#556575] block">Web</span>
          <span className="text-base font-semibold text-[#2C3E50]">{totals.stock_online ?? 0}</span>
        </div>
        <div className="py-2.5 px-2">
          <span className="text-[11px] text-[#556575] block">Terjual</span>
          <span className="text-base font-semibold text-[#3A6B80]">{totals.sold_today ?? 0}</span>
        </div>
      </div>

      {/* Stok per SKU */}
      <div className="space-y-2.5">
        <h2 className="text-sm font-semibold text-[#2C3E50] px-1">Stok per SKU</h2>

        {/* Desktop Table (lg+) */}
        <div className="hidden lg:block bg-white border border-[#EDE8DF] rounded-2xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAF8F4] border-b border-[#EDE8DF] text-[#556575]">
                  <th className="py-2.5 px-4 font-medium">Produk</th>
                  <th className="py-2.5 px-3 font-medium text-right">Siap jual (pack)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Menunggu ACC (pack)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Kuota web (pack)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Terjual (pack)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Rata-rata 7H</th>
                  <th className="py-2.5 px-3 font-medium text-right">Ketahanan</th>
                  <th className="py-2.5 px-3 font-medium text-center">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE8DF]/70">
                {items.map((item) => (
                  <tr key={item.product_id} className="hover:bg-[#FAF8F4]/60 transition-colors">
                    <td className="py-3 px-4">
                      <span className="font-semibold text-[#2C3E50] block">{item.product_name}</span>
                      {item.spec && <span className="text-[11px] text-[#556575]">{item.spec}</span>}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#216347] font-semibold">
                      {item.verified_sales_stock}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#8F6A16] font-semibold">
                      {item.staged_from_kitchen}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#556575]">
                      {item.stock_online}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#3A6B80] font-semibold">
                      {item.sold_today}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[#2C3E50]">
                      {formatAvgRate(item.avg_daily_sold_7d)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold text-[#2C3E50]">
                      {formatSupplyDays(item.days_of_supply)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <StockStatusBadge status={item.stock_status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setStation('PLAN')}
                        className="text-xs font-semibold text-[#3A6B80] hover:text-[#2A5266] cursor-pointer"
                      >
                        Atur Bumper
                      </button>
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-xs text-[#556575]">
                      {isLoading ? 'Memuat data stok...' : 'Belum ada produk aktif.'}
                    </td>
                  </tr>
                )}
              </tbody>
              {items.length > 0 && (
                <tfoot>
                  <tr className="bg-[#FAF8F4] border-t border-[#EDE8DF] font-semibold text-[#2C3E50] tabular-nums">
                    <td className="py-2.5 px-4">Total</td>
                    <td className="py-2.5 px-3 text-right text-[#216347]">{totals.verified_sales_stock ?? 0}</td>
                    <td className="py-2.5 px-3 text-right text-[#8F6A16]">{totals.staged_from_kitchen ?? 0}</td>
                    <td className="py-2.5 px-3 text-right text-[#556575]">{totals.stock_online ?? 0}</td>
                    <td className="py-2.5 px-3 text-right text-[#3A6B80]">{totals.sold_today ?? 0}</td>
                    <td colSpan={4} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* Mobile / Tablet Cards (< lg) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
          {items.map((item) => (
            <Card key={item.product_id} className="border border-[#EDE8DF] shadow-2xs">
              <CardContent className="p-3.5 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#2C3E50] block">{item.product_name}</span>
                    {item.spec && <span className="text-[11px] text-[#556575]">{item.spec}</span>}
                  </div>
                  <StockStatusBadge status={item.stock_status} />
                </div>

                <div className="grid grid-cols-3 gap-2 text-center bg-[#FAF8F4] border border-[#EDE8DF] rounded-xl p-2 tabular-nums">
                  <div>
                    <span className="text-[10px] text-[#556575] block">Siap jual</span>
                    <span className="font-semibold text-[#216347]">{item.verified_sales_stock}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#556575] block">Tunggu ACC</span>
                    <span className="font-semibold text-[#8F6A16]">{item.staged_from_kitchen}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#556575] block">Ketahanan</span>
                    <span className="font-semibold text-[#2C3E50]">{formatSupplyDays(item.days_of_supply)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 text-[11px] text-[#556575] tabular-nums">
                  <span>Jual hari ini {item.sold_today} · Rata 7H {formatAvgRate(item.avg_daily_sold_7d)}</span>
                  <button
                    type="button"
                    onClick={() => setStation('PLAN')}
                    className="font-semibold text-[#3A6B80] cursor-pointer"
                  >
                    Atur Bumper
                  </button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Serah Terima Freezer */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold text-[#2C3E50]">Serah terima freezer</h2>
          {recentReceipts.length > 0 && (
            <span className="text-xs text-[#556575] tabular-nums">{recentReceipts.length} gelombang</span>
          )}
        </div>

        {recentReceipts.length === 0 ? (
          <Card className="border border-[#EDE8DF] shadow-2xs">
            <CardContent className="p-5 text-center text-xs text-[#556575]">
              {isLoading ? 'Memuat data serah terima...' : 'Belum ada catatan serah terima.'}
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="hidden lg:block bg-white border border-[#EDE8DF] rounded-2xl overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF8F4] border-b border-[#EDE8DF] text-[#556575]">
                      <th className="py-2.5 px-4 font-medium">Waktu</th>
                      <th className="py-2.5 px-3 font-medium">Produk</th>
                      <th className="py-2.5 px-3 font-medium text-right">Jumlah</th>
                      <th className="py-2.5 px-3 font-medium text-center">Status</th>
                      <th className="py-2.5 px-3 font-medium">Petugas</th>
                      <th className="py-2.5 px-4 font-medium">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDE8DF]/70">
                    {recentReceipts.map((log) => (
                      <tr key={log.id} className="hover:bg-[#FAF8F4]/60 transition-colors">
                        <td className="py-2.5 px-4 tabular-nums text-[#556575] whitespace-nowrap">{formatReceiptTime(log.timestamp)}</td>
                        <td className="py-2.5 px-3 font-semibold text-[#2C3E50]">{log.product_name}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-[#2C3E50]">{log.qty} pack</td>
                        <td className="py-2.5 px-3 text-center">
                          <Badge variant={log.status === 'ACC' ? 'success' : 'warning'} size="sm">
                            {log.status === 'ACC' ? 'Acc POS' : 'Onhold'}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-[#2C3E50]">{log.operator_name || '-'}</td>
                        <td className="py-2.5 px-4 text-[#556575]">{log.notes || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
              {recentReceipts.map((log) => (
                <Card key={log.id} className="border border-[#EDE8DF] shadow-2xs">
                  <CardContent className="p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#2C3E50]">{log.product_name}</span>
                        <span className="font-semibold text-[#2C3E50] tabular-nums">{log.qty} pack</span>
                      </div>
                      <Badge variant={log.status === 'ACC' ? 'success' : 'warning'} size="sm">
                        {log.status === 'ACC' ? 'Acc POS' : 'Onhold'}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#556575]">
                      <span>{log.operator_name || '-'}</span>
                      <span className="tabular-nums">{formatReceiptTime(log.timestamp)}</span>
                    </div>
                    {log.notes && <p className="text-[11px] text-[#556575]">{log.notes}</p>}
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
