import { useState, useEffect, useCallback } from 'react'
import { useProduction1Store } from '../store/production1Store'
import { PlusIcon, MinusIcon, CheckIcon, AlertIcon } from './Icons'
import { Package, ChevronRight, Tag, RefreshCw, Store } from 'lucide-react'
import { Card, CardContent } from './ui/Card'
import { Badge } from './ui/Badge'
import { SegmentedControl } from './ui/SegmentedControl'
import { canAccess } from '../utils/rbac'
import { apiGet } from '../utils/api'
import ProductDiscountModal from './promotions/ProductDiscountModal'

const DEFAULT_PRODUCTS = [
  {
    id: 'FG_MIKA',
    name: 'Dimsum Mika',
    description: 'Dimsum kukus isi 50 pcs kemasan mika menggunakan kulit pangsit 9 cm.',
    spec: '50 Pcs / Mika',
    isDisplayActive: true
  },
  {
    id: 'FG_VAKUM',
    name: 'Dimsum Vakum',
    description: 'Dimsum beku isi 25 pcs kemasan vakum menggunakan kulit pangsit 7 cm.',
    spec: '25 Pcs / Pack',
    isDisplayActive: true
  },
  {
    id: 'FG_VAKUM_150',
    name: 'Dimsum Vakum 150',
    description: 'Dimsum beku isi 150 pcs kemasan vakum menggunakan kulit 7 cm.',
    spec: '150 Pcs / Pack',
    price: 120000,
    is_active: true,
    isDisplayActive: true
  }
]

export default function ProductsView({ embedded = false }) {
  const storeCatalog = useProduction1Store((s) => s.catalogProducts)
  const fetchCatalogProducts = useProduction1Store((s) => s.fetchCatalogProducts)
  const toggleCatalogProductDisplay = useProduction1Store((s) => s.toggleCatalogProductDisplay)
  const openProductEdit = useProduction1Store((s) => s.openProductEdit)
  const finishedGoodsLots = useProduction1Store((s) => s.finishedGoodsLots)
  const salesReceiptLogs = useProduction1Store((s) => s.salesReceiptLogs) || []
  const verifyStagedSalesReceipt = useProduction1Store((s) => s.verifyStagedSalesReceipt)
  const currentUser = useProduction1Store((s) => s.currentUser)
  const isDevMode = useProduction1Store((s) => s.isDevMode)

  const canViewWarehouseStock = canAccess('freezer_sales:view', currentUser, isDevMode)
  const canViewPrice = canAccess('freezer_sales:view_price', currentUser, isDevMode)
  const canEditPrice = canAccess('freezer_sales:edit_price', currentUser, isDevMode)

  const [selectedDiscountProduct, setSelectedDiscountProduct] = useState(null)
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState(false)

  // State Data Inventaris Real-Time dari Backend
  const [inventoryList, setInventoryList] = useState([])
  const [isLoadingSummary, setIsLoadingSummary] = useState(false)

  const fetchInventorySummary = useCallback(async () => {
    if (!canViewWarehouseStock) return
    try {
      setIsLoadingSummary(true)
      const res = await apiGet('/pos/inventory-summary', { silent: true })
      if (res && res.success && Array.isArray(res.data)) {
        setInventoryList(res.data)
      }
    } catch (err) {
      console.warn('Failed to load inventory summary in ProductsView:', err?.message)
    } finally {
      setIsLoadingSummary(false)
    }
  }, [canViewWarehouseStock])

  useEffect(() => {
    fetchCatalogProducts()
    fetchInventorySummary()
  }, [fetchCatalogProducts, fetchInventorySummary])

  const products = (storeCatalog && storeCatalog.length > 0) ? storeCatalog : DEFAULT_PRODUCTS

  // State Verifikasi Fisik Bertahap Toko
  const [selectedProductId, setSelectedProductId] = useState('FG_MIKA')
  const [waveQty, setWaveQty] = useState(0)
  const [verificationNotes, setVerificationNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Hitung Data Pembanding untuk produk terpilih
  const currentProductLots = finishedGoodsLots.filter((l) => l.type === selectedProductId)
  const alreadyAccLots = currentProductLots.filter(
    (l) => l.status === 'IN_SALES_STOCK' || l.status === 'IN_FREEZER_STORAGE'
  )
  const pendingLots = currentProductLots.filter(
    (l) => l.status === 'PACKED_VERIFIED' || l.status === 'READY_IN_ASSEMBLY_STATION' || l.status === 'IN_PACKING_STATION'
  )

  const selectedProdSummary = inventoryList.find((it) => it.product_id === selectedProductId)
  const stagedFromKitchenCount = selectedProdSummary ? selectedProdSummary.staged_from_kitchen : pendingLots.length
  const verifiedAccCount = selectedProdSummary ? selectedProdSummary.verified_sales_stock : alreadyAccLots.length
  const soldTodayCount = selectedProdSummary ? selectedProdSummary.sold_today : 0

  const totalAccAll = inventoryList.reduce((acc, it) => acc + (it.verified_sales_stock || 0), 0)
  const totalStagedAll = inventoryList.reduce((acc, it) => acc + (it.staged_from_kitchen || 0), 0)
  const totalSoldAll = inventoryList.reduce((acc, it) => acc + (it.sold_today || 0), 0)

  const [verifyError, setVerifyError] = useState('')
  const handleSubmitVerification = async (status) => {
    if (isSubmitting || waveQty <= 0) return
    setVerifyError('')
    if (status === 'ONHOLD' && !verificationNotes.trim()) {
      setVerifyError('Mohon cantumkan alasan atau catatan untuk status Onhold.')
      return
    }
    const prodName = products.find((p) => p.id === selectedProductId)?.name || selectedProductId
    const confirmMsg = status === 'ACC'
      ? `Masukkan ${waveQty} pack ${prodName} ke stok siap jual POS?`
      : `Tandai ${waveQty} pack ${prodName} sebagai Onhold (audit)?`
    if (typeof window !== 'undefined' && !window.confirm(confirmMsg)) {
      return
    }

    setIsSubmitting(true)
    try {
      const ok = await verifyStagedSalesReceipt({
        productId: selectedProductId,
        actualQty: waveQty,
        verificationStatus: status,
        notes: verificationNotes.trim()
      })
      if (ok) {
        setWaveQty(0)
        setVerificationNotes('')
        fetchInventorySummary()
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className={embedded ? 'space-y-3' : 'space-y-4 pb-4 md:pb-0'}>
      {canViewWarehouseStock && (
        <Card className="border border-[#EDE8DF] shadow-2xs">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#EDE8DF] pb-2">
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-[#216347]" />
                <span className="text-sm font-semibold text-[#2C3E50]">
                  Stok barang jadi (Gudang sales &amp; freezer)
                </span>
              </div>
              <button
                type="button"
                onClick={fetchInventorySummary}
                className="text-xs text-[#556575] hover:text-[#3A6B80] flex items-center gap-1 cursor-pointer transition-colors"
                title="Perbarui data stok inventaris"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingSummary ? 'animate-spin text-[#3A6B80]' : ''}`} />
                <span>Sinkron</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-[#FAF8F4] border border-[#EDE8DF] rounded-xl p-3 flex items-center justify-between sm:block">
                <div>
                  <span className="text-xs text-[#556575] font-medium flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#216347] shrink-0" aria-hidden="true" />
                    <span>Siap jual (ACC)</span>
                  </span>
                  <span className="text-[11px] text-[#556575] hidden sm:block mt-0.5">pack aktif di POS</span>
                </div>
                <span className="text-xl sm:text-2xl font-semibold text-[#216347] tabular-nums sm:mt-1 block">
                  {totalAccAll}
                </span>
              </div>

              <div className="bg-[#FAF8F4] border border-[#EDE8DF] rounded-xl p-3 flex items-center justify-between sm:block">
                <div>
                  <span className="text-xs text-[#556575] font-medium flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#8F6A16] shrink-0" aria-hidden="true" />
                    <span>Menunggu ACC</span>
                  </span>
                  <span className="text-[11px] text-[#556575] hidden sm:block mt-0.5">pack di kitchen</span>
                </div>
                <span className="text-xl sm:text-2xl font-semibold text-[#8F6A16] tabular-nums sm:mt-1 block">
                  {totalStagedAll}
                </span>
              </div>

              <div className="bg-[#FAF8F4] border border-[#EDE8DF] rounded-xl p-3 flex items-center justify-between sm:block">
                <div>
                  <span className="text-xs text-[#556575] font-medium flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#3A6B80] shrink-0" aria-hidden="true" />
                    <span>Terjual hari ini</span>
                  </span>
                  <span className="text-[11px] text-[#556575] hidden sm:block mt-0.5">pack di POS</span>
                </div>
                <span className="text-xl sm:text-2xl font-semibold text-[#3A6B80] tabular-nums sm:mt-1 block">
                  {totalSoldAll}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 2. GRID UTAMA PC: Kiri (Verifikasi) | Kanan (Riwayat Penerimaan & Katalog POS) */}
      <div className={!embedded && canViewWarehouseStock ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start' : 'space-y-3'}>
        {canViewWarehouseStock && (
          <div className={embedded ? '' : 'lg:col-span-5'}>

      {/* 2. PANEL UTAMA: VERIFIKASI FISIK PENJUALAN BERTAHAP (PENERIMAAN DARI DAPUR) */}
      <Card className="border border-[#EDE8DF] shadow-xs">
        <CardContent className="p-4 space-y-3.5">
          <div className="flex items-center justify-between border-b border-[#EDE8DF] pb-2.5">
            <div>
              <span className="text-xs font-bold text-[#2C3E50] block">
                Verifikasi Penerimaan Fisik dari Packing
              </span>
              <span className="text-[11px] text-[#6B7B8D] block">
                Stok POS baru bertambah setelah diverifikasi (ACC) oleh Bagian Sales di bawah ini
              </span>
            </div>
          </div>

          {/* Tab Pilihan Produk yang Diterima */}
          <SegmentedControl
            options={products.map((p) => ({
              value: p.id,
              label: p.name
            }))}
            value={selectedProductId}
            onChange={(val) => {
              setSelectedProductId(val)
              setWaveQty(0)
            }}
          />

          {/* Indikator Status Produk Terpilih */}
          <div className="grid grid-cols-3 gap-2 text-center bg-[#F5F1EB] border border-[#EDE8DF] rounded-2xl p-2.5">
            <div className="bg-white border border-[#EDE8DF] rounded-xl p-2 shadow-2xs">
              <span className="text-[11px] text-[#6B7B8D] block font-medium">Antrean Packing</span>
              <span className={`text-base font-bold block my-0.5 tabular-nums ${stagedFromKitchenCount > 0 ? 'text-[#A8862E]' : 'text-[#6B7B8D]'}`}>
                {stagedFromKitchenCount}
              </span>
              <span className="text-[10px] text-[#6B7B8D] block font-sans">pack</span>
            </div>

            <div className="bg-white border border-[#EDE8DF] rounded-xl p-2 shadow-2xs">
              <span className="text-[11px] text-[#2F7D5B] block font-medium">Sudah di-ACC</span>
              <span className="text-base font-bold text-[#2F7D5B] tabular-nums block my-0.5">
                {verifiedAccCount}
              </span>
              <span className="text-[10px] text-[#6B7B8D] block font-sans">pack siap jual</span>
            </div>

            <div className="bg-white border border-[#EDE8DF] rounded-xl p-2 shadow-2xs">
              <span className="text-[11px] text-[#3A6B80] block font-medium">Terjual di POS</span>
              <span className="text-base font-bold text-[#3A6B80] tabular-nums block my-0.5">
                {soldTodayCount}
              </span>
              <span className="text-[10px] text-[#6B7B8D] block font-sans">pack</span>
            </div>
          </div>

          {/* FORM INPUT KUANTITAS FISIK BERTAHAP */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#556575]">
                Jumlah fisik (pack)
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={waveQty <= 0}
                  onClick={() => setWaveQty((q) => Math.max(0, q - 1))}
                  className="w-10 h-10 rounded-lg border border-[#B7C3CE] bg-[#FAF8F4] hover:bg-[#EDE8DF] flex items-center justify-center text-[#2C3E50] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  aria-label="Kurangi 1"
                >
                  <MinusIcon className="w-4 h-4" />
                </button>

                <input
                  type="number"
                  min="0"
                  value={waveQty}
                  onChange={(e) => setWaveQty(Math.max(0, parseInt(e.target.value, 10) || 0))}
                  placeholder="0"
                  className="w-24 h-10 text-center font-semibold text-base tabular-nums border border-[#B7C3CE] rounded-lg bg-white text-[#2C3E50] focus:outline-none focus:border-[#4685ac]"
                />

                <button
                  type="button"
                  onClick={() => setWaveQty((q) => q + 1)}
                  className="w-10 h-10 rounded-lg border border-[#B7C3CE] bg-[#FAF8F4] hover:bg-[#EDE8DF] flex items-center justify-center text-[#2C3E50] cursor-pointer transition-colors"
                  aria-label="Tambah 1"
                >
                  <PlusIcon className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Preset Cepat Input Kuantitas */}
            <div className="grid grid-cols-4 gap-2 pt-0.5">
              {[10, 25, 50].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setWaveQty((q) => q + val)}
                  className="min-h-[48px] text-xs font-bold tabular-nums rounded-xl border-[1.5px] border-[#B7C3CE] bg-white hover:bg-[#F5F1EB] text-[#2C3E50] cursor-pointer active:scale-[0.98] transition-colors"
                >
                  +{val}
                </button>
              ))}
              <button
                type="button"
                disabled={stagedFromKitchenCount <= 0}
                onClick={() => setWaveQty(stagedFromKitchenCount)}
                className="min-h-[48px] text-xs font-semibold tabular-nums rounded-xl border-[1.5px] border-[#B7C3CE] bg-[#EDE8DF] hover:bg-[#E5DFD4] text-[#2C3E50] disabled:opacity-40 disabled:border-[#EDE8DF] cursor-pointer active:scale-[0.98] transition-colors truncate px-1"
                title={`Isi penuh ${stagedFromKitchenCount} pack`}
              >
                Penuh ({stagedFromKitchenCount})
              </button>
            </div>

            {/* Indikator Status Kesesuaian */}
            {waveQty > 0 && (
              <div
                className={`py-2 px-3 rounded-xl text-xs flex items-center justify-between border ${
                  waveQty === stagedFromKitchenCount
                    ? 'bg-[#EAF5EE] border-[#BCE3CF] text-[#2F7D5B]'
                    : waveQty < stagedFromKitchenCount
                    ? 'bg-[#EEF5F9] border-[#D1E4EF] text-[#3A6B80]'
                    : 'bg-[#FAF4E6] border-[#F3E5C1] text-[#A8862E]'
                }`}
              >
                <span className="font-medium">
                  {waveQty === stagedFromKitchenCount && 'Jumlah fisik sesuai'}
                  {waveQty < stagedFromKitchenCount && `Sisa ${stagedFromKitchenCount - waveQty} pack menyusul`}
                  {waveQty > stagedFromKitchenCount && `Lebih +${waveQty - stagedFromKitchenCount} pack`}
                </span>
                <span className="font-bold text-[11px]">
                  {waveQty === stagedFromKitchenCount ? 'Sesuai' : waveQty < stagedFromKitchenCount ? 'Parsial' : 'Selisih'}
                </span>
              </div>
            )}

            {/* Kolom Catatan */}
            <div className="space-y-1 pt-1">
              <label className="text-xs font-medium text-[#556575] block">
                Catatan opsional
              </label>
              <input
                type="text"
                value={verificationNotes}
                onChange={(e) => setVerificationNotes(e.target.value)}
                placeholder="Catatan jika ada"
                className="w-full h-10 text-xs border border-[#EDE8DF] rounded-lg px-3 bg-white text-[#2C3E50] placeholder-[#556575] focus:outline-none focus:border-[#4685ac]"
              />
            </div>

            {verifyError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {verifyError}
              </div>
            )}

            {/* DUA TOMBOL KEPUTUSAN UTAMA: ACC VS ONHOLD */}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                disabled={isSubmitting || waveQty <= 0}
                onClick={() => handleSubmitVerification('ACC')}
                className="min-h-[44px] h-11 rounded-xl font-semibold text-xs bg-[#4685ac] text-white hover:bg-[#3A6B80] disabled:bg-[#EDE8DF] disabled:text-[#556575] disabled:cursor-not-allowed flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <CheckIcon className="w-4 h-4 text-white" />
                <span>Acc & masuk POS</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting || waveQty <= 0}
                onClick={() => handleSubmitVerification('ONHOLD')}
                className="min-h-[44px] h-11 rounded-xl font-semibold text-xs bg-[#FFFBEB] border border-[#F3E5C1] text-[#8F6A16] hover:bg-[#FAF4E6] disabled:border-[#EDE8DF] disabled:bg-[#F5F1EB] disabled:text-[#556575] disabled:cursor-not-allowed flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <AlertIcon className="w-4 h-4 text-[#8F6A16]" />
                <span>Onhold (audit)</span>
              </button>
            </div>
          </div>
        </CardContent>
      </Card>
        </div>
      )}

      {/* Kolom Kanan: Riwayat Penerimaan & Katalog Produk */}
      <div className={!embedded && canViewWarehouseStock ? 'lg:col-span-7 space-y-4' : 'space-y-3'}>
        {canViewWarehouseStock && (
          <Card className="border border-[#EDE8DF] shadow-2xs">
            <CardContent className="p-4 space-y-2.5">
              <div className="flex items-center justify-between border-b border-[#EDE8DF] pb-2">
                <span className="text-sm font-semibold text-[#2C3E50]">
                  Riwayat penerimaan hari ini
                </span>
                <span className="text-xs font-medium text-[#556575] tabular-nums">
                  {salesReceiptLogs.length} gelombang
                </span>
              </div>

              {salesReceiptLogs.length === 0 ? (
                <div className="bg-[#FAF8F4] border border-[#EDE8DF] rounded-xl p-4 text-center text-xs text-[#556575]">
                  Belum ada penerimaan gelombang hari ini.
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {salesReceiptLogs.map((log) => (
                    <div
                      key={log.id}
                      className="bg-[#FAF8F4] border border-[#EDE8DF] rounded-xl p-3 text-xs flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[#2C3E50]">
                            {products.find((p) => p.id === log.productId)?.name ||
                              (log.productId === 'FG_MIKA'
                                ? 'Dimsum Mika'
                                : log.productId === 'FG_VAKUM_150'
                                ? 'Dimsum Vakum 150'
                                : 'Dimsum Vakum')}
                          </span>
                          <span className="font-semibold text-[#2C3E50] bg-white border border-[#EDE8DF] px-2 py-0.5 rounded-md text-[11px] tabular-nums">
                            {log.qty} pack
                          </span>
                          <Badge
                            variant={log.status === 'ACC' ? 'success' : 'warning'}
                            size="sm"
                          >
                            {log.status === 'ACC' ? 'Acc POS' : 'Onhold'}
                          </Badge>
                        </div>
                        {log.notes && (
                          <p className="text-[11px] text-[#556575] mt-0.5">
                            {log.notes}
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0 text-[11px] text-[#556575] tabular-nums">
                        <div>{log.time}</div>
                        <div className="text-[#2C3E50] font-medium font-sans">{log.operatorName}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      {/* LIST KATALOG PRODUK */}
      {embedded ? (
        <div className="space-y-3">
          {/* Tabel Operasional Desktop (lg+) */}
          <div className="hidden lg:block bg-white border border-[#EDE8DF] rounded-2xl shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#EDE8DF] bg-[#FAF8F4] text-[#556575] font-medium">
                    <th className="py-3 px-4">Produk</th>
                    {canViewPrice && <th className="py-3 px-4 text-right">Harga &amp; Diskon</th>}
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8DF]">
                  {products.map((product) => {
                    const isPriceEmpty = !product.price || product.price <= 0
                    const isProductActive = Boolean(product.is_active ?? product.isDisplayActive)

                    return (
                      <tr
                        key={product.id}
                        onClick={() => openProductEdit(product.id)}
                        className="hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#F5F1EB] border border-[#EDE8DF] shrink-0 flex items-center justify-center">
                              {product.thumbnail_url || product.image_url ? (
                                <img
                                  src={product.thumbnail_url || product.image_url}
                                  alt={product.name}
                                  loading="lazy"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Package className="w-5 h-5 text-[#8C9BA8] stroke-[1.5]" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-xs text-[#2C3E50] truncate">
                                {product.name}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                {product.spec && (
                                  <span className="text-[11px] text-[#556575]">{product.spec}</span>
                                )}
                                {product.stock_online != null && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[#EEF5F9] text-[#3A6B80] border border-[#CBDDE6] tabular-nums">
                                    Web: {product.stock_online} pack
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {canViewPrice && (
                          <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                            {!isPriceEmpty ? (
                              product.is_discount && (product.original_price || product.price) ? (
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {product.original_price && product.original_price > product.price && (
                                    <span className="text-[11px] text-[#556575] line-through">
                                      Rp {new Intl.NumberFormat('id-ID').format(product.original_price)}
                                    </span>
                                  )}
                                  <span className="font-semibold text-[#216347]">
                                    Rp {new Intl.NumberFormat('id-ID').format(product.price)}
                                  </span>
                                  {product.discount_percent > 0 && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-red-100 text-red-700">
                                      -{product.discount_percent}%
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="font-semibold text-[#2C3E50]">
                                  Rp {new Intl.NumberFormat('id-ID').format(product.price)}
                                </span>
                              )
                            ) : (
                              <span className="text-[#556575] font-normal">Belum ada harga</span>
                            )}
                          </td>
                        )}

                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            disabled={isPriceEmpty}
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleCatalogProductDisplay(product.id)
                            }}
                            title={isPriceEmpty ? 'Isi harga dulu untuk mengaktifkan' : 'Ubah status aktif produk'}
                            className={`h-8 min-w-[68px] px-3 rounded-full text-xs font-semibold transition-colors ${
                              isPriceEmpty
                                ? 'bg-[#EDE8DF] text-[#8C9BA8] cursor-not-allowed opacity-60'
                                : isProductActive
                                ? 'bg-[#E8F5E9] text-[#2E7D32] hover:bg-[#C8E6C9] cursor-pointer'
                                : 'bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer'
                            }`}
                          >
                            {isProductActive ? 'Aktif' : 'Nonaktif'}
                          </button>
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {canEditPrice && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setSelectedDiscountProduct(product)
                                  setIsDiscountModalOpen(true)
                                }}
                                className={`h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                                  product.is_discount
                                    ? 'bg-amber-100 hover:bg-amber-200 text-amber-800 border border-amber-200'
                                    : 'bg-[#FAF8F4] hover:bg-[#EDE8DF] text-[#556575] border border-[#EDE8DF]'
                                }`}
                              >
                                <Tag className="w-3.5 h-3.5" />
                                <span>{product.is_discount ? 'Edit Diskon' : 'Pasang Diskon'}</span>
                              </button>
                            )}
                            <ChevronRight className="w-4 h-4 text-[#8C9BA8]" aria-hidden="true" />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Kartu Ringkas Mobile (< lg) */}
          <div className="lg:hidden space-y-2.5">
            {products.map((product) => {
              const isPriceEmpty = !product.price || product.price <= 0
              const isProductActive = Boolean(product.is_active ?? product.isDisplayActive)

              return (
                <div
                  key={product.id}
                  onClick={() => openProductEdit(product.id)}
                  className="bg-white border border-[#EDE8DF] hover:border-[#D5CEBF] rounded-2xl p-3.5 shadow-2xs transition-colors cursor-pointer active:scale-[0.99] space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#F5F1EB] border border-[#EDE8DF] shrink-0 flex items-center justify-center">
                        {product.thumbnail_url || product.image_url ? (
                          <img
                            src={product.thumbnail_url || product.image_url}
                            alt={product.name}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-6 h-6 text-[#8C9BA8] stroke-[1.5]" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-[#1E293B] truncate">
                          {product.name}
                        </h3>
                        {product.spec && (
                          <span className="text-[11px] text-[#6B7B8D] block mt-0.5">
                            {product.spec}
                          </span>
                        )}
                        {canViewPrice && (
                          <div className="mt-1 flex items-center gap-1.5 flex-wrap tabular-nums">
                            {!isPriceEmpty ? (
                              product.is_discount && (product.original_price || product.price) ? (
                                <>
                                  <span className="text-xs font-semibold text-[#216347]">
                                    Rp {new Intl.NumberFormat('id-ID').format(product.price)}
                                  </span>
                                  {product.original_price && product.original_price > product.price && (
                                    <span className="text-[11px] text-[#556575] line-through">
                                      Rp {new Intl.NumberFormat('id-ID').format(product.original_price)}
                                    </span>
                                  )}
                                  {product.discount_percent > 0 && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-red-100 text-red-700">
                                      -{product.discount_percent}%
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-xs font-semibold text-[#1E293B]">
                                  Rp {new Intl.NumberFormat('id-ID').format(product.price)}
                                </span>
                              )
                            ) : (
                              <span className="text-xs text-[#556575]">Belum ada harga</span>
                            )}
                            {product.stock_online != null && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[#EEF5F9] text-[#3A6B80] border border-[#CBDDE6]">
                                Web: {product.stock_online} pack
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <ChevronRight className="w-4 h-4 text-[#8C9BA8] shrink-0" aria-hidden="true" />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-[#EDE8DF]">
                    {canEditPrice && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelectedDiscountProduct(product)
                          setIsDiscountModalOpen(true)
                        }}
                        className={`h-8 px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                          product.is_discount
                            ? 'bg-amber-100 hover:bg-amber-200 text-amber-800 border border-amber-200'
                            : 'bg-[#FAF8F4] hover:bg-[#EDE8DF] text-[#556575] border border-[#EDE8DF]'
                        }`}
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>{product.is_discount ? 'Edit Diskon' : 'Pasang Diskon'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isPriceEmpty}
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleCatalogProductDisplay(product.id)
                      }}
                      title={isPriceEmpty ? 'Isi harga dulu untuk mengaktifkan' : 'Ubah status aktif produk'}
                      className={`h-8 min-w-[68px] px-3 rounded-full text-xs font-semibold transition-colors ${
                        isPriceEmpty
                          ? 'bg-[#EDE8DF] text-[#8C9BA8] cursor-not-allowed opacity-60'
                          : isProductActive
                          ? 'bg-[#E8F5E9] text-[#2E7D32] hover:bg-[#C8E6C9] cursor-pointer'
                          : 'bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer'
                      }`}
                    >
                      {isProductActive ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
      <div className="space-y-2.5">
        {!canViewWarehouseStock ? (
          <div className="px-1">
            <h1 className="text-sm sm:text-base font-bold text-[#2C3E50] font-heading">
              Katalog Harga &amp; Diskon
            </h1>
            <p className="text-xs text-[#6B7B8D]">
              Pilih produk untuk ubah harga, foto, atau status jual.
            </p>
          </div>
        ) : (
          <span className="text-sm font-semibold text-[#2C3E50] block px-1">
            Katalog produk POS
          </span>
        )}

        <div className="space-y-2.5">
          {products.map((product) => {
            const isPriceEmpty = !product.price || product.price <= 0
            const isProductActive = Boolean(product.is_active ?? product.isDisplayActive)

            return (
              <div
                key={product.id}
                onClick={() => openProductEdit(product.id)}
                className="bg-white border border-[#EDE8DF] hover:border-[#D5CEBF] rounded-2xl p-4 shadow-2xs transition-colors cursor-pointer active:scale-[0.99] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {/* 1:1 Thumbnail Persegi (56-64px) */}
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-[#F5F1EB] border border-[#EDE8DF] shrink-0 flex items-center justify-center">
                    {product.thumbnail_url || product.image_url ? (
                      <img
                        src={product.thumbnail_url || product.image_url}
                        alt={product.name}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-6 h-6 text-[#8C9BA8] stroke-[1.5]" />
                    )}
                  </div>

                  {/* Kolom Teks Tengah */}
                  <div className="min-w-0">
                    {/* Baris 1: Nama Produk (teks tebal, max 2 baris) */}
                    <h3 className="font-bold text-xs sm:text-sm text-[#1E293B] line-clamp-2 leading-snug break-words">
                      {product.name}
                    </h3>

                    {/* Baris 2: Spec / Isi per kemasan (warna muted) */}
                    {product.spec && (
                      <span className="text-[11px] text-[#6B7B8D] block mt-0.5">
                        {product.spec}
                      </span>
                    )}

                    {/* Baris 3: Harga Rupiah (Hanya jika pengguna berizin 'Lihat Harga') */}
                    {canViewPrice && (
                      <div className="mt-1 flex items-center gap-2 flex-wrap">
                        {!isPriceEmpty ? (
                          <>
                            {product.is_discount && (product.original_price || product.price) ? (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs sm:text-sm font-semibold text-[#216347] tabular-nums">
                                  Rp {new Intl.NumberFormat('id-ID').format(product.price)}
                                </span>
                                {product.original_price && product.original_price > product.price && (
                                  <span className="text-[11px] text-[#556575] line-through tabular-nums">
                                    Rp {new Intl.NumberFormat('id-ID').format(product.original_price)}
                                  </span>
                                )}
                                {product.discount_percent > 0 && (
                                  <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-red-100 text-red-700 tabular-nums">
                                    -{product.discount_percent}%
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs sm:text-sm font-semibold text-[#1E293B] tabular-nums">
                                Rp {new Intl.NumberFormat('id-ID').format(product.price)}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-[#556575] font-normal">
                            Belum ada harga
                          </span>
                        )}

                        {/* Online Stock Badge */}
                        {product.stock_online != null && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#EEF5F9] text-[#3A6B80] border border-[#CBDDE6]">
                            Web: {product.stock_online} pack
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Kanan: Tombol Diskon + Switch Status Display + Chevron Kecil */}
                <div className="flex items-center justify-end gap-2 shrink-0">
                  {/* Tombol Pasang / Edit Diskon (TUGAS 1.3) */}
                  {canEditPrice && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedDiscountProduct(product)
                        setIsDiscountModalOpen(true)
                      }}
                      className={`h-8 px-2.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                        product.is_discount
                          ? 'bg-amber-100 hover:bg-amber-200 text-amber-800 border border-amber-200'
                          : 'bg-[#F5F1EB] hover:bg-[#EDE8DF] text-[#556575] border border-[#EDE8DF]'
                      }`}
                    >
                      <Tag className="w-3.5 h-3.5" />
                      <span>{product.is_discount ? 'Edit Diskon' : 'Pasang Diskon'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isPriceEmpty}
                    onClick={(e) => {
                      e.stopPropagation()
                      toggleCatalogProductDisplay(product.id)
                    }}
                    title={isPriceEmpty ? 'Isi harga dulu untuk mengaktifkan' : 'Ubah status aktif produk'}
                    className={`min-h-[44px] min-w-[64px] px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                      isPriceEmpty
                        ? 'bg-[#EDE8DF] text-[#8C9BA8] cursor-not-allowed opacity-60'
                        : isProductActive
                        ? 'bg-[#E8F5E9] text-[#2E7D32] hover:bg-[#C8E6C9] cursor-pointer'
                        : 'bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer'
                    }`}
                  >
                    {isProductActive ? 'Aktif' : 'Nonaktif'}
                  </button>

                  <ChevronRight className="w-4 h-4 text-[#8C9BA8]" />
                </div>
              </div>
            )
          })}
        </div>
        </div>
      )}
      </div>
      </div>

      {/* Modal Pasang/Edit Diskon (TUGAS 1.3) */}
      <ProductDiscountModal
        isOpen={isDiscountModalOpen}
        onClose={() => {
          setIsDiscountModalOpen(false)
          setSelectedDiscountProduct(null)
        }}
        product={selectedDiscountProduct}
        onUpdated={fetchCatalogProducts}
      />
    </div>
  )
}
