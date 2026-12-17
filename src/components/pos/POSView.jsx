import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  Plus,
  Minus,
  Trash2,
  Check,
  Clock,
  AlertCircle,
  Banknote,
  QrCode,
  Building,
  RotateCcw,
  Volume2,
  VolumeX,
  Copy,
  CheckCheck,
  Search,
  RefreshCw,
  FileSpreadsheet,
  LayoutGrid,
  List,
  ShoppingBag,
  Scan,
  Package,
  User,
  Filter,
  X
} from 'lucide-react'
import { useProduction1Store } from '../../store/production1Store'
import { apiGet, apiPost } from '../../utils/api'
import { canAccess } from '../../utils/rbac'
import { downloadExcelXml } from '../../utils/excelExport'
import { playSuccessBeep, playErrorBeep, playOrderCompleteChime } from '../../utils/soundFx'
import POSNewOjolOrderModal from './POSNewOjolOrderModal'
import POSOrderFulfillmentModal from './POSOrderFulfillmentModal'
import POSThermalReceiptModal from './POSThermalReceiptModal'
import POSQrisModal from './POSQrisModal'
import POSPostPaymentScanModal from './POSPostPaymentScanModal'
import { getChannelTheme } from './channelThemes'
import { Modal } from '../ui/Modal'

function formatRupiah(val) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(val || 0)
}

function formatExcelDate(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })
}

const CHANNEL_EXPORT_LABELS = {
  OFFLINE: 'Kasir Toko',
  SHOPEEFOOD: 'ShopeeFood',
  GRABFOOD: 'GrabFood',
  GOFOOD: 'GoFood',
  WEBSITE: 'Website'
}

const PAYMENT_EXPORT_LABELS = {
  CASH: 'Tunai',
  QRIS: 'QRIS',
  TRANSFER: 'Transfer Bank',
  EXTERNAL_PAID: 'Aplikasi Ojol/Web',
  UNPAID: 'Belum Dibayar'
}

function formatChannelLabel(channel) {
  return CHANNEL_EXPORT_LABELS[(channel || '').toUpperCase()] || channel || '-'
}

function formatPaymentLabel(method) {
  return PAYMENT_EXPORT_LABELS[(method || '').toUpperCase()] || method || '-'
}

function formatOrderTimeOnly(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit'
  }) + ' WIB'
}

function renderVerticalOrderItems(orderItemsList, totalItems, keyPrefix, specByProductId = {}) {
  if (!orderItemsList || orderItemsList.length === 0) {
    return (
      <span className="text-xs font-semibold text-[#2C3E50] block">
        {totalItems} pack
      </span>
    )
  }
  return (
    <ul className="space-y-1 md:max-w-xs">
      {orderItemsList.map((it, idx) => {
        const itemSpec = it.spec || specByProductId[it.product_id]
        return (
          <li
            key={`${keyPrefix}-${it.product_id || idx}`}
            className="flex items-baseline justify-between gap-2 text-xs sm:text-[13px]"
          >
            <div className="min-w-0 truncate">
              <span className="font-semibold text-[#2C3E50]">
                {it.product_name}
              </span>
              {itemSpec && (
                <span className="text-[11px] font-normal text-[#6B7B8D] ml-1.5">
                  ({itemSpec})
                </span>
              )}
            </div>
            <span className="font-mono font-bold text-[#3A6B80] tabular-nums shrink-0">
              ×{it.qty_ordered}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function renderViewModeToggle(viewMode, setViewMode) {
  return (
    <div className="hidden md:inline-flex items-center bg-white border border-[#EDE8DF] rounded-xl p-1 gap-1 shadow-2xs shrink-0">
      <button
        type="button"
        onClick={() => setViewMode('LIST')}
        aria-label="Tampilan list"
        aria-pressed={viewMode === 'LIST'}
        className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
          viewMode === 'LIST'
            ? 'bg-[#2C3E50] text-white'
            : 'text-[#6B7B8D] hover:text-[#2C3E50] hover:bg-[#F5F1EB]'
        }`}
      >
        <List className="w-3.5 h-3.5" aria-hidden="true" />
        <span>List</span>
      </button>
      <button
        type="button"
        onClick={() => setViewMode('GRID')}
        aria-label="Tampilan grid"
        aria-pressed={viewMode === 'GRID'}
        className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
          viewMode === 'GRID'
            ? 'bg-[#2C3E50] text-white'
            : 'text-[#6B7B8D] hover:text-[#2C3E50] hover:bg-[#F5F1EB]'
        }`}
      >
        <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Grid</span>
      </button>
    </div>
  )
}

function toLocalDateKey(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function groupOrdersByDate(orders = []) {
  const now = new Date()
  const todayKey = toLocalDateKey(now)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const yesterdayKey = toLocalDateKey(yesterday)

  const groups = []
  const groupMap = new Map()

  orders.forEach((ord) => {
    const raw = ord.completed_at || ord.created_at
    const d = raw ? new Date(raw) : null
    const validDate = d && !Number.isNaN(d.getTime())
    const key = validDate ? toLocalDateKey(d) : 'unknown'

    if (!groupMap.has(key)) {
      let label = 'Tanggal Lainnya'
      if (validDate) {
        if (key === todayKey) {
          label = 'Hari Ini'
        } else if (key === yesterdayKey) {
          label = 'Kemarin'
        } else {
          label = d.toLocaleDateString('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric'
          })
        }
      }
      const group = { key, label, orders: [] }
      groupMap.set(key, group)
      groups.push(group)
    }
    groupMap.get(key).orders.push(ord)
  })

  return groups
}

export default function POSView() {
  const storeCatalog = useProduction1Store((s) => s.catalogProducts)
  const fetchCatalogProducts = useProduction1Store((s) => s.fetchCatalogProducts)
  const activeProd2Tab = useProduction1Store((s) => s.activeProd2Tab)
  const pendingQueueChannelFilter = useProduction1Store((s) => s.pendingQueueChannelFilter)
  const setPendingQueueChannelFilter = useProduction1Store((s) => s.setPendingQueueChannelFilter)
  const currentUser = useProduction1Store((s) => s.currentUser)
  const isDevMode = useProduction1Store((s) => s.isDevMode)
  const canViewRevenue = canAccess('pos:view_revenue', currentUser, isDevMode)

  const activeTab =
    activeProd2Tab === 'POS_QUEUE'
      ? 'QUEUE'
      : activeProd2Tab === 'POS_RECAP'
        ? 'HISTORY'
        : 'DIRECT'

  // 2. State Kasir Indomaret (Speed-First)
  const [cartItems, setCartItems] = useState([])
  const [paymentMethod, setPaymentMethod] = useState('CASH') // CASH | QRIS | TRANSFER
  const [customPaid, setCustomPaid] = useState(null)
  const [customerName, setCustomerName] = useState('Walk-in')
  const [scanAlert, setScanAlert] = useState(null)
  const [isSubmittingCheckout, setIsSubmittingCheckout] = useState(false)
  const [isAudioEnabled, setIsAudioEnabled] = useState(true)
  const [copiedBank, setCopiedBank] = useState(null)

  // 2.B State Pembayaran Toko (PNG QRIS, Daftar Rekening, Alamat & No. Telp Struk)
  const [isQrisModalOpen, setIsQrisModalOpen] = useState(false)
  const [paymentSettings, setPaymentSettings] = useState({
    qris_image_url: null,
    bank_accounts: [],
    store_address: '',
    store_phone: ''
  })

  // 2.C State Scan Out Kemasan Fisik Setelah Pembayaran (Opsi A)
  const [isPostScanModalOpen, setIsPostScanModalOpen] = useState(false)
  const [pendingPaidOrderInfo, setPendingPaidOrderInfo] = useState(null)

  // Struk Modal
  const [lastCompletedOrder, setLastCompletedOrder] = useState(null)
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false)

  // 3. Antrean Multi-Channel State
  const [ordersQueue, setOrdersQueue] = useState([])
  const [isLoadingQueue, setIsLoadingQueue] = useState(false)
  const [isNewOjolModalOpen, setIsNewOjolModalOpen] = useState(false)
  const [fulfillingOrder, setFulfillingOrder] = useState(null)
  const [queueChannelFilter, setQueueChannelFilter] = useState('ALL') // ALL | SHOPEEFOOD | GRABFOOD | GOFOOD | WEBSITE
  const [queueViewMode, setQueueViewMode] = useState('LIST') // 'LIST' | 'GRID'

  // 4. Riwayat State
  const [dailySummary, setDailySummary] = useState(null)
  const [completedOrders, setCompletedOrders] = useState([])
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [searchHistory, setSearchHistory] = useState('')
  const [historyViewMode, setHistoryViewMode] = useState('LIST') // 'LIST' | 'GRID'
  const [isHistoryFilterOpen, setIsHistoryFilterOpen] = useState(false)
  const [historyDateFilter, setHistoryDateFilter] = useState('ALL')
  const [historyCustomDate, setHistoryCustomDate] = useState('')
  const [historyRangeStart, setHistoryRangeStart] = useState('')
  const [historyRangeEnd, setHistoryRangeEnd] = useState('')
  const [historyChannelFilter, setHistoryChannelFilter] = useState('ALL')
  const [historyPaymentFilter, setHistoryPaymentFilter] = useState('ALL')

  // 5. Real-time Inventory Stock (Hasil Verifikasi ACC Sales)
  const [inventoryStock, setInventoryStock] = useState({})
  const [isLoadingStock, setIsLoadingStock] = useState(false)

  const fetchInventoryStock = async () => {
    try {
      setIsLoadingStock(true)
      const res = await apiGet('/pos/inventory-summary', { silent: true })
      if (res && res.success && Array.isArray(res.data)) {
        const stockMap = {}
        res.data.forEach((item) => {
          stockMap[item.product_id] = item
        })
        setInventoryStock(stockMap)
      }
    } catch (err) {
      console.warn('Failed to load inventory summary:', err?.message)
    } finally {
      setIsLoadingStock(false)
    }
  }

  const fetchPaymentSettings = async () => {
    try {
      const res = await apiGet('/pos/payment-settings', { silent: true })
      if (res) {
        setPaymentSettings({
          qris_image_url: res.qris_image_url || null,
          bank_accounts: Array.isArray(res.bank_accounts) ? res.bank_accounts : [],
          store_address: res.store_address || '',
          store_phone: res.store_phone || ''
        })
      }
    } catch (err) {
      console.warn('Failed to load payment settings:', err?.message)
    }
  }

  useEffect(() => {
    fetchCatalogProducts()
    fetchInventoryStock()
    fetchPaymentSettings()
  }, [fetchCatalogProducts])

  useEffect(() => {
    if (activeTab === 'DIRECT') {
      fetchInventoryStock()
      fetchPaymentSettings()
    }
  }, [activeTab, cartItems.length])

  // Tutup otomatis notifikasi sukses/info agar tidak menumpuk lama di bawah kolom scan
  useEffect(() => {
    if (!scanAlert || scanAlert.type === 'error') return
    const timer = setTimeout(() => setScanAlert(null), 2800)
    return () => clearTimeout(timer)
  }, [scanAlert])

  const products = (storeCatalog && storeCatalog.length > 0)
    ? storeCatalog.filter((p) => Boolean(p.is_active ?? p.isDisplayActive))
    : [
        { id: 'FG_MIKA', name: 'Dimsum Mika', price: 45000, spec: '50 Pcs / Mika' },
        { id: 'FG_VAKUM', name: 'Dimsum Vakum', price: 50000, spec: '25 Pcs / Pack' },
        { id: 'FG_VAKUM_150', name: 'Dimsum Vakum 150', price: 120000, spec: '150 Pcs / Pack' }
      ]

  const productSpecById = (storeCatalog && storeCatalog.length > 0 ? storeCatalog : products).reduce((acc, p) => {
    if (p.id && p.spec) acc[p.id] = p.spec
    return acc
  }, { FG_MIKA: '50 Pcs / Mika', FG_VAKUM: '25 Pcs / Pack', FG_VAKUM_150: '150 Pcs / Pack' })

  // Perhitungan Kasir
  const totalAmount = cartItems.reduce((acc, it) => acc + ((it.price || 0) * (it.qty || 1)), 0)
  const totalItems = cartItems.reduce((acc, it) => acc + (it.qty || 1), 0)
  const totalScannedLots = cartItems.reduce((acc, it) => acc + ((it.scanned_lots && it.scanned_lots.length) || 0), 0)
  const amountPaid = customPaid !== null ? customPaid : totalAmount
  const change = Math.max(0, (amountPaid || 0) - totalAmount)
  const isUnderpaid = paymentMethod === 'CASH' && (amountPaid || 0) < totalAmount

  // Load Data Antrean Pesanan
  const fetchOrdersQueue = async () => {
    try {
      setIsLoadingQueue(true)
      const data = await apiGet('/pos/orders?status=PENDING_SCAN')
      setOrdersQueue(data || [])
      window.dispatchEvent(new Event('mdi:pos-orders-updated'))
    } catch (err) {
      console.error('Failed to load queue:', err)
    } finally {
      setIsLoadingQueue(false)
    }
  }

  useEffect(() => {
    if (activeTab === 'QUEUE' && pendingQueueChannelFilter) {
      setQueueChannelFilter(pendingQueueChannelFilter)
      setPendingQueueChannelFilter(null)
      fetchOrdersQueue()
    }
  }, [activeTab, pendingQueueChannelFilter, setPendingQueueChannelFilter])

  // Load Riwayat & Daily Summary
  useEffect(() => {
    let isMounted = true

    if (activeTab === 'QUEUE') {
      apiGet('/pos/orders?status=PENDING_SCAN')
        .then((data) => {
          if (isMounted) setOrdersQueue(data || [])
        })
        .catch((err) => console.error('Failed to load queue:', err))
        .finally(() => {
          if (isMounted) setIsLoadingQueue(false)
        })
    } else if (activeTab === 'HISTORY') {
      Promise.all([
        apiGet('/pos/daily-summary'),
        apiGet('/pos/orders?status=COMPLETED&limit=100')
      ])
        .then(([sum, orders]) => {
          if (isMounted) {
            setDailySummary(sum)
            setCompletedOrders(orders || [])
          }
        })
        .catch((err) => console.error('Failed to load history:', err))
        .finally(() => {
          if (isMounted) setIsLoadingHistory(false)
        })
    }

    return () => {
      isMounted = false
    }
  }, [activeTab])

  // Tambah Produk dari Katalog (QR kemasan discan di modal saat checkout)
  const handleAddProduct = (prod) => {
    // Anti-Overselling Guard: Cek stok fisik hasil ACC verifikasi Sales
    const stockInfo = inventoryStock[prod.id]
    const verifiedStock = stockInfo ? (stockInfo.verified_sales_stock ?? 0) : 0
    const existingIndex = cartItems.findIndex((it) => it.product_id === prod.id)
    const currentQtyInCart = existingIndex >= 0 ? cartItems[existingIndex].qty : 0

    if (stockInfo && (currentQtyInCart + 1 > verifiedStock)) {
      if (isAudioEnabled) playErrorBeep()
      setScanAlert({
        type: 'error',
        text: verifiedStock <= 0
          ? `Stok ${prod.name} habis.`
          : `Stok ${prod.name} tersisa ${verifiedStock} pack.`
      })
      return
    }

    if (isAudioEnabled) playSuccessBeep()
    setCartItems((prev) => {
      if (existingIndex >= 0) {
        const updated = [...prev]
        const current = updated[existingIndex]
        updated[existingIndex] = {
          ...current,
          qty: current.qty + 1
        }
        return updated
      } else {
        return [
          ...prev,
          {
            product_id: prod.id,
            product_name: prod.name,
            price: prod.price || 0,
            spec: prod.spec || '',
            qty: 1,
            scanned_lots: []
          }
        ]
      }
    })
  }

  // Ubah Jumlah Qty Produk (+ / -)
  const handleUpdateQty = (productId, newQty) => {
    const stockInfo = inventoryStock[productId]
    const verifiedStock = stockInfo ? (stockInfo.verified_sales_stock ?? 0) : 0

    if (stockInfo && newQty > verifiedStock) {
      if (isAudioEnabled) playErrorBeep()
      setScanAlert({
        type: 'error',
        text: `Stok maksimal hanya ${verifiedStock} pack.`
      })
      return
    }

    setCartItems((prev) => {
      if (newQty <= 0) {
        if (isAudioEnabled) playErrorBeep()
        return prev.filter((it) => it.product_id !== productId)
      }
      return prev.map((it) => {
        if (it.product_id !== productId) return it
        const trimmedLots = it.scanned_lots ? it.scanned_lots.slice(0, newQty) : []
        return {
          ...it,
          qty: newQty,
          scanned_lots: trimmedLots
        }
      })
    })
  }

  // Hapus Satu Jenis Produk dari Keranjang
  const handleRemoveProduct = (productId) => {
    if (isAudioEnabled) playErrorBeep()
    setCartItems((prev) => prev.filter((it) => it.product_id !== productId))
  }

  const handleResetStruk = () => {
    setCartItems([])
    setCustomPaid(null)
    setScanAlert(null)
    setIsQrisModalOpen(false)
    setIsPostScanModalOpen(false)
    setPendingPaidOrderInfo(null)
  }

  // Selesaikan Penjualan Kasir Langsung
  const handleCompleteSale = async (overrideMethod, overridePaymentRef) => {
    if (cartItems.length === 0) return
    const method = overrideMethod || paymentMethod
    if (method === 'CASH' && isUnderpaid) {
      setScanAlert({ type: 'error', text: 'Nominal pembayaran kurang' })
      return
    }

    setIsSubmittingCheckout(true)
    try {
      const items = cartItems.map((it) => ({
        product_id: it.product_id,
        product_name: it.product_name,
        price: it.price || 0,
        qty: it.qty || 1
      }))

      const scanned_lots = cartItems.flatMap((it) =>
        (it.scanned_lots || []).map((code) => ({
          lot_qr_code: code,
          product_id: it.product_id,
          product_name: it.product_name
        }))
      )

      const finalAmountPaid = method === 'CASH' ? amountPaid : totalAmount
      const paymentRef = overridePaymentRef || null

      const res = await apiPost('/pos/orders/direct', {
        customer_name: customerName.trim() || 'Walk-in',
        payment_method: method,
        amount_paid: finalAmountPaid,
        payment_ref: paymentRef,
        items,
        scanned_lots
      })

      if (isAudioEnabled) playOrderCompleteChime()

      setLastCompletedOrder({
        order_no: res.order?.order_no || 'ORD-NEW',
        channel: 'OFFLINE',
        customer_name: customerName.trim() || 'Walk-in',
        items: items.map((it) => ({
          ...it,
          spec: productSpecById[it.product_id]
        })),
        scanned_lots,
        total_items: totalItems,
        total_amount: totalAmount,
        amount_paid: finalAmountPaid,
        payment_method: method,
        cashier_name: currentUser?.full_name || currentUser?.username || 'Kasir',
        completed_at: res.order?.completed_at || new Date().toISOString()
      })
      setIsReceiptModalOpen(true)

      handleResetStruk()
      fetchInventoryStock()
      setScanAlert({
        type: 'success',
        text: 'Transaksi selesai'
      })
    } catch (err) {
      if (isAudioEnabled) playErrorBeep()
      setScanAlert({
        type: 'error',
        text: err?.message || 'Gagal menyimpan transaksi'
      })
    } finally {
      setIsSubmittingCheckout(false)
    }
  }

  // Mulai Checkout: Scan Kemasan Fisik dulu agar stok & tagihan akurat sebelum bayar/cetak
  const handleStartCheckout = () => {
    if (cartItems.length === 0) return
    if (paymentMethod === 'CASH' && isUnderpaid) {
      setScanAlert({ type: 'error', text: 'Nominal pembayaran kurang' })
      return
    }

    if (totalScannedLots >= totalItems && totalItems > 0) {
      if (paymentMethod === 'QRIS') {
        setIsQrisModalOpen(true)
      } else {
        handleCompleteSale()
      }
      return
    }

    setPendingPaidOrderInfo({
      method: paymentMethod,
      customerName: customerName.trim() || 'Walk-in'
    })
    setIsPostScanModalOpen(true)
  }

  // Simpan Pesanan ke Antrean beserta lot QR yang sudah sempat discan
  const handleSavePaidOrderToQueue = async () => {
    if (!pendingPaidOrderInfo || cartItems.length === 0) return
    setIsSubmittingCheckout(true)
    try {
      const items = cartItems.map((it) => ({
        product_id: it.product_id,
        product_name: it.product_name,
        price: it.price || 0,
        qty: it.qty || 1
      }))

      const scanned_lots = cartItems.flatMap((it) =>
        (it.scanned_lots || []).map((code) => ({
          lot_qr_code: code,
          product_id: it.product_id,
          product_name: it.product_name
        }))
      )

      const isQrisPending = pendingPaidOrderInfo.method === 'QRIS'
      const orderNo = `OFF-${new Date().getTime().toString().slice(-6)}`
      await apiPost('/pos/orders', {
        order_no: orderNo,
        channel: 'OFFLINE',
        customer_name: pendingPaidOrderInfo.customerName || 'Walk-in',
        payment_method: isQrisPending ? 'UNPAID' : (pendingPaidOrderInfo.method || 'CASH'),
        amount_paid: isQrisPending ? 0 : totalAmount,
        items,
        scanned_lots,
        notes: isQrisPending
          ? 'Menunggu scan sisa kemasan & pembayaran QRIS di antrean.'
          : `Pembayaran ${pendingPaidOrderInfo.method}. Menunggu scan sisa kemasan di antrean.`
      })

      if (isAudioEnabled) playSuccessBeep()
      setIsPostScanModalOpen(false)
      handleResetStruk()
      fetchOrdersQueue()
      fetchInventoryStock()
      setScanAlert({
        type: 'success',
        text: `Pesanan #${orderNo} disimpan ke Antrean (${scanned_lots.length}/${totalItems} pack terscan)`
      })
    } catch (err) {
      if (isAudioEnabled) playErrorBeep()
      setScanAlert({
        type: 'error',
        text: err?.message || 'Gagal menyimpan ke antrean'
      })
    } finally {
      setIsSubmittingCheckout(false)
    }
  }


  // ==========================================
  // HANDLERS ANTREAN OJOL & WEB
  // ==========================================

  const handleCreateOjolOrder = async (orderData) => {
    await apiPost('/pos/orders', orderData)
    if (isAudioEnabled) playSuccessBeep()
    setIsNewOjolModalOpen(false)
    fetchOrdersQueue()
    fetchInventoryStock()
  }

  const handleCopyBank = (text, key) => {
    navigator.clipboard.writeText(text)
    setCopiedBank(key)
    setTimeout(() => setCopiedBank(null), 2000)
  }

  const filteredQueueOrders = ordersQueue.filter((ord) => {
    if (queueChannelFilter === 'ALL') return true
    return ord.channel === queueChannelFilter
  })

  const isHistoryFilterActive =
    historyDateFilter !== 'ALL' ||
    historyChannelFilter !== 'ALL' ||
    historyPaymentFilter !== 'ALL'

  const handleResetHistoryFilter = () => {
    setHistoryDateFilter('ALL')
    setHistoryCustomDate('')
    setHistoryRangeStart('')
    setHistoryRangeEnd('')
    setHistoryChannelFilter('ALL')
    setHistoryPaymentFilter('ALL')
  }

  const filteredHistoryOrders = completedOrders.filter((ord) => {
    // 1. Filter Tanggal
    if (historyDateFilter !== 'ALL') {
      const rawDate = ord.completed_at || ord.created_at
      const d = rawDate ? new Date(rawDate) : null
      if (!d || Number.isNaN(d.getTime())) return false
      const ordKey = toLocalDateKey(d)
      const now = new Date()
      const todayKey = toLocalDateKey(now)
      const yesterday = new Date(now)
      yesterday.setDate(now.getDate() - 1)
      const yesterdayKey = toLocalDateKey(yesterday)

      if (historyDateFilter === 'TODAY' && ordKey !== todayKey) return false
      if (historyDateFilter === 'YESTERDAY' && ordKey !== yesterdayKey) return false
      if (historyDateFilter === 'LAST_7_DAYS') {
        const sevenDaysAgo = new Date(now)
        sevenDaysAgo.setHours(0, 0, 0, 0)
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6)
        if (d < sevenDaysAgo) return false
      }
      if (historyDateFilter === 'CUSTOM' && historyCustomDate && ordKey !== historyCustomDate) {
        return false
      }
      if (historyDateFilter === 'RANGE') {
        if (historyRangeStart && ordKey < historyRangeStart) return false
        if (historyRangeEnd && ordKey > historyRangeEnd) return false
      }
    }

    // 2. Filter Channel
    if (historyChannelFilter !== 'ALL' && (ord.channel || '').toUpperCase() !== historyChannelFilter) {
      return false
    }

    // 3. Filter Metode Pembayaran
    if (historyPaymentFilter !== 'ALL' && (ord.payment_method || '').toUpperCase() !== historyPaymentFilter) {
      return false
    }

    // 4. Filter Kata Kunci Pencarian
    if (!searchHistory.trim()) return true
    const q = searchHistory.toLowerCase()
    const itemsText = (ord.items || [])
      .map((it) => `${it.product_name} ${it.spec || productSpecById[it.product_id] || ''}`)
      .join(' ')
      .toLowerCase()
    return (
      (ord.order_no || '').toLowerCase().includes(q) ||
      (ord.customer_name || '').toLowerCase().includes(q) ||
      (ord.channel || '').toLowerCase().includes(q) ||
      (ord.payment_method || '').toLowerCase().includes(q) ||
      (ord.cashier_name || '').toLowerCase().includes(q) ||
      itemsText.includes(q)
    )
  })

  const buildHistoryFilterSummary = () => {
    const parts = []
    if (historyDateFilter === 'TODAY') parts.push('Tanggal: Hari Ini')
    else if (historyDateFilter === 'YESTERDAY') parts.push('Tanggal: Kemarin')
    else if (historyDateFilter === 'LAST_7_DAYS') parts.push('Tanggal: 7 Hari Terakhir')
    else if (historyDateFilter === 'CUSTOM' && historyCustomDate) parts.push(`Tanggal: ${historyCustomDate}`)
    else if (historyDateFilter === 'RANGE' && (historyRangeStart || historyRangeEnd)) {
      parts.push(`Tanggal: ${historyRangeStart || '...'} s/d ${historyRangeEnd || '...'}`)
    }
    if (historyChannelFilter !== 'ALL') parts.push(`Saluran: ${formatChannelLabel(historyChannelFilter)}`)
    if (historyPaymentFilter !== 'ALL') parts.push(`Metode: ${formatPaymentLabel(historyPaymentFilter)}`)
    if (searchHistory.trim()) parts.push(`Pencarian: "${searchHistory.trim()}"`)
    return parts.length > 0 ? parts.join(' | ') : 'Semua Transaksi'
  }

  const handleExportHistoryExcel = () => {
    if (filteredHistoryOrders.length === 0) return
    const now = new Date()
    const todayStr = toLocalDateKey(now)
    const rows = filteredHistoryOrders.map((ord, idx) => {
      const ts = ord.completed_at || ord.created_at
      const customerLabel =
        !ord.customer_name || ord.customer_name === 'Walk-in'
          ? 'Umum (Walk-in)'
          : ord.customer_name
      const productLines = (ord.items || []).map((it) => {
        const s = it.spec || productSpecById[it.product_id]
        return `${it.product_name}${s ? ` (${s})` : ''} x ${it.qty_ordered}`
      })

      return {
        no: idx + 1,
        order_date: formatExcelDate(ts),
        order_time: formatOrderTimeOnly(ts),
        order_no: ord.order_no || '-',
        customer_name: customerLabel,
        channel_label: formatChannelLabel(ord.channel),
        items_summary: productLines.length > 0 ? productLines.join('\n') : `${ord.total_items || 0} pack`,
        total_items: Number(ord.total_items) || 0,
        payment_label: formatPaymentLabel(ord.payment_method),
        total_amount: Number(ord.total_amount) || 0,
        cashier_name: ord.cashier_name || 'Kasir'
      }
    })

    downloadExcelXml({
      fileName: `Laporan_Omzet_Kasir_${todayStr}.xls`,
      sheetName: 'Laporan Omzet',
      title: 'LAPORAN PENJUALAN KASIR (POS) PT MAKAN DIMSUM INDONESIA',
      subtitles: [
        `Dicetak oleh: ${currentUser?.full_name || currentUser?.username || 'Kasir'}`,
        `Tanggal Cetak: ${formatExcelDate(now.toISOString())} ${formatOrderTimeOnly(now.toISOString())}`,
        `Filter Data: ${buildHistoryFilterSummary()} (${rows.length} transaksi)`
      ],
      columns: [
        { key: 'no', header: 'No.', width: 38, align: 'center' },
        { key: 'order_date', header: 'Tanggal', width: 85, align: 'center' },
        { key: 'order_time', header: 'Jam', width: 75, align: 'center' },
        { key: 'order_no', header: 'Nomor Transaksi', width: 175, align: 'left' },
        { key: 'customer_name', header: 'Pelanggan', width: 130, align: 'left' },
        { key: 'channel_label', header: 'Saluran Penjualan', width: 115, align: 'center' },
        { key: 'items_summary', header: 'Rincian Produk Terjual', width: 250, align: 'left', wrap: true },
        { key: 'total_items', header: 'Jumlah (Pack)', width: 90, align: 'right', format: 'number' },
        { key: 'payment_label', header: 'Metode Pembayaran', width: 125, align: 'center' },
        { key: 'total_amount', header: 'Total Penjualan', width: 130, align: 'right', format: 'currency' },
        { key: 'cashier_name', header: 'Kasir', width: 135, align: 'left' }
      ],
      data: rows,
      totals: {
        label: 'TOTAL PENJUALAN',
        mergeLabel: true,
        values: {
          total_items: rows.reduce((s, r) => s + r.total_items, 0),
          total_amount: rows.reduce((s, r) => s + r.total_amount, 0)
        }
      }
    })
  }

  return (
    <div className="space-y-4 select-none pb-24">
      {/* ===================================================================== */}
      {/* TAB 1: KASIR */}
      {/* ===================================================================== */}
      {activeTab === 'DIRECT' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 md:gap-4 items-start">
          {/* KOLOM KIRI: PRODUK & KERANJANG (7 Cols di Tablet/Laptop) */}
          <div className="md:col-span-7 space-y-3.5 min-w-0">
            {/* Quick Product Chips (Mobile) */}
            <div className="bg-white border border-[#EDE8DF] rounded-2xl p-3 shadow-2xs sm:hidden space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#2C3E50]">
                  Produk
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={fetchInventoryStock}
                    className="h-8 px-2 rounded-lg text-[11px] text-[#6B7B8D] hover:text-[#3A6B80] flex items-center gap-1 cursor-pointer"
                    title="Perbarui data stok"
                  >
                    <RefreshCw className={`w-3 h-3 ${isLoadingStock ? 'animate-spin text-[#3A6B80]' : ''}`} />
                    <span>Stok</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAudioEnabled(!isAudioEnabled)}
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                      isAudioEnabled
                        ? 'bg-[#EAF5EE] text-[#2F7D5B] border-[#BCE3CF]'
                        : 'bg-[#F5F1EB] text-[#6B7B8D] border-[#EDE8DF]'
                    }`}
                    title={isAudioEnabled ? 'Suara aktif' : 'Senyap'}
                    aria-label={isAudioEnabled ? 'Matikan suara' : 'Aktifkan suara'}
                  >
                    {isAudioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

                      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {products.map((p) => {
                  const inCart = cartItems.find((it) => it.product_id === p.id)
                  const stockInfo = inventoryStock[p.id]
                  const verifiedStock = stockInfo ? (stockInfo.verified_sales_stock ?? 0) : null
                  const isOutOfStock = verifiedStock !== null && verifiedStock <= 0
                  const remainingStock = verifiedStock !== null ? Math.max(0, verifiedStock - (inCart?.qty || 0)) : null
                  const thumbSrc = p.thumbnail_url || p.image_url

                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => handleAddProduct(p)}
                      className={`min-h-[44px] pl-2 pr-3 py-1.5 rounded-xl border text-xs font-semibold shrink-0 flex items-center gap-2 transition-colors ${
                        isOutOfStock
                          ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed opacity-60'
                          : inCart
                          ? 'bg-[#EEF5F9] border-[#4685ac]/50 text-[#3A6B80] cursor-pointer'
                          : 'bg-[#F5F1EB] border-[#EDE8DF] text-[#2C3E50] hover:bg-[#EDE8DF] cursor-pointer'
                      }`}
                    >
                      <span className="w-7 h-7 rounded-lg overflow-hidden bg-white border border-[#EDE8DF] flex items-center justify-center shrink-0">
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt=""
                            width="28"
                            height="28"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-3.5 h-3.5 text-[#8C9BA8]" aria-hidden="true" />
                        )}
                      </span>
                      <div className="text-left leading-tight">
                        <span className="block">{p.name}</span>
                        {p.spec && (
                          <span className="block text-[10px] font-normal text-[#6B7B8D]">
                            {p.spec}
                          </span>
                        )}
                      </div>
                      {verifiedStock !== null && (
                        <span className={`px-1 py-0.2 rounded text-[9px] font-mono font-bold ${
                          isOutOfStock
                            ? 'bg-rose-100 text-rose-700'
                            : remainingStock <= 5
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-[#EAF5EE] text-[#2F7D5B]'
                        }`}>
                          {isOutOfStock ? '0' : `${remainingStock}pk`}
                        </span>
                      )}
                      {inCart && (
                        <span className="px-1 py-0.2 rounded bg-[#3A6B80] text-white text-[9px] font-mono">
                          {inCart.qty}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Notifikasi Ringkas POS (Stok / Transaksi) */}
            <AnimatePresence>
              {scanAlert && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  role={scanAlert.type === 'error' ? 'alert' : 'status'}
                  aria-live="polite"
                  className={`pl-3 pr-1.5 py-2 rounded-2xl text-xs font-medium flex items-center justify-between gap-2 border shadow-2xs ${
                    scanAlert.type === 'success'
                      ? 'bg-[#F4FAF6] text-[#1F5D42] border-[#CDE5D7]'
                      : scanAlert.type === 'info'
                      ? 'bg-[#F2F7FA] text-[#2E596B] border-[#D1E3ED]'
                      : 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                        scanAlert.type === 'success'
                          ? 'bg-[#2F7D5B] text-white'
                          : scanAlert.type === 'info'
                          ? 'bg-[#3A6B80] text-white'
                          : 'bg-[#D92D20] text-white'
                      }`}
                    >
                      {scanAlert.type === 'success' ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </span>
                    <span className="truncate">{scanAlert.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScanAlert(null)}
                    aria-label="Tutup notifikasi"
                    className="w-7 h-7 rounded-lg flex items-center justify-center opacity-70 hover:opacity-100 hover:bg-black/5 cursor-pointer shrink-0 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Tablet & Desktop: Quick Product Grid */}
            <div className="hidden sm:block bg-white border border-[#EDE8DF] rounded-2xl p-3.5 sm:p-4 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#2C3E50] block">
                  Produk
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={fetchInventoryStock}
                    className="text-[11px] text-[#6B7B8D] hover:text-[#3A6B80] flex items-center gap-1 cursor-pointer transition-colors"
                    title="Perbarui data stok"
                  >
                    <RefreshCw className={`w-3 h-3 ${isLoadingStock ? 'animate-spin text-[#3A6B80]' : ''}`} />
                    <span>Stok Real-time</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAudioEnabled(!isAudioEnabled)}
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                      isAudioEnabled
                        ? 'bg-[#EAF5EE] text-[#2F7D5B] border-[#BCE3CF]'
                        : 'bg-[#F5F1EB] text-[#6B7B8D] border-[#EDE8DF]'
                    }`}
                    title={isAudioEnabled ? 'Suara aktif' : 'Senyap'}
                    aria-label={isAudioEnabled ? 'Matikan suara' : 'Aktifkan suara'}
                  >
                    {isAudioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div className={`grid gap-3 ${products.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-3'}`}>
                {products.map((p) => {
                  const cartItem = cartItems.find((it) => it.product_id === p.id)
                  const inCartQty = cartItem?.qty || 0
                  const stockInfo = inventoryStock[p.id]
                  const verifiedStock = stockInfo ? (stockInfo.verified_sales_stock ?? 0) : null
                  const isOutOfStock = verifiedStock !== null && verifiedStock <= 0
                  const remainingStock = verifiedStock !== null ? Math.max(0, verifiedStock - inCartQty) : null
                  const thumbSrc = p.thumbnail_url || p.image_url

                  return (
                    <div
                      key={p.id}
                      className={`p-2.5 rounded-xl border text-left flex flex-col justify-between transition-all ${
                        isOutOfStock
                          ? 'bg-[#F9F7F5] border-[#EDE8DF] opacity-60'
                          : inCartQty > 0
                          ? 'bg-[#EEF5F9] border-[#4685ac]/50 ring-1 ring-[#4685ac]/30'
                          : 'bg-[#F5F1EB] hover:bg-[#EDE8DF] border-[#EDE8DF]'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => handleAddProduct(p)}
                        className={`text-left w-full space-y-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4685ac] rounded-lg ${
                          isOutOfStock ? 'cursor-not-allowed' : 'cursor-pointer'
                        }`}
                      >
                        {/* Thumbnail Produk (1:1 utuh tanpa crop) */}
                        <div className="w-full aspect-square rounded-lg overflow-hidden bg-white border border-[#EDE8DF] flex items-center justify-center">
                          {thumbSrc ? (
                            <img
                              src={thumbSrc}
                              alt={p.name}
                              width="320"
                              height="320"
                              loading="lazy"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <Package className="w-7 h-7 text-[#9AA8B5] stroke-[1.5]" aria-hidden="true" />
                          )}
                        </div>

                        <div>
                          <span className="font-bold text-xs sm:text-sm text-[#2C3E50] block truncate">
                            {p.name}
                          </span>
                          {p.spec && (
                            <span className="text-[11px] text-[#6B7B8D] block mt-0.5 truncate">
                              {p.spec}
                            </span>
                          )}

                          {/* Indikator Stok Real-time */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            {verifiedStock !== null ? (
                              isOutOfStock ? (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-600 border border-rose-200">
                                  Habis (0 pack)
                                </span>
                              ) : remainingStock <= 5 ? (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  Sisa: {remainingStock} pack
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#EAF5EE] text-[#2F7D5B] border border-[#BCE3CF]">
                                  Stok: {remainingStock} pack
                                </span>
                              )
                            ) : (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] text-[#6B7B8D] bg-white border border-[#EDE8DF]">
                                Cek stok...
                              </span>
                            )}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center justify-between gap-2 pt-2.5 mt-2.5 border-t border-[#EDE8DF]">
                        <span className="font-bold text-xs font-mono text-[#2C3E50] tabular-nums">
                          {formatRupiah(p.price)}
                        </span>

                        {inCartQty > 0 ? (
                          <div className="inline-flex items-center bg-white rounded-lg border border-[#4685ac]/40 p-0.5 shadow-2xs shrink-0">
                            <button
                              type="button"
                              aria-label={`Kurangi ${p.name} dari produk`}
                              onClick={() => handleUpdateQty(p.id, inCartQty - 1)}
                              className="w-7 h-7 rounded-md flex items-center justify-center text-[#2C3E50] hover:bg-[#F5F1EB] transition-colors cursor-pointer"
                            >
                              <Minus className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <span className="min-w-6 px-1 text-center font-mono font-bold text-xs text-[#2C3E50] tabular-nums">
                              {inCartQty}
                            </span>
                            <button
                              type="button"
                              disabled={remainingStock !== null && remainingStock <= 0}
                              aria-label={`Tambah ${p.name} dari produk`}
                              onClick={() => handleAddProduct(p)}
                              className="w-7 h-7 rounded-md flex items-center justify-center text-[#3A6B80] hover:bg-[#EEF5F9] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isOutOfStock}
                            aria-label={`Tambah ${p.name} ke keranjang`}
                            onClick={() => handleAddProduct(p)}
                            className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors ${
                              isOutOfStock
                                ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                                : 'bg-white text-[#3A6B80] border-[#DED8CE] hover:bg-[#3A6B80] hover:text-white hover:border-[#3A6B80] cursor-pointer'
                            }`}
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* KOLOM KANAN: KERANJANG & PANEL PEMBAYARAN (5 Cols di Tablet/Laptop, Sticky) */}
          <div className="md:col-span-5 md:sticky md:top-20 space-y-3.5 min-w-0">
            {/* KERANJANG BELANJA & TOTAL HARGA */}
            <div className="bg-white border border-[#EDE8DF] rounded-2xl p-3.5 sm:p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between border-b border-[#EDE8DF] pb-2.5">
                <span className="text-sm font-semibold text-[#2C3E50]">
                  Keranjang
                </span>

                {cartItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetStruk}
                    className="text-xs text-[#6B7B8D] hover:text-[#E8352D] flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {cartItems.length === 0 ? (
                <div className="text-center py-5 text-[#6B7B8D]">
                  <ShoppingBag className="w-5 h-5 mx-auto mb-1.5 text-[#B7C3CE] stroke-[1.5]" />
                  <span className="text-xs font-medium block">Keranjang kosong</span>
                </div>
              ) : (
                <div className="divide-y divide-[#EDE8DF] max-h-60 sm:max-h-68 overflow-y-auto pr-1">
                  <AnimatePresence initial={false}>
                    {cartItems.map((it) => {
                      return (
                        <motion.div
                          key={it.product_id}
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -16 }}
                          transition={{ duration: 0.15 }}
                          className="py-3 first:pt-1 last:pb-1 space-y-2"
                        >
                          {/* Baris 1: Nama produk & subtotal sejajar kanan */}
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="font-bold text-xs sm:text-sm text-[#2C3E50] truncate">
                              {it.product_name}
                            </span>
                            <span className="font-bold text-[#2C3E50] tabular-nums font-mono text-xs sm:text-sm shrink-0">
                              {formatRupiah((it.price || 0) * (it.qty || 1))}
                            </span>
                          </div>

                          {/* Baris 2: Varian/isi & harga satuan, stepper qty, dan tombol hapus */}
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-[11px] text-[#6B7B8D] tabular-nums truncate">
                              {(it.spec || productSpecById[it.product_id])
                                ? `${it.spec || productSpecById[it.product_id]} · `
                                : ''}
                              {formatRupiah(it.price)} / pack
                            </span>

                            <div className="flex items-center gap-2 shrink-0">
                              <div className="flex items-center bg-[#F5F1EB] rounded-lg border border-[#EDE8DF] p-0.5">
                                <button
                                  type="button"
                                  aria-label={`Kurangi ${it.product_name}`}
                                  onClick={() => handleUpdateQty(it.product_id, it.qty - 1)}
                                  className="w-7 h-7 rounded-md flex items-center justify-center text-[#2C3E50] hover:bg-white transition-colors cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="min-w-7 px-1 text-center font-mono font-bold text-xs text-[#2C3E50] tabular-nums">
                                  {it.qty}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Tambah ${it.product_name}`}
                                  onClick={() => handleUpdateQty(it.product_id, it.qty + 1)}
                                  className="w-7 h-7 rounded-md flex items-center justify-center text-[#2C3E50] hover:bg-white transition-colors cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>

                              <button
                                type="button"
                                aria-label={`Hapus ${it.product_name}`}
                                onClick={() => handleRemoveProduct(it.product_id)}
                                className="w-8 h-8 rounded-lg border border-transparent text-[#6B7B8D] hover:text-[#E8352D] hover:bg-[#FDEDEC] hover:border-[#FADBD8] flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      )
                    })}
                  </AnimatePresence>
                </div>
              )}

              {/* Total Harga di dalam kotak Keranjang */}
              <div className="flex items-baseline justify-between gap-2 pt-3 border-t border-[#EDE8DF]">
                <span className="text-xs font-semibold text-[#556575]">
                  Total{totalItems > 0 ? ` (${totalItems} pack)` : ''}
                </span>
                <span className="text-xl sm:text-2xl font-semibold text-[#2C3E50] font-heading tabular-nums">
                  {formatRupiah(totalAmount)}
                </span>
              </div>
            </div>

            <div className="bg-white border border-[#EDE8DF] rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4">
              {/* Pelanggan */}
              <div className="space-y-1.5 pb-3 border-b border-[#EDE8DF]">
                <label
                  htmlFor="pos-customer-name"
                  className="text-xs font-medium text-[#556575] block"
                >
                  Pelanggan
                </label>
                <div className="relative">
                  <User
                    className="w-4 h-4 text-[#6B7B8D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="pos-customer-name"
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Walk-in atau nama pembeli"
                    className="w-full h-11 bg-white border border-[#DED8CE] hover:border-[#C5BEB2] focus:border-[#4685ac] focus:ring-2 focus:ring-[#4685ac]/15 rounded-xl pl-9 pr-8 text-left text-xs sm:text-sm font-medium text-[#2C3E50] placeholder:text-[#8C9BA8] placeholder:font-normal focus:outline-none transition-colors shadow-2xs"
                  />
                  {customerName && (
                    <button
                      type="button"
                      onClick={() => setCustomerName('')}
                      aria-label="Hapus nama pelanggan"
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-[#6B7B8D] hover:text-[#2C3E50] hover:bg-[#F5F1EB] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer transition-colors"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Metode Pembayaran */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[#556575] block">
                  Metode
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'CASH', label: 'Tunai', icon: Banknote },
                    { id: 'QRIS', label: 'QRIS', icon: QrCode },
                    { id: 'TRANSFER', label: 'Transfer', icon: Building }
                  ].map((m) => {
                    const Icon = m.icon
                    const active = paymentMethod === m.id
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setPaymentMethod(m.id)
                          if (m.id !== 'CASH') setCustomPaid(null)
                        }}
                        className={`min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border ${
                          active
                            ? 'bg-[#2C3E50] text-white border-[#2C3E50] shadow-xs'
                            : 'bg-[#F5F1EB] text-[#556575] hover:bg-[#EDE8DF] border-[#EDE8DF]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{m.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Detail Metode Pembayaran */}
              {paymentMethod === 'CASH' && (
                <div className="space-y-2.5 bg-[#F5F1EB] border border-[#EDE8DF] rounded-xl p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#556575] shrink-0">Diterima:</span>
                    <div className="relative flex-1 max-w-[170px] min-w-0">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[#6B7B8D]">Rp</span>
                      <input
                        type="number"
                        value={amountPaid || ''}
                        onChange={(e) => setCustomPaid(parseInt(e.target.value, 10) || 0)}
                        placeholder="0"
                        aria-label="Nominal uang diterima"
                        className="w-full h-10 bg-white border border-[#EDE8DF] rounded-lg pl-7 pr-2.5 text-right font-bold text-xs text-[#2C3E50] focus:outline-none focus:border-[#4685ac]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCustomPaid(totalAmount)}
                      className="min-h-[44px] rounded-lg bg-white border border-[#EDE8DF] hover:bg-[#EDE8DF] text-[#2C3E50] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Pas
                    </button>
                    {[50000, 100000, 200000].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setCustomPaid(val)}
                        className="min-h-[44px] rounded-lg bg-white border border-[#EDE8DF] hover:bg-[#EDE8DF] text-[#2C3E50] text-xs font-semibold tabular-nums transition-colors cursor-pointer"
                      >
                        {(val / 1000)}k
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#EDE8DF] text-xs">
                    <span className="text-[#556575]">Kembalian:</span>
                    <span
                      className={`font-bold tabular-nums ${
                        isUnderpaid ? 'text-[#E8352D]' : 'text-[#2F7D5B]'
                      }`}
                    >
                      {isUnderpaid ? `Kurang ${formatRupiah(totalAmount - amountPaid)}` : formatRupiah(change)}
                    </span>
                  </div>
                </div>
              )}

              {paymentMethod === 'QRIS' && (
                <div className="bg-[#F5F1EB] border border-[#EDE8DF] rounded-xl p-4 text-center space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-white border border-[#EDE8DF] text-[#3A6B80] flex items-center justify-center mx-auto shadow-2xs">
                    <QrCode className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-[#2C3E50] block">
                      Pembayaran QRIS Toko
                    </span>
                    <span className="text-[11px] text-[#6B7B8D] block">
                      {paymentSettings.qris_image_url
                        ? 'Kemasan discan terlebih dahulu sebelum QRIS ditampilkan'
                        : 'PNG QRIS belum diatur oleh Pengelola'}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-[#EDE8DF]/70">
                    <span className="text-[10px] text-[#6B7B8D] block uppercase tracking-wider">Total Tagihan:</span>
                    <span className="text-xl font-extrabold text-[#2C3E50] tabular-nums font-heading">
                      {formatRupiah(totalAmount)}
                    </span>
                  </div>
                </div>
              )}

              {paymentMethod === 'TRANSFER' && (
                <div className="bg-[#F5F1EB] border border-[#EDE8DF] rounded-xl p-2.5 space-y-1.5 text-xs">
                  {paymentSettings.bank_accounts.length === 0 ? (
                    <div className="bg-white p-3 rounded-lg border border-[#EDE8DF] text-center text-[11px] text-[#6B7B8D]">
                      Nomor rekening transfer belum diatur oleh Admin di halaman Pengelola.
                    </div>
                  ) : (
                    paymentSettings.bank_accounts.map((acc, idx) => {
                      const copyKey = `${acc.bank_name}-${idx}`
                      return (
                        <div key={copyKey} className="flex items-center justify-between gap-2 bg-white p-2.5 rounded-lg border border-[#EDE8DF]">
                          <div className="min-w-0 flex-1">
                            <span className="font-bold text-[#2C3E50] block text-xs truncate">
                              {acc.bank_name} {acc.account_number}
                            </span>
                            <span className="text-[10px] text-[#6B7B8D] block truncate">{acc.account_name}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyBank(acc.account_number, copyKey)}
                            className="h-9 px-2.5 rounded-lg bg-[#F5F1EB] hover:bg-[#EDE8DF] text-[#2C3E50] text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                          >
                            {copiedBank === copyKey ? <CheckCheck className="w-3 h-3 text-[#2F7D5B]" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedBank === copyKey ? 'Disalin' : 'Salin'}</span>
                          </button>
                        </div>
                      )
                    })
                  )}
                </div>
              )}

              {/* Tombol Selesaikan Transaksi (Membuka modal scan kemasan fisik) */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                disabled={cartItems.length === 0 || (paymentMethod === 'CASH' && isUnderpaid) || isSubmittingCheckout}
                onClick={handleStartCheckout}
                className="w-full min-h-[44px] rounded-xl bg-[#2F7D5B] hover:bg-[#256348] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>{isSubmittingCheckout ? 'Memproses...' : 'Selesaikan Transaksi'}</span>
              </motion.button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: ANTREAN OJOL & WEB */}
      {/* ===================================================================== */}
      {activeTab === 'QUEUE' && (
        <div className="space-y-4">
          {/* Channel Switch Bar & Tambah Pesanan Ojol */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-1">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 min-w-0">
              {[
                { id: 'ALL', label: 'Semua' },
                { id: 'SHOPEEFOOD', label: 'ShopeeFood' },
                { id: 'GRABFOOD', label: 'GrabFood' },
                { id: 'GOFOOD', label: 'GoFood' },
                { id: 'WEBSITE', label: 'Website' }
              ].map((f) => {
                const active = queueChannelFilter === f.id
                const theme = getChannelTheme(f.id)
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setQueueChannelFilter(f.id)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                      active
                        ? theme.activeButton
                        : 'bg-white border-[#EDE8DF] text-[#556575] hover:bg-[#F5F1EB]'
                    }`}
                  >
                    {f.label}
                  </button>
                )
              })}
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => setIsNewOjolModalOpen(true)}
              className="min-h-[44px] w-full sm:w-auto px-4 rounded-xl bg-[#3A6B80] hover:bg-[#2F586B] text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Pesanan Ojol</span>
            </motion.button>
          </div>

          {/* Daftar Antrean (Default List, dengan opsi Grid) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-bold text-[#556575]">
                Pesanan Menunggu
              </span>
              {renderViewModeToggle(queueViewMode, setQueueViewMode)}
            </div>

            {isLoadingQueue ? (
              <div className="text-center py-12 text-xs text-[#6B7B8D]">Memuat antrean...</div>
            ) : filteredQueueOrders.length === 0 ? (
              <div className="bg-white border border-[#EDE8DF] rounded-2xl p-8 text-center text-[#6B7B8D] space-y-1 shadow-2xs">
                <Clock className="w-8 h-8 mx-auto text-[#B7C3CE] mb-1" />
                <span className="text-xs font-bold block text-[#2C3E50]">Tidak ada antrean</span>
              </div>
            ) : (
              <div className="space-y-5">
                {groupOrdersByDate(filteredQueueOrders).map((group) => (
                  <div key={`queue-grp-${group.key}`} className="space-y-2.5">
                    {/* Pembatas Tanggal */}
                    <div className="flex items-center gap-3 px-1">
                      <span className="text-xs font-semibold text-[#2C3E50] shrink-0">
                        {group.label}
                      </span>
                      <div className="h-px flex-1 bg-[#E4DDD2]" />
                      <span className="text-xs font-medium text-[#556575] tabular-nums shrink-0">
                        {group.orders.length} antrean
                      </span>
                    </div>

                    <div
                      className={
                        queueViewMode === 'GRID'
                          ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
                          : 'flex flex-col gap-2.5'
                      }
                    >
                      {group.orders.map((ord) => {
                        const isReady = ord.total_scanned >= ord.total_items
                        const colorClass = getChannelTheme(ord.channel).badgeClass
                        const progressPct = Math.round((ord.total_scanned / (ord.total_items || 1)) * 100)
                        const orderTime = formatOrderTimeOnly(ord.created_at)

                        const actionBtn = (
                          <button
                            type="button"
                            onClick={() => setFulfillingOrder(ord)}
                            className={`min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors shrink-0 ${
                              isReady
                                ? 'bg-[#2F7D5B] text-white hover:bg-[#27664B]'
                                : 'bg-[#3A6B80] text-white hover:bg-[#2F586B]'
                            }`}
                          >
                            {isReady ? (
                              <>
                                <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />
                                <span>Serahkan</span>
                              </>
                            ) : (
                              <>
                                <Scan className="w-4 h-4" aria-hidden="true" />
                                <span>Scan Pack</span>
                              </>
                            )}
                          </button>
                        )

                        if (queueViewMode === 'LIST') {
                          return (
                            <motion.div
                              key={ord.id}
                              layout
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              className="bg-white border border-[#EDE8DF] rounded-2xl px-4 sm:px-5 py-3.5 sm:py-4 shadow-2xs"
                            >
                              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-start md:items-center">
                                {/* Waktu (Emphasized), Channel & Order No */}
                                <div className="md:col-span-3 space-y-1.5 min-w-0">
                                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F5F1EB] border border-[#EDE8DF]">
                                    <Clock className="w-3.5 h-3.5 text-[#3A6B80] shrink-0" aria-hidden="true" />
                                    <span className="text-xs sm:text-sm font-extrabold text-[#2C3E50] tabular-nums font-heading">
                                      {orderTime}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded border shrink-0 ${colorClass}`}>
                                      {ord.channel}
                                    </span>
                                    <span className="text-[11px] font-bold text-[#6B7B8D] font-mono truncate">
                                      #{ord.order_no}
                                    </span>
                                  </div>
                                </div>

                                {/* Daftar Barang Vertikal */}
                                <div className="md:col-span-4 space-y-1.5 min-w-0">
                                  {renderVerticalOrderItems(ord.items, ord.total_items, `q-${ord.id}`, productSpecById)}
                                  <span className="text-[11px] text-[#6B7B8D] block truncate pt-0.5">
                                    {ord.customer_name || 'Driver Ojol'}
                                  </span>
                                </div>

                                {/* Progres Scan */}
                                <div className="md:col-span-2 space-y-1.5">
                                  <span
                                    className={`text-xs font-bold tabular-nums font-mono block ${
                                      isReady ? 'text-[#2F7D5B]' : 'text-[#2C3E50]'
                                    }`}
                                  >
                                    {ord.total_scanned}/{ord.total_items} pack
                                  </span>
                                  <div className="w-full h-1.5 rounded-full bg-[#EDE8DF] overflow-hidden">
                                    <div
                                      style={{ width: `${progressPct}%` }}
                                      className={`h-full rounded-full transition-all duration-300 ${
                                        isReady ? 'bg-[#2F7D5B]' : 'bg-[#3A6B80]'
                                      }`}
                                    />
                                  </div>
                                </div>

                                {/* Nominal & Tombol Aksi */}
                                <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-3 pt-2.5 md:pt-0 border-t md:border-t-0 border-[#F0EBE2] shrink-0">
                                  <span className="text-sm sm:text-base font-extrabold text-[#2C3E50] tabular-nums font-heading">
                                    {ord.total_amount != null
                                      ? formatRupiah(ord.total_amount)
                                      : `${ord.total_items} pack`}
                                  </span>
                                  {actionBtn}
                                </div>
                              </div>
                            </motion.div>
                          )
                        }

                        return (
                          <motion.div
                            key={ord.id}
                            layout
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="bg-white border border-[#EDE8DF] rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3.5 flex flex-col justify-between"
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="space-y-1.5 min-w-0">
                                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#F5F1EB] border border-[#EDE8DF]">
                                    <Clock className="w-3 h-3 text-[#3A6B80] shrink-0" aria-hidden="true" />
                                    <span className="text-xs font-extrabold text-[#2C3E50] tabular-nums">
                                      {orderTime}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border ${colorClass}`}>
                                      {ord.channel}
                                    </span>
                                    <span className="text-[11px] font-mono font-semibold text-[#6B7B8D] truncate">
                                      #{ord.order_no}
                                    </span>
                                  </div>
                                </div>

                                <span
                                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border tabular-nums font-mono shrink-0 ${
                                    isReady
                                      ? 'bg-[#EAF5EE] text-[#1F5D42] border-[#BCE3CF]'
                                      : 'bg-[#FAF4E6] text-[#8B6A1B] border-[#F3E5C1]'
                                  }`}
                                >
                                  {ord.total_scanned}/{ord.total_items} pack
                                </span>
                              </div>

                              <div className="bg-[#FAF8F4] border border-[#F0EBE2] rounded-xl px-3.5 py-2.5 space-y-1.5">
                                <span className="text-xs font-bold text-[#2C3E50] block truncate">
                                  {ord.customer_name || 'Driver Ojol'}
                                </span>
                                {renderVerticalOrderItems(ord.items, ord.total_items, `qgrid-${ord.id}`, productSpecById)}
                              </div>

                              <div className="w-full h-1.5 rounded-full bg-[#EDE8DF] overflow-hidden">
                                <div
                                  style={{ width: `${progressPct}%` }}
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    isReady ? 'bg-[#2F7D5B]' : 'bg-[#3A6B80]'
                                  }`}
                                />
                              </div>
                            </div>

                            <div className="pt-3 flex items-center justify-between border-t border-[#EDE8DF] gap-2">
                              <span className="text-sm sm:text-base font-extrabold text-[#2C3E50] tabular-nums font-heading">
                                {ord.total_amount != null
                                  ? formatRupiah(ord.total_amount)
                                  : `${ord.total_items} pack`}
                              </span>
                              {actionBtn}
                            </div>
                          </motion.div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: RIWAYAT */}
      {/* ===================================================================== */}
      {activeTab === 'HISTORY' && (
        <div className="space-y-4">
          {/* Stat Cards */}
          <div className={`grid ${canViewRevenue ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'} gap-3`}>
            {canViewRevenue && (
              <div className="col-span-2 sm:col-span-1 bg-white border border-[#EDE8DF] rounded-2xl p-4 shadow-2xs">
                <span className="text-xs text-[#556575] block font-medium">Omzet hari ini</span>
                <span className="text-xl sm:text-2xl font-semibold text-[#2F7D5B] tabular-nums block mt-1 font-heading">
                  {formatRupiah(dailySummary?.total_revenue || 0)}
                </span>
              </div>
            )}

            <div className="bg-white border border-[#EDE8DF] rounded-2xl p-4 shadow-2xs">
              <span className="text-xs text-[#556575] block font-medium">Terjual hari ini</span>
              <span className="text-xl sm:text-2xl font-semibold text-[#2C3E50] tabular-nums block mt-1 font-heading">
                {dailySummary?.total_packs_sold || 0} pack
              </span>
            </div>

            <div className="bg-white border border-[#EDE8DF] rounded-2xl p-4 shadow-2xs">
              <span className="text-xs text-[#556575] block font-medium">Transaksi hari ini</span>
              <span className="text-xl sm:text-2xl font-semibold text-[#3A6B80] tabular-nums block mt-1 font-heading">
                {dailySummary?.total_transactions || 0}
              </span>
            </div>
          </div>

          {/* Rincian Channel & Metode Bayar (Khusus PIC / pos:view_revenue) */}
          {canViewRevenue && (dailySummary?.by_channel || dailySummary?.by_payment) && (
            <div className="flex flex-wrap gap-2 px-1">
              {Object.entries(dailySummary.by_payment || {}).map(([pm, rev]) => {
                if (rev <= 0) return null
                return (
                  <span
                    key={`pm-${pm}`}
                    className="text-xs font-semibold bg-[#EEF5F9] border border-[#CBDDE6] text-[#2C3E50] px-3 py-1.5 rounded-xl tabular-nums shadow-2xs"
                  >
                    {pm}: {formatRupiah(rev)}
                  </span>
                )
              })}
              {Object.entries(dailySummary.by_channel || {}).map(([ch, rev]) => {
                if (rev <= 0) return null
                return (
                  <span
                    key={`ch-${ch}`}
                    className="text-xs font-semibold bg-white border border-[#EDE8DF] text-[#2C3E50] px-3 py-1.5 rounded-xl tabular-nums shadow-2xs flex items-center gap-1.5"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#2F7D5B]"></span>
                    <span>{ch}: {formatRupiah(rev)}</span>
                  </span>
                )
              })}
            </div>
          )}

          {/* Search History, Filter Icon Button & Unduh Excel */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#6B7B8D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchHistory}
                  onChange={(e) => setSearchHistory(e.target.value)}
                  aria-label="Cari riwayat transaksi"
                  placeholder="Cari order, pembeli, atau channel..."
                  className="w-full h-11 bg-white rounded-xl pl-10 pr-3 text-xs sm:text-sm border border-[#EDE8DF] text-[#2C3E50] focus:outline-none focus:border-[#3A6B80] shadow-2xs"
                />
              </div>

              <button
                type="button"
                onClick={() => setIsHistoryFilterOpen((v) => !v)}
                aria-label="Filter transaksi"
                aria-expanded={isHistoryFilterOpen}
                title="Filter transaksi"
                className={`relative w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors shadow-2xs ${
                  isHistoryFilterActive || isHistoryFilterOpen
                    ? 'bg-[#EEF5F9] border-[#4685ac] text-[#4685ac]'
                    : 'bg-white border-[#EDE8DF] text-[#556575] hover:text-[#2C3E50] hover:bg-[#F5F1EB]'
                }`}
              >
                <Filter className="w-4 h-4" aria-hidden="true" />
                {isHistoryFilterActive && (
                  <span
                    className="w-2 h-2 rounded-full bg-[#4685ac] absolute top-2 right-2"
                    aria-hidden="true"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={handleExportHistoryExcel}
                disabled={isLoadingHistory || filteredHistoryOrders.length === 0}
                aria-label="Unduh Excel"
                title="Unduh Excel"
                className="h-11 px-3.5 sm:px-4 bg-[#2F7D5B] hover:bg-[#256348] active:bg-[#1E523B] border border-[#2F7D5B] text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-xs"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>Unduh Excel</span>
              </button>
            </div>

            {/* Ringkasan Filter Aktif */}
            {isHistoryFilterActive && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#EEF5F9] border border-[#D1E3ED] text-xs">
                <span className="text-[#2E596B] font-medium truncate">
                  {buildHistoryFilterSummary()} · {filteredHistoryOrders.length} transaksi
                </span>
                <button
                  type="button"
                  onClick={handleResetHistoryFilter}
                  className="text-[#B42318] font-bold hover:underline shrink-0 cursor-pointer"
                >
                  Reset
                </button>
              </div>
            )}
          </div>

          {/* List Riwayat Transaksi */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-bold text-[#556575]">
                Transaksi Selesai
              </span>

              {renderViewModeToggle(historyViewMode, setHistoryViewMode)}
            </div>

            {isLoadingHistory ? (
              <div className="text-center py-8 text-xs text-[#6B7B8D]">Memuat riwayat...</div>
            ) : filteredHistoryOrders.length === 0 ? (
              <div className="bg-white border border-[#EDE8DF] rounded-2xl p-6 text-center text-xs text-[#6B7B8D] shadow-2xs">
                Tidak ada data riwayat.
              </div>
            ) : (
              <div className="space-y-5">
                {groupOrdersByDate(filteredHistoryOrders).map((group) => (
                  <div key={group.key} className="space-y-2.5">
                    {/* Pembatas Tanggal */}
                    <div className="flex items-center gap-3 px-1">
                      <span className="text-xs font-semibold text-[#2C3E50] shrink-0">
                        {group.label}
                      </span>
                      <div className="h-px flex-1 bg-[#E4DDD2]" />
                      <span className="text-xs font-medium text-[#556575] tabular-nums shrink-0">
                        {group.orders.length} transaksi
                      </span>
                    </div>

                    <div
                      className={
                        historyViewMode === 'GRID'
                          ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
                          : 'flex flex-col gap-2.5'
                      }
                    >
                      {group.orders.map((ord) => {
                        const orderItemsList = ord.items || []
                        const orderTime = formatOrderTimeOnly(ord.completed_at || ord.created_at)
                        const amountNode = ord.total_amount != null ? (
                          <span className="text-base sm:text-lg font-semibold text-[#2C3E50] tabular-nums font-heading leading-tight">
                            {formatRupiah(ord.total_amount)}
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-[#2F7D5B]">Selesai</span>
                        )

                        const openReceipt = () => {
                          setLastCompletedOrder({
                            ...ord,
                            cashier_name: ord.cashier_name || 'Kasir'
                          })
                          setIsReceiptModalOpen(true)
                        }

                        if (historyViewMode === 'LIST') {
                          return (
                            <button
                              key={ord.id}
                              type="button"
                              onClick={openReceipt}
                              className="w-full text-left bg-white border border-[#EDE8DF] hover:border-[#3A6B80] rounded-2xl px-4 sm:px-5 py-3.5 sm:py-4 shadow-2xs hover:shadow-xs transition-all cursor-pointer active:scale-[0.995]"
                            >
                              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-start md:items-center">
                                {/* Waktu (Diutamakan) & Nomor Order */}
                                <div className="md:col-span-3 space-y-1.5 min-w-0">
                                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F5F1EB] border border-[#EDE8DF]">
                                    <Clock className="w-3.5 h-3.5 text-[#3A6B80] shrink-0" aria-hidden="true" />
                                    <span className="text-xs sm:text-sm font-extrabold text-[#2C3E50] tabular-nums font-heading">
                                      {orderTime}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded border shrink-0 ${getChannelTheme(ord.channel).badgeClass}`}>
                                      {ord.channel}
                                    </span>
                                    <span className="text-[11px] font-bold text-[#6B7B8D] font-mono truncate">
                                      #{ord.order_no}
                                    </span>
                                  </div>
                                </div>

                                {/* Daftar Barang Vertikal (Ke bawah) */}
                                <div className="md:col-span-5 space-y-1.5 min-w-0">
                                  {renderVerticalOrderItems(orderItemsList, ord.total_items, ord.id, productSpecById)}
                                  <span className="text-[11px] text-[#6B7B8D] block truncate pt-0.5">
                                    {ord.customer_name || 'Walk-in'} · Kasir: {ord.cashier_name || 'Kasir'}
                                  </span>
                                </div>

                                {/* Metode Bayar */}
                                <div className="md:col-span-2 flex md:justify-center">
                                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#EEF5F9] text-[#3A6B80] border border-[#D1E4EF]">
                                    {ord.payment_method}
                                  </span>
                                </div>

                                {/* Total Nominal & Struk */}
                                <div className="md:col-span-2 flex items-center justify-between md:block md:text-right pt-2.5 md:pt-0 border-t md:border-t-0 border-[#F0EBE2] shrink-0">
                                  {amountNode}
                                  <span className="text-[11px] text-[#3A6B80] font-bold hover:underline block md:mt-0.5">
                                    Lihat Struk
                                  </span>
                                </div>
                              </div>
                            </button>
                          )
                        }

                        return (
                          <button
                            key={ord.id}
                            type="button"
                            onClick={openReceipt}
                            className="w-full h-full text-left bg-white border border-[#EDE8DF] hover:border-[#3A6B80] rounded-2xl p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-all cursor-pointer active:scale-[0.99] flex flex-col justify-between gap-3.5"
                          >
                            {/* Baris 1: Nominal jadi titik fokus utama + Channel & Waktu */}
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1.5 min-w-0">
                                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#F5F1EB] border border-[#EDE8DF]">
                                  <Clock className="w-3 h-3 text-[#3A6B80] shrink-0" aria-hidden="true" />
                                  <span className="text-xs font-extrabold text-[#2C3E50] tabular-nums">
                                    {orderTime}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border ${getChannelTheme(ord.channel).badgeClass}`}>
                                    {ord.channel}
                                  </span>
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#EEF5F9] text-[#3A6B80] border border-[#D1E4EF]">
                                    {ord.payment_method}
                                  </span>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                {amountNode}
                              </div>
                            </div>

                            {/* Baris 2: Detail Order & Daftar Barang Vertikal */}
                            <div className="bg-[#FAF8F4] border border-[#F0EBE2] rounded-xl px-3.5 py-2.5 space-y-1.5 min-w-0">
                              <span className="text-[11px] font-mono font-semibold text-[#6B7B8D] block truncate">
                                #{ord.order_no}
                              </span>
                              {renderVerticalOrderItems(orderItemsList, ord.total_items, `${ord.id}-grid`, productSpecById)}
                            </div>

                            {/* Baris 3: Pelanggan, Kasir & Aksi Struk */}
                            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#F0EBE2] text-[11px]">
                              <span className="text-[#556575] truncate min-w-0">
                                {ord.customer_name || 'Walk-in'} · Kasir: {ord.cashier_name || 'Kasir'}
                              </span>
                              <span className="text-[#3A6B80] font-bold shrink-0">
                                Lihat Struk
                              </span>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODALS */}
      {/* ===================================================================== */}

      {/* 2. Modal Input Pesanan Ojol */}
      <POSNewOjolOrderModal
        isOpen={isNewOjolModalOpen}
        onClose={() => setIsNewOjolModalOpen(false)}
        products={products}
        inventoryStock={inventoryStock}
        onSubmit={handleCreateOjolOrder}
      />

      {/* 3. Modal Pemenuhan Kemasan Ojol / Web */}
      <POSOrderFulfillmentModal
        order={fulfillingOrder}
        isOpen={Boolean(fulfillingOrder)}
        onClose={() => setFulfillingOrder(null)}
        onOrderUpdated={() => {
          fetchOrdersQueue()
          if (fulfillingOrder) {
            apiGet(`/pos/orders?status=PENDING_SCAN`).then((list) => {
              const matched = (list || []).find((o) => o.id === fulfillingOrder.id)
              setFulfillingOrder(matched || null)
            })
          }
        }}
      />

      {/* 4. Overlay QRIS Toko (Ditampilkan setelah semua kemasan fisik terverifikasi) */}
      <POSQrisModal
        isOpen={isQrisModalOpen}
        onClose={() => setIsQrisModalOpen(false)}
        totalAmount={totalAmount}
        customerName={customerName}
        qrisImageUrl={paymentSettings.qris_image_url}
        onConfirmComplete={async () => {
          try {
            await handleCompleteSale('QRIS', 'QRIS-TOKO')
            setIsQrisModalOpen(false)
          } catch {
            // error handled in handleCompleteSale
          }
        }}
        isSubmitting={isSubmittingCheckout}
      />

      {/* 4.C Modal Scan Out Kemasan Fisik Saat Checkout */}
      <POSPostPaymentScanModal
        isOpen={isPostScanModalOpen}
        onClose={() => {
          setIsPostScanModalOpen(false)
          setPendingPaidOrderInfo(null)
        }}
        paymentMethod={pendingPaidOrderInfo?.method || paymentMethod}
        cartItems={cartItems}
        onUpdateCartItems={(newCart) => setCartItems(newCart)}
        onUpdateItemQty={handleUpdateQty}
        onFinalizeComplete={async () => {
          const method = pendingPaidOrderInfo?.method || paymentMethod
          if (method === 'QRIS') {
            setIsPostScanModalOpen(false)
            setIsQrisModalOpen(true)
            return
          }
          try {
            await handleCompleteSale(method, null)
            setIsPostScanModalOpen(false)
            setPendingPaidOrderInfo(null)
          } catch {
            // error handled in handleCompleteSale
          }
        }}
        onSaveToQueue={handleSavePaidOrderToQueue}
        isSubmitting={isSubmittingCheckout}
        isAudioEnabled={isAudioEnabled}
      />

      {/* 5. Modal Struk Thermal Kasir Resmi */}
      <POSThermalReceiptModal
        isOpen={isReceiptModalOpen}
        onClose={() => setIsReceiptModalOpen(false)}
        order={lastCompletedOrder}
        storeAddress={paymentSettings.store_address}
        storePhone={paymentSettings.store_phone}
      />

      {/* 6. Modal Overlay Filter Omzet / Riwayat (Gaya Supplier PPIC) */}
      <Modal
        isOpen={isHistoryFilterOpen}
        onClose={() => setIsHistoryFilterOpen(false)}
        title="Filter riwayat transaksi"
        subtitle="Atur kriteria data yang ditampilkan & diunduh"
        size="sm"
      >
        <div className="space-y-4">
          {/* Rentang Waktu */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#2C3E50] block">
              Rentang waktu
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'ALL', label: 'Semua Waktu' },
                { id: 'TODAY', label: 'Hari Ini' },
                { id: 'YESTERDAY', label: 'Kemarin' },
                { id: 'LAST_7_DAYS', label: '7 Hari Terakhir' },
                { id: 'CUSTOM', label: 'Pilih Tanggal' },
                { id: 'RANGE', label: 'Rentang Tanggal' }
              ].map((opt) => {
                const isSelected = historyDateFilter === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setHistoryDateFilter(opt.id)}
                    className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-semibold transition text-left cursor-pointer border truncate ${
                      isSelected
                        ? 'bg-[#4685ac] text-white border-[#4685ac] shadow-2xs'
                        : 'bg-white text-[#6B7B8D] border-[#EDE8DF] hover:bg-[#F5F1EB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>

            {historyDateFilter === 'CUSTOM' && (
              <div className="pt-2 space-y-1">
                <label className="text-[11px] font-semibold text-[#6B7B8D] block">
                  Pilih tanggal:
                </label>
                <input
                  type="date"
                  value={historyCustomDate}
                  onChange={(e) => setHistoryCustomDate(e.target.value)}
                  aria-label="Pilih tanggal transaksi"
                  className="w-full h-10 px-3 rounded-xl border border-[#EDE8DF] bg-white text-xs font-semibold text-[#2C3E50] focus:outline-none focus:border-[#4685ac] shadow-2xs cursor-pointer"
                />
              </div>
            )}

            {historyDateFilter === 'RANGE' && (
              <div className="pt-2 grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-[#6B7B8D] block mb-1">
                    Dari
                  </label>
                  <input
                    type="date"
                    value={historyRangeStart}
                    onChange={(e) => setHistoryRangeStart(e.target.value)}
                    aria-label="Tanggal mulai"
                    className="w-full h-10 px-2.5 rounded-xl border border-[#EDE8DF] bg-white text-xs font-semibold text-[#2C3E50] focus:outline-none focus:border-[#4685ac] shadow-2xs cursor-pointer"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#6B7B8D] block mb-1">
                    Sampai
                  </label>
                  <input
                    type="date"
                    value={historyRangeEnd}
                    onChange={(e) => setHistoryRangeEnd(e.target.value)}
                    aria-label="Tanggal selesai"
                    className="w-full h-10 px-2.5 rounded-xl border border-[#EDE8DF] bg-white text-xs font-semibold text-[#2C3E50] focus:outline-none focus:border-[#4685ac] shadow-2xs cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Channel */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#2C3E50] block">
              Channel transaksi
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'ALL', label: 'Semua Channel' },
                { id: 'OFFLINE', label: 'Offline / Kasir' },
                { id: 'SHOPEEFOOD', label: 'ShopeeFood' },
                { id: 'GRABFOOD', label: 'GrabFood' },
                { id: 'GOFOOD', label: 'GoFood' },
                { id: 'WEBSITE', label: 'Website' }
              ].map((opt) => {
                const isSelected = historyChannelFilter === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setHistoryChannelFilter(opt.id)}
                    className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-semibold transition text-left cursor-pointer border truncate ${
                      isSelected
                        ? 'bg-[#4685ac] text-white border-[#4685ac] shadow-2xs'
                        : 'bg-white text-[#6B7B8D] border-[#EDE8DF] hover:bg-[#F5F1EB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Metode Bayar */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#2C3E50] block">
              Metode pembayaran
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'ALL', label: 'Semua Metode' },
                { id: 'CASH', label: 'Tunai (Cash)' },
                { id: 'QRIS', label: 'QRIS' },
                { id: 'TRANSFER', label: 'Transfer' },
                { id: 'EXTERNAL_PAID', label: 'Ojol / Web' }
              ].map((opt) => {
                const isSelected = historyPaymentFilter === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setHistoryPaymentFilter(opt.id)}
                    className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-semibold transition text-left cursor-pointer border truncate ${
                      isSelected
                        ? 'bg-[#4685ac] text-white border-[#4685ac] shadow-2xs'
                        : 'bg-white text-[#6B7B8D] border-[#EDE8DF] hover:bg-[#F5F1EB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Tombol Aksi Modal */}
          <div className="flex items-center justify-between pt-3 border-t border-[#EDE8DF] gap-2">
            <button
              type="button"
              onClick={handleResetHistoryFilter}
              className="min-h-[44px] px-3 py-2 text-xs font-semibold text-[#6B7B8D] hover:text-[#2C3E50] cursor-pointer transition rounded-xl"
            >
              Reset default
            </button>
            <button
              type="button"
              onClick={() => setIsHistoryFilterOpen(false)}
              className="min-h-[44px] px-5 py-2 rounded-xl text-xs font-bold bg-[#4685ac] text-white hover:bg-[#3A6B80] cursor-pointer shadow-xs transition active:scale-95"
            >
              Selesai
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
