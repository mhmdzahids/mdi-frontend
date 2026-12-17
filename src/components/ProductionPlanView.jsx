import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { useProduction1Store, calculatePlanMetrics, getFgProductMeta } from '../store/production1Store'
import { filterAndSortLots } from '../utils/dateFilter'
import { canAccess } from '../utils/rbac'
import {
  Printer,
  Plus,
  Minus,
  Check,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Beef,
  CookingPot,
  Layers,
  Droplets,
  PlusCircle,
  Trash2,
  X,
  History,
  Lock,
  Loader2
} from 'lucide-react'
import { Card, CardContent } from './ui/Card'
import { Button } from './ui/Button'
import { lockBodyScroll, unlockBodyScroll } from '../utils/useLockBodyScroll'

function formatTodayIndoLabel() {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(new Date())
}

function MaterialRow({
  field,
  name,
  sublabel,
  count,
  unit,
  value,
  isPublished,
  isInputDisabled,
  onStep,
  onChange
}) {
  return (
    <div className="flex items-center justify-between gap-2 bg-white border border-[#EDE8DF] rounded-xl px-3 py-2 shadow-2xs">
      <div className="min-w-0">
        <span className="text-xs font-semibold text-[#2C3E50] block">{name}</span>
        {sublabel && (
          <span className="text-[11px] text-[#556575] block">{sublabel}</span>
        )}
      </div>

      {isPublished ? (
        <div className="text-right tabular-nums shrink-0">
          <span className="text-sm font-semibold text-[#2C3E50]">{count}</span>
          <span className="text-xs text-[#556575] ml-1">{unit}</span>
        </div>
      ) : (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label={`Kurangi ${name}`}
            disabled={isInputDisabled}
            onClick={() => onStep(field, -1)}
            className="w-8 h-8 bg-[#FAF8F4] hover:bg-[#EDE8DF] active:scale-95 border border-[#EDE8DF] rounded-lg flex items-center justify-center text-[#2C3E50] disabled:opacity-40 transition-colors cursor-pointer focus-visible:outline-none"
          >
            <Minus className="size-3.5" />
          </button>
          <div className="relative w-16">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              aria-label={`Jumlah ${name}`}
              disabled={isInputDisabled}
              value={value}
              placeholder="0"
              onChange={(e) => onChange(field, e.target.value)}
              className={`w-full h-8 pl-1.5 pr-6 border rounded-lg text-xs tabular-nums font-semibold text-[#2C3E50] text-center focus-visible:outline-none transition-colors ${
                isInputDisabled
                  ? 'bg-[#FAF8F4]/50 border-[#EDE8DF] cursor-not-allowed opacity-80'
                  : 'bg-white border-[#EDE8DF] focus-visible:border-[#3A6B80]'
              }`}
            />
            <span className="absolute right-1.5 top-1.5 text-[10px] font-medium text-[#556575] pointer-events-none select-none">
              {unit}
            </span>
          </div>
          <button
            type="button"
            aria-label={`Tambah ${name}`}
            disabled={isInputDisabled}
            onClick={() => onStep(field, 1)}
            className="w-8 h-8 bg-[#FAF8F4] hover:bg-[#EDE8DF] active:scale-95 border border-[#EDE8DF] rounded-lg flex items-center justify-center text-[#2C3E50] disabled:opacity-40 transition-colors cursor-pointer focus-visible:outline-none"
          >
            <Plus className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}

function formatTime(isoStr) {
  if (!isoStr) return ''
  try {
    const hasZ = isoStr.endsWith('Z') || isoStr.includes('+')
    const d = new Date(hasZ ? isoStr : isoStr + 'Z')
    if (isNaN(d.getTime())) return isoStr
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

export default function ProductionPlanView() {
  const dailyPlan = useProduction1Store((s) => s.dailyPlan)
  const activePlanId = useProduction1Store((s) => s.activePlanId)
  const currentUser = useProduction1Store((s) => s.currentUser)
  const planDetailMode = useProduction1Store((s) => s.planDetailMode) || 'GENERAL'
  const doughLots = useProduction1Store((s) => s.doughLots) || []
  const seasoningLots = useProduction1Store((s) => s.seasoningLots) || []
  const wrapperLots = useProduction1Store((s) => s.wrapperLots) || []
  const sauceLots = useProduction1Store((s) => s.sauceLots) || []
  const finishedGoodsLots = useProduction1Store((s) => s.finishedGoodsLots) || []

  // Siklus hidup rencana dari backend
  const planStatus = useProduction1Store((s) => s.planStatus) || 'DRAFT'
  const planBatches = useProduction1Store((s) => s.planBatches) || []
  const publishedAt = useProduction1Store((s) => s.publishedAt)
  const publishedBy = useProduction1Store((s) => s.publishedBy)

  // Actions dari store
  const updatePlanDraft = useProduction1Store((s) => s.updatePlanDraft)
  const generateDailyLotsAll = useProduction1Store((s) => s.generateDailyLotsAll)
  const generatePackagingLotsBatch = useProduction1Store((s) => s.generatePackagingLotsBatch)
  const previewAdditionalBatch = useProduction1Store((s) => s.previewAdditionalBatch)
  const addProductionBatch = useProduction1Store((s) => s.addProductionBatch)
  const voidBatch = useProduction1Store((s) => s.voidBatch)
  const openBatchPrintModal = useProduction1Store((s) => s.openBatchPrintModal)

  // Segmented Control Utama: 'PLAN' (Rencana) | 'REPRINT' (Cetak Ulang)
  const [activeMainSegment, setActiveMainSegment] = useState('PLAN')
  const [validationError, setValidationError] = useState('')

  // State untuk Cetak QR Kemasan per Batch (Stiker 2-Line)
  const [selectedPkgType, setSelectedPkgType] = useState('FG_MIKA') // 'FG_MIKA' | 'FG_VAKUM' | 'FG_VAKUM_150'
  const [pkgBatchQty, setPkgBatchQty] = useState(50)
  const [isGeneratingPkg, setIsGeneratingPkg] = useState(false)
  const [pkgError, setPkgError] = useState('')
  const [pkgSuccessMsg, setPkgSuccessMsg] = useState('')

  // State untuk Bottom Sheet Konfirmasi Terbitkan Batch 1
  const [showPublishModal, setShowPublishModal] = useState(false)
  const [publishIdempKey, setPublishIdempKey] = useState('')
  const [isPublishing, setIsPublishing] = useState(false)
  const [publishSuccess, setPublishSuccess] = useState(false)

  // State untuk Bottom Sheet Tambah Produksi (Batch 2+)
  const [showAddBatchModal, setShowAddBatchModal] = useState(false)
  const [addMikaPacks, setAddMikaPacks] = useState('')
  const [addVakumPacks, setAddVakumPacks] = useState('')
  const [addVakum150Packs, setAddVakum150Packs] = useState('')
  const [addReasonChoice, setAddReasonChoice] = useState('Pesanan mendadak')
  const [customReason, setCustomReason] = useState('')
  const [addIdempKey, setAddIdempKey] = useState('')
  const [isPreviewLoading, setIsPreviewLoading] = useState(false)
  const [batchPreviewData, setBatchPreviewData] = useState(null)
  const [isAddingBatch, setIsAddingBatch] = useState(false)
  const [addBatchSuccess, setAddBatchSuccess] = useState(false)

  // State untuk Konfirmasi Pembatalan Batch
  const [batchToVoid, setBatchToVoid] = useState(null)
  const [isVoiding, setIsVoiding] = useState(false)
  const [voidBatchSuccess, setVoidBatchSuccess] = useState(false)

  // State auto-save debounce
  const [isDraftSaving, setIsDraftSaving] = useState(false)
  const autoSaveTimerRef = useRef(null)
  const isDirtyRef = useRef(false)
  const triggerRef = useRef(null)

  // State untuk Segmen Cetak Ulang
  const [activeCategoryTab, setActiveCategoryTab] = useState('ALL')
  const [selectedLotCodes, setSelectedLotCodes] = useState(() => new Set())
  const [showAllRows, setShowAllRows] = useState(false)
  const [expandedRanges, setExpandedRanges] = useState(() => new Set())
  const chipContainerRef = useRef(null)

  const isDetailed = planDetailMode === 'DETAILED'
  const isPublished = planStatus === 'PUBLISHED'

  // Inisialisasi formulir rencana harian tunggal
  const getInitialForm = useCallback((plan) => {
    const orderMika = plan?.orderMika !== undefined && plan?.orderMika !== null
      ? plan.orderMika
      : ((plan?.onlineMika || 0) + (plan?.offlineMika || 0))
    const orderVakum = plan?.orderVakum !== undefined && plan?.orderVakum !== null
      ? plan.orderVakum
      : ((plan?.onlineVakum || 0) + (plan?.offlineVakum || 0))
    const orderVakum150 = plan?.orderVakum150 ?? ''
    const bumperMika = plan?.bumperMika ?? ''
    const bumperVakum = plan?.bumperVakum ?? ''
    const bumperVakum150 = plan?.bumperVakum150 ?? ''

    let gilingan = ''
    if (plan?.manualGilingan !== undefined && plan?.manualGilingan !== null && plan?.manualGilingan !== '') {
      gilingan = String(plan.manualGilingan)
    } else if (plan?.targetGilingan !== undefined && plan?.targetGilingan !== null && plan?.targetGilingan !== '') {
      gilingan = String(plan.targetGilingan)
    }

    let bumbu = ''
    if (plan?.manualBumbuKarung !== undefined && plan?.manualBumbuKarung !== null && plan?.manualBumbuKarung !== '') {
      bumbu = String(plan.manualBumbuKarung)
    } else if (plan?.targetBumbuKarung !== undefined && plan?.targetBumbuKarung !== null && plan?.targetBumbuKarung !== '') {
      bumbu = String(plan.targetBumbuKarung)
    }

    let kulit = ''
    if (plan?.targetKulitBal !== undefined && plan?.targetKulitBal !== null && plan?.targetKulitBal !== '') {
      kulit = String(plan.targetKulitBal)
    }

    let saos = ''
    if (plan?.targetSaosBal !== undefined && plan?.targetSaosBal !== null && plan?.targetSaosBal !== '') {
      saos = String(plan.targetSaosBal)
    }

    const kulit9cm = plan?.targetKulit9cmBal ? String(plan.targetKulit9cmBal) : ''
    const kulit7cm = plan?.targetKulit7cmBal ? String(plan.targetKulit7cmBal) : ''
    const saosMika = plan?.targetSaosMikaBal ? String(plan.targetSaosMikaBal) : ''
    const saosVakum = plan?.targetSaosVakumBal ? String(plan.targetSaosVakumBal) : ''

    return {
      orderMika: orderMika ? String(orderMika) : '',
      orderVakum: orderVakum ? String(orderVakum) : '',
      orderVakum150: orderVakum150 ? String(orderVakum150) : '',
      bumperMika: bumperMika ? String(bumperMika) : '',
      bumperVakum: bumperVakum ? String(bumperVakum) : '',
      bumperVakum150: bumperVakum150 ? String(bumperVakum150) : '',
      gilingan,
      bumbu,
      kulit,
      saos,
      kulit9cm,
      kulit7cm,
      saosMika,
      saosVakum
    }
  }, [])

  const [form, setForm] = useState(() => getInitialForm(dailyPlan))
  const planSyncKey = `${activePlanId}_${planStatus}_${dailyPlan?.planDate || ''}_${dailyPlan?.targetGilingan ?? 0}_${dailyPlan?.orderMika ?? 0}_${dailyPlan?.orderVakum ?? 0}_${dailyPlan?.orderVakum150 ?? 0}`
  const [prevPlanSyncKey, setPrevPlanSyncKey] = useState(planSyncKey)

  // Sinkronisasi state saat ID rencana atau status berganti (misal ganti hari atau reset/wipe)
  if (planSyncKey !== prevPlanSyncKey) {
    setPrevPlanSyncKey(planSyncKey)
    setForm(getInitialForm(dailyPlan))
  }

  useEffect(() => {
    isDirtyRef.current = false
  }, [planSyncKey])

  // Hitung metrik rencana produksi
  const metrics = calculatePlanMetrics({
    ...form,
    manualGilingan: form.gilingan,
    manualBumbuKarung: form.bumbu
  })
  const todayIndoLabel = formatTodayIndoLabel()

  // Nilai aktif kuantitas bahan yang direncanakan PPIC (Input Manual)
  const plannedGilingan = parseInt(form.gilingan, 10) || 0
  const plannedKarung = parseInt(form.bumbu, 10) || 0

  const plannedKulit9cm = parseInt(form.kulit9cm, 10) || 0
  const plannedKulit7cm = parseInt(form.kulit7cm, 10) || 0
  const plannedKulit = isDetailed
    ? (plannedKulit9cm + plannedKulit7cm)
    : (parseInt(form.kulit, 10) || 0)

  const plannedSaosMika = parseInt(form.saosMika, 10) || 0
  const plannedSaosVakum = parseInt(form.saosVakum, 10) || 0
  const plannedSaos = isDetailed
    ? (plannedSaosMika + plannedSaosVakum)
    : (parseInt(form.saos, 10) || 0)

  // Total QR yang akan diterbitkan pada batch berikutnya
  const totalLotsToIssue = plannedGilingan + plannedKarung + plannedKulit + plannedSaos

  // Hak akses (Hanya yang berwenang plan:update / plan:publish yang berhak mengubah dan menerbitkan)
  const canUpdatePlan = canAccess('plan:update', currentUser)
  const canPublishPlan = canAccess('plan:publish', currentUser)
  const isAuthorized = canUpdatePlan || canPublishPlan
  // Jika sudah DITERBITKAN, input rencana terkunci secara permanen (hanya bisa tambah batch)
  const isInputDisabled = !isAuthorized || isPublished

  // Trigger Debounced Auto-Save jika status masih DRAFT dan telah dimodifikasi oleh user
  useEffect(() => {
    if (isPublished || !isAuthorized || !isDirtyRef.current) return

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current)
    }

    autoSaveTimerRef.current = setTimeout(async () => {
      setIsDraftSaving(true)
      try {
        await updatePlanDraft({
          orderMika: form.orderMika,
          orderVakum: form.orderVakum,
          orderVakum150: form.orderVakum150,
          bumperMika: form.bumperMika,
          bumperVakum: form.bumperVakum,
          bumperVakum150: form.bumperVakum150,
          manualGilingan: form.gilingan,
          manualBumbuKarung: form.bumbu,
          kulit: form.kulit,
          kulit9cm: form.kulit9cm,
          kulit7cm: form.kulit7cm,
          saos: form.saos,
          saosMika: form.saosMika,
          saosVakum: form.saosVakum
        })
        isDirtyRef.current = false
        setValidationError('')
      } catch (err) {
        setValidationError(err.message || 'Gagal menyimpan draft.')
      } finally {
        setIsDraftSaving(false)
      }
    }, 800)

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current)
    }
  }, [form, isPublished, isAuthorized, updatePlanDraft])

  // Handler pengubahan input teks numerik
  const handleChange = (field, val) => {
    if (isInputDisabled) return
    const clean = val.replace(/[^0-9]/g, '')
    isDirtyRef.current = true
    setValidationError('')
    setForm((prev) => ({ ...prev, [field]: clean }))
  }

  // Handler stepper + / - untuk layar sentuh
  const handleStep = (field, delta) => {
    if (isInputDisabled) return
    isDirtyRef.current = true
    setValidationError('')
    setForm((prev) => {
      const current = parseInt(prev[field], 10) || 0
      const next = Math.max(0, current + delta)
      return { ...prev, [field]: next > 0 ? String(next) : '' }
    })
  }

  // Buka Sheet Konfirmasi Penerbitan Batch 1
  const handleOpenPublishConfirm = (e) => {
    triggerRef.current = e?.currentTarget || null
    if (totalLotsToIssue === 0) {
      setValidationError('Tentukan minimal 1 kuantitas bahan untuk diterbitkan.')
      return
    }
    setValidationError('')
    // Idempotency key per percobaan, jangan di-reset jika retry jaringan
    if (!publishIdempKey) {
      const newKey = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'key-' + Date.now()
      setPublishIdempKey(newKey)
    }
    setShowPublishModal(true)
  }

  // Eksekusi Terbitkan Batch 1
  const handleExecutePublish = async () => {
    setIsPublishing(true)
    setValidationError('')
    try {
      const res = await generateDailyLotsAll({
        plan_id: activePlanId,
        idempotency_key: publishIdempKey,
        gilingan_count: plannedGilingan,
        sack_count: plannedKarung,
        wrapper_bal: plannedKulit,
        sauce_bal: plannedSaos,
        wrapper_9cm_bal: isDetailed ? plannedKulit9cm : undefined,
        wrapper_7cm_bal: isDetailed ? plannedKulit7cm : undefined,
        sauce_mika_bal: isDetailed ? plannedSaosMika : undefined,
        sauce_vakum_bal: isDetailed ? plannedSaosVakum : undefined
      })

      setPublishSuccess(true)
      try {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(40)
        }
      } catch {
        // ignore
      }
      await new Promise((resolve) => setTimeout(resolve, 600))

      setShowPublishModal(false)
      setPublishSuccess(false)
      setPublishIdempKey('')

      if (res?.lots && res.lots.length > 0) {
        const printList = res.lots.map((l) => ({
          lotCode: l.lot_qr_code,
          title: l.lot_type === 'KULIT_7CM'
            ? 'KULIT 7CM (VAKUM)'
            : l.lot_type?.startsWith('KULIT')
              ? 'KULIT 9CM (MIKA)'
              : l.lot_type === 'BUMBU'
                ? 'KARUNG BUMBU SPARTA'
                : (l.lot_type === 'SAOS_VAKUM' || l.lot_type === 'SAOS_MINI')
                  ? 'SAOS VAKUM'
                  : l.lot_type?.startsWith('SAOS')
                    ? 'SAOS MIKA'
                    : 'WADAH ADONAN (GILING & MIX)',
          detail: `${l.lot_type} - ${l.quantity} ${l.unit}`,
          weight: `${l.quantity} ${l.unit}`
        }))
        openBatchPrintModal(printList, 'QR PRODUKSI HARIAN (BATCH 1)')
      }
    } catch (err) {
      setValidationError(err?.message || 'Gagal menerbitkan QR ke server.')
    } finally {
      setIsPublishing(false)
    }
  }

  // Buka Sheet Tambah Produksi (Batch 2+)
  const handleOpenAddBatchModal = (e) => {
    triggerRef.current = e?.currentTarget || null
    setValidationError('')
    setAddMikaPacks('')
    setAddVakumPacks('')
    setAddVakum150Packs('')
    setAddReasonChoice('Pesanan mendadak')
    setCustomReason('')
    setBatchPreviewData(null)
    const newKey = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'add-key-' + Date.now()
    setAddIdempKey(newKey)
    setShowAddBatchModal(true)
  }

  // Kalkulasi Delta Pratinjau Tambah Produksi
  useEffect(() => {
    if (!showAddBatchModal) return

    const mika = parseInt(addMikaPacks, 10) || 0
    const vakum = parseInt(addVakumPacks, 10) || 0
    const vakum150 = parseInt(addVakum150Packs, 10) || 0

    if (mika === 0 && vakum === 0 && vakum150 === 0) {
      setBatchPreviewData(null)
      return
    }

    const timer = setTimeout(async () => {
      setIsPreviewLoading(true)
      try {
        const preview = await previewAdditionalBatch({
          plan_id: activePlanId,
          add_mika_packs: mika,
          add_vakum_packs: vakum,
          add_vakum_150_packs: vakum150
        })
        setBatchPreviewData(preview)
      } catch (err) {
        console.warn('Preview error:', err)
      } finally {
        setIsPreviewLoading(false)
      }
    }, 400)

    return () => clearTimeout(timer)
  }, [addMikaPacks, addVakumPacks, addVakum150Packs, showAddBatchModal, activePlanId, previewAdditionalBatch])

  // Eksekusi Terbitkan Tambahan Batch Baru
  const handleExecuteAddBatch = async () => {
    if (!batchPreviewData || batchPreviewData.delta?.total === 0) {
      setValidationError('Tambahan ini tidak menghasilkan kebutuhan QR baru.')
      return
    }

    setIsAddingBatch(true)
    setValidationError('')
    const reasonText = addReasonChoice === 'Lainnya' ? (customReason || 'Tambahan Produksi') : addReasonChoice

    try {
      const res = await addProductionBatch({
        plan_id: activePlanId,
        idempotency_key: addIdempKey,
        reason: reasonText,
        confirmed_delta_gilingan: batchPreviewData.delta.adonan,
        confirmed_delta_bumbu: batchPreviewData.delta.bumbu,
        confirmed_delta_kulit: batchPreviewData.delta.kulit,
        confirmed_delta_saos: batchPreviewData.delta.saos,
        add_mika_packs: parseInt(addMikaPacks, 10) || 0,
        add_vakum_packs: parseInt(addVakumPacks, 10) || 0,
        add_vakum_150_packs: parseInt(addVakum150Packs, 10) || 0
      })

      setAddBatchSuccess(true)
      try {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(40)
        }
      } catch {
        // ignore
      }
      await new Promise((resolve) => setTimeout(resolve, 600))

      setShowAddBatchModal(false)
      setAddBatchSuccess(false)
      setAddIdempKey('')

      if (res?.lots && res.lots.length > 0) {
        const printList = res.lots.map((l) => ({
          lotCode: l.lot_qr_code,
          title: l.lot_type?.startsWith('KULIT') ? 'BAL KULIT PANGSIT' : l.lot_type === 'BUMBU' ? 'KARUNG BUMBU SPARTA' : l.lot_type?.startsWith('SAOS') ? 'BAL SAOS' : 'WADAH ADONAN',
          detail: `${l.lot_type} - ${l.quantity} ${l.unit}`,
          weight: `${l.quantity} ${l.unit}`
        }))
        openBatchPrintModal(printList, `QR PRODUKSI TAMBAHAN (BATCH ${res.batch_no})`)
      }
    } catch (err) {
      setValidationError(err?.message || 'Gagal menerbitkan batch tambahan.')
    } finally {
      setIsAddingBatch(false)
    }
  }

  // Eksekusi Batalkan Batch
  const handleExecuteVoidBatch = async () => {
    if (!batchToVoid) return
    setIsVoiding(true)
    try {
      await voidBatch(batchToVoid.batch_no)
      setVoidBatchSuccess(true)
      try {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(40)
        }
      } catch {
        // ignore
      }
      await new Promise((resolve) => setTimeout(resolve, 600))
      setBatchToVoid(null)
      setVoidBatchSuccess(false)
    } catch (err) {
      setValidationError(err.message || 'Gagal membatalkan batch.')
      setBatchToVoid(null)
    } finally {
      setIsVoiding(false)
    }
  }

  // Eksekusi Cetak Batch QR Kemasan (Stiker 2-Line)
  const handlePrintPackagingBatch = async () => {
    if (isGeneratingPkg) return
    const meta = getFgProductMeta(selectedPkgType)
    const qty = Math.floor(Number(pkgBatchQty) || 0)
    if (qty < 1) {
      setPkgError('Jumlah batch cetak harus minimal 1 pack.')
      return
    }

    setIsGeneratingPkg(true)
    setPkgError('')
    setPkgSuccessMsg('')
    try {
      const createdLots = await generatePackagingLotsBatch({
        plan_id: activePlanId,
        product_type: selectedPkgType,
        batch_qty: qty
      })

      if (createdLots && createdLots.length > 0) {
        const printList = createdLots.map((l) => ({
          lotCode: l.lot_qr_code,
          title: meta.title,
          detail: meta.detail,
          weight: meta.weight
        }))
        openBatchPrintModal(printList, `LABEL KEMASAN ${meta.shortLabel.toUpperCase()}`)
        setPkgSuccessMsg(`${createdLots.length} label kemasan ${meta.shortLabel} berhasil diterbitkan.`)
        setTimeout(() => setPkgSuccessMsg(''), 4000)
      }
    } catch (err) {
      setPkgError(err?.message || 'Gagal menerbitkan batch kemasan.')
    } finally {
      setIsGeneratingPkg(false)
    }
  }

  // Daftar seluruh lot aktif yang sudah diterbitkan hari ini dibagi per kategori (kecualikan VOID & bahan baku OUT-*)
  const isPrintableProductionLot = (l) => {
    const st = String(l?.status || l?.current_status || '').toUpperCase()
    const code = String(l?.lotCode || l?.lot_qr_code || '').toUpperCase()
    return st !== 'VOID' && st !== 'CANCELLED' && !l?.isRawMaterial && !code.startsWith('OUT-')
  }
  const todayDoughLots = filterAndSortLots(doughLots, 'TODAY', 'OPERATOR').filter(isPrintableProductionLot)
  const todaySeasoningLots = filterAndSortLots(seasoningLots, 'TODAY', 'OPERATOR').filter(isPrintableProductionLot)
  const todayWrapperLots = filterAndSortLots(wrapperLots, 'TODAY', 'OPERATOR').filter(isPrintableProductionLot)
  const todaySauceLots = filterAndSortLots(sauceLots, 'TODAY', 'OPERATOR').filter(isPrintableProductionLot)
  const todayFgLots = filterAndSortLots(finishedGoodsLots, 'TODAY', 'OPERATOR').filter(isPrintableProductionLot)

  // Hitungan progres cetak label kemasan produk jadi
  const printedMikaLots = todayFgLots.filter(
    (f) => (f.type === 'FG_MIKA' || f.lot_type === 'FG_MIKA') && f.status !== 'VOID' && f.status !== 'CANCELLED'
  )
  const printedVakumLots = todayFgLots.filter(
    (f) => (f.type === 'FG_VAKUM' || f.lot_type === 'FG_VAKUM') && f.status !== 'VOID' && f.status !== 'CANCELLED'
  )
  const printedVakum150Lots = todayFgLots.filter(
    (f) => (f.type === 'FG_VAKUM_150' || f.lot_type === 'FG_VAKUM_150') && f.status !== 'VOID' && f.status !== 'CANCELLED'
  )

  const targetMikaPacks = (dailyPlan?.orderMika || 0) + (dailyPlan?.bumperMika || 0) || (parseInt(form.mikaTotal, 10) || 0)
  const targetVakumPacks = (dailyPlan?.orderVakum || 0) + (dailyPlan?.bumperVakum || 0) || (parseInt(form.vakumTotal, 10) || 0)
  const targetVakum150Packs = (dailyPlan?.orderVakum150 || 0) + (dailyPlan?.bumperVakum150 || 0)

  const remainingMikaPacks = Math.max(0, targetMikaPacks - printedMikaLots.length)
  const remainingVakumPacks = Math.max(0, targetVakumPacks - printedVakumLots.length)
  const remainingVakum150Packs = Math.max(0, targetVakum150Packs - printedVakum150Lots.length)

  const selectedPkgMeta = getFgProductMeta(selectedPkgType)
  const selectedRemainingPacks =
    selectedPkgType === 'FG_MIKA'
      ? remainingMikaPacks
      : selectedPkgType === 'FG_VAKUM_150'
      ? remainingVakum150Packs
      : remainingVakumPacks

  // Struktur data lot cetak ulang
  const allReprintLots = useMemo(() => {
    const list = []

    todayDoughLots.forEach((l) => {
      list.push({
        lotCode: l.lotCode || l.lot_qr_code,
        category: 'DAGING',
        title: 'Gilingan',
        detail: `${l.quantity || 20} kg adonan`,
        weight: `${l.quantity || 20} kg`
      })
    })

    todayWrapperLots.forEach((l) => {
      const is7cm = l.type === 'KULIT_7CM' || l.lot_type === 'KULIT_7CM'
      list.push({
        lotCode: l.lotCode || l.lot_qr_code,
        category: 'KULIT',
        title: is7cm ? 'Kulit 7cm' : 'Kulit 9cm',
        detail: `${l.balQty || 1} Bal kulit (${is7cm ? '7 cm' : '9 cm'})`,
        weight: `${(l.balQty || 1) * 15} kg`
      })
    })

    todaySeasoningLots.forEach((l) => {
      list.push({
        lotCode: l.lotCode || l.lot_qr_code,
        category: 'BUMBU',
        title: 'Bumbu',
        detail: 'Bumbu racik 20 gilingan',
        weight: '1 Karung'
      })
    })

    todaySauceLots.forEach((l) => {
      const isVakum = l.type === 'MINI' || l.lot_type === 'SAOS_VAKUM' || l.lot_type === 'SAOS_MINI'
      list.push({
        lotCode: l.lotCode || l.lot_qr_code,
        category: 'SAOS',
        title: isVakum ? 'Saos Vakum' : 'Saos Mika',
        detail: `${l.balQty || 1} Bal saos (${isVakum ? '200 sachet' : '50 pouch'})`,
        weight: '1 Bal kemasan'
      })
    })

    todayFgLots.forEach((l) => {
      const meta = getFgProductMeta(l.type || l.lot_type || l.lotCode || l.lot_qr_code)
      list.push({
        lotCode: l.lotCode || l.lot_qr_code,
        category: 'KEMASAN',
        title: `${meta.name} (${meta.weight})`,
        detail: meta.detail,
        weight: meta.weight
      })
    })

    return list
  }, [todayDoughLots, todayWrapperLots, todaySeasoningLots, todaySauceLots, todayFgLots])

  const totalIssuedCount = allReprintLots.length

  // Filter daftar lot cetak ulang berdasarkan chip kategori yang aktif
  const filteredReprintLots = useMemo(() => {
    if (activeCategoryTab === 'ALL') return allReprintLots
    return allReprintLots.filter((item) => item.category === activeCategoryTab)
  }, [allReprintLots, activeCategoryTab])

  // Pengelompokan baris lot identik berurutan
  const groupedReprintRanges = useMemo(() => {
    const groups = []
    for (const lot of filteredReprintLots) {
      const lastGroup = groups[groups.length - 1]
      if (
        lastGroup &&
        lastGroup.category === lot.category &&
        lastGroup.title === lot.title &&
        lastGroup.detail === lot.detail
      ) {
        lastGroup.lots.push(lot)
      } else {
        groups.push({
          key: lot.lotCode,
          category: lot.category,
          title: lot.title,
          detail: lot.detail,
          lots: [lot]
        })
      }
    }
    return groups
  }, [filteredReprintLots])

  const visibleReprintRanges = showAllRows
    ? groupedReprintRanges
    : groupedReprintRanges.slice(0, 5)

  const hasMoreRows = groupedReprintRanges.length > 5
  const remainingRowsCount = groupedReprintRanges.length - 5

  const isAllFilteredSelected =
    filteredReprintLots.length > 0 &&
    filteredReprintLots.every((l) => selectedLotCodes.has(l.lotCode))

  const toggleSelectAllFiltered = () => {
    setSelectedLotCodes((prev) => {
      const next = new Set(prev)
      if (isAllFilteredSelected) {
        filteredReprintLots.forEach((l) => next.delete(l.lotCode))
      } else {
        filteredReprintLots.forEach((l) => next.add(l.lotCode))
      }
      return next
    })
  }

  const toggleSelectLot = (code) => {
    setSelectedLotCodes((prev) => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })
  }

  const toggleSelectRange = (rangeLots) => {
    const isAllRangeSelected = rangeLots.every((l) => selectedLotCodes.has(l.lotCode))
    setSelectedLotCodes((prev) => {
      const next = new Set(prev)
      if (isAllRangeSelected) {
        rangeLots.forEach((l) => next.delete(l.lotCode))
      } else {
        rangeLots.forEach((l) => next.add(l.lotCode))
      }
      return next
    })
  }

  const toggleExpandRange = (groupKey) => {
    setExpandedRanges((prev) => {
      const next = new Set(prev)
      if (next.has(groupKey)) next.delete(groupKey)
      else next.add(groupKey)
      return next
    })
  }

  const handlePrintSelected = () => {
    const selectedLots = allReprintLots.filter((l) => selectedLotCodes.has(l.lotCode))
    if (selectedLots.length > 0) {
      openBatchPrintModal(selectedLots, 'CETAK ULANG QR')
    }
  }

  const filterChips = [
    { id: 'ALL', label: 'Semua' },
    { id: 'KEMASAN', label: 'Kemasan' },
    { id: 'DAGING', label: 'Daging' },
    { id: 'KULIT', label: 'Kulit' },
    { id: 'BUMBU', label: 'Bumbu' },
    { id: 'SAOS', label: 'Saos' }
  ]

  const handleChipKeyDown = (e, index) => {
    let nextIndex = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault()
      nextIndex = (index + 1) % filterChips.length
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      nextIndex = (index - 1 + filterChips.length) % filterChips.length
    } else if (e.key === 'Home') {
      e.preventDefault()
      nextIndex = 0
    } else if (e.key === 'End') {
      e.preventDefault()
      nextIndex = filterChips.length - 1
    }

    if (nextIndex >= 0 && filterChips[nextIndex]) {
      setActiveCategoryTab(filterChips[nextIndex].id)
      const buttons = chipContainerRef.current?.querySelectorAll('button[role="tab"]')
      buttons?.[nextIndex]?.focus()
    }
  }

  // Accessibility dialog handler for bottom sheets
  useEffect(() => {
    const isAnyModalOpen = showPublishModal || showAddBatchModal || Boolean(batchToVoid)
    if (!isAnyModalOpen) return

    lockBodyScroll()

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (showPublishModal && !isPublishing) setShowPublishModal(false)
        if (showAddBatchModal && !isAddingBatch) setShowAddBatchModal(false)
        if (batchToVoid && !isVoiding) setBatchToVoid(null)
        if (triggerRef.current) {
          triggerRef.current.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      unlockBodyScroll()
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [showPublishModal, showAddBatchModal, batchToVoid, isPublishing, isAddingBatch, isVoiding])

  const totalTargetPacks = (metrics.totalMika || 0) + (metrics.totalVakum || 0) + (metrics.totalVakum150 || 0)
  const totalPrintedPkg = printedMikaLots.length + printedVakumLots.length + printedVakum150Lots.length

  return (
    <div className="w-full space-y-4 pb-4 md:pb-0 select-none">
      {/* 0. Strip Metrik Terpadu (4 Kartu KPI — Center of Information) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EDE8DF] shadow-2xs flex flex-col justify-between">
          <div className="text-xs font-medium text-[#556575]">Target kemasan</div>
          <div className="mt-2 text-xl sm:text-2xl font-semibold tabular-nums text-[#3A6B80] leading-none">
            {totalTargetPacks}
          </div>
          <div className="mt-2 pt-2 border-t border-[#EDE8DF] grid grid-cols-3 divide-x divide-[#EDE8DF] text-center">
            <div className="px-0.5 sm:px-1">
              <span className="text-[10px] text-[#556575] block leading-tight whitespace-nowrap">Mika</span>
              <span className="text-xs font-semibold text-[#2C3E50] tabular-nums block mt-0.5">{metrics.totalMika}</span>
            </div>
            <div className="px-0.5 sm:px-1">
              <span className="text-[10px] text-[#556575] block leading-tight whitespace-nowrap">
                <span className="sm:hidden">V.25</span>
                <span className="hidden sm:inline">Vakum 25</span>
              </span>
              <span className="text-xs font-semibold text-[#2C3E50] tabular-nums block mt-0.5">{metrics.totalVakum}</span>
            </div>
            <div className="px-0.5 sm:px-1">
              <span className="text-[10px] text-[#556575] block leading-tight whitespace-nowrap">
                <span className="sm:hidden">V.150</span>
                <span className="hidden sm:inline">Vakum 150</span>
              </span>
              <span className="text-xs font-semibold text-[#2C3E50] tabular-nums block mt-0.5">{metrics.totalVakum150}</span>
            </div>
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EDE8DF] shadow-2xs flex flex-col justify-between">
          <div className="text-xs font-medium text-[#556575]">Target gilingan</div>
          <div className="mt-2 text-xl sm:text-2xl font-semibold tabular-nums text-[#2C3E50] leading-none">
            {plannedGilingan}
          </div>
          <div className="text-xs text-[#556575] mt-1">adonan produksi hari ini</div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EDE8DF] shadow-2xs flex flex-col justify-between">
          <div className="text-xs font-medium text-[#556575]">QR produksi</div>
          <div className="mt-2 text-xl sm:text-2xl font-semibold tabular-nums text-[#3A6B80] leading-none">
            {isPublished ? totalIssuedCount : totalLotsToIssue}
          </div>
          <div className="text-xs text-[#556575] mt-1 tabular-nums">
            {isPublished ? `Terkunci · ${planBatches.length || 1} batch` : 'Siap diterbitkan'}
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EDE8DF] shadow-2xs flex flex-col justify-between">
          <div className="text-xs font-medium text-[#556575]">QR kemasan</div>
          <div className="mt-2 text-xl sm:text-2xl font-semibold tabular-nums text-[#216347] leading-none">
            {totalPrintedPkg}
          </div>
          <div className="text-xs text-[#556575] mt-1 tabular-nums">
            dari {totalTargetPacks} pack target
          </div>
        </div>
      </div>

      {/* 1. Bar Navigasi 3 Tab Konsisten + Pill Tanggal Format Indonesia */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 w-full">
        <div
          role="tablist"
          aria-label="Navigasi Rencana Produksi"
          className="grid grid-cols-3 sm:flex sm:items-center sm:gap-1.5 bg-white sm:bg-transparent rounded-2xl sm:rounded-none border sm:border-0 border-[#EDE8DF] overflow-hidden sm:overflow-visible w-full sm:w-auto"
        >
          {[
            { value: 'PLAN', label: 'Rencana' },
            { value: 'PACKAGING', label: 'QR Kemasan' },
            {
              value: 'REPRINT',
              label: totalIssuedCount > 0 ? `Cetak Ulang (${totalIssuedCount})` : 'Cetak Ulang'
            }
          ].map((tab, idx) => {
            const isActive = activeMainSegment === tab.value
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveMainSegment(tab.value)
                  setValidationError('')
                }}
                className={`relative pt-2.5 pb-3.5 sm:py-0 sm:h-8 sm:px-3.5 sm:rounded-full sm:border text-xs font-semibold cursor-pointer transition-colors flex items-center justify-center whitespace-nowrap ${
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
                <span>{tab.label}</span>
                {isActive && (
                  <span className="sm:hidden absolute bottom-1.5 left-5 right-5 h-1 rounded-full bg-[#3A6B80]" />
                )}
              </button>
            )
          })}
        </div>

        <div className={`${(!isPublished && !isDraftSaving) ? 'hidden sm:flex' : 'flex'} items-center justify-end gap-2 text-xs text-[#556575] tabular-nums shrink-0`}>
          <span className="hidden sm:inline-flex px-3 py-1.5 rounded-xl bg-white border border-[#EDE8DF] text-xs font-medium text-[#2C3E50] shadow-2xs whitespace-nowrap">
            Tanggal: {todayIndoLabel}
          </span>
          {!isPublished && isDraftSaving && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#556575]">
              <Loader2 className="w-3 h-3 animate-spin text-[#3A6B80]" />
              <span>Menyimpan...</span>
            </span>
          )}
          {isPublished && (
            <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#EEF5F9] text-[#2A5266] border border-[#CBDDE6] text-[11px] sm:text-xs font-semibold whitespace-nowrap">
              <Lock className="w-3.5 h-3.5" />
              <span>Terkunci · {totalIssuedCount} QR</span>
            </span>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SEGMEN 1: RENCANA PRODUKSI (Lebar Penuh, Terfokus)                        */}
      {/* ========================================================================= */}
      {activeMainSegment === 'PLAN' && (
        <Card className="w-full border-[#EDE8DF] bg-white shadow-2xs">
          <CardContent className="p-4 sm:p-5 space-y-5">
            {/* Banner Rencana Diterbitkan (Hanya saat terkunci) */}
            {isPublished && (
              <div
                role="status"
                aria-live="polite"
                className="p-3 bg-[#EEF5F9] border border-[#D1E4EF] rounded-xl flex items-center justify-between gap-2 shadow-2xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-[#3A6B80] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-[#2C3E50] block truncate">
                      {totalIssuedCount} QR Diterbitkan
                    </span>
                    <span className="text-[11px] text-[#556575] block truncate">
                      Pukul {formatTime(publishedAt) || 'Hari Ini'} oleh {publishedBy || 'PPIC Ayu'}
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white text-[#3A6B80] border border-[#D1E4EF] shrink-0">
                  {planBatches.length || 1} Batch
                </span>
              </div>
            )}

            {/* ① LANGKAH 1: Target Pesanan (Tabel Mika/Vakum Ringkas) */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#3A6B80] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <h2 className="text-sm font-semibold text-[#2C3E50]">
                  Target pesanan
                </h2>
              </div>

              <div className="border border-[#EDE8DF] rounded-xl overflow-hidden bg-white shadow-2xs">
                {/* Header Tabel */}
                <div className="grid grid-cols-12 bg-[#F5F1EB] text-[11px] font-bold text-[#2C3E50] p-2 border-b border-[#EDE8DF] text-center">
                  <span className="col-span-3 text-left pl-1">Kategori</span>
                  <span className="col-span-3">Mika (50)</span>
                  <span className="col-span-3">Vakum (25)</span>
                  <span className="col-span-3">Vakum (150)</span>
                </div>

                {/* Baris 1: Pesanan Pembeli */}
                <div className="grid grid-cols-12 items-center p-2 border-b border-[#EDE8DF] gap-2 bg-white">
                  <div className="col-span-3 pl-1">
                    <span className="text-xs font-bold text-[#2C3E50] block leading-tight">
                      Pesanan Pembeli
                    </span>
                  </div>
                  <div className="col-span-3">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Pesanan pembeli, Mika"
                      disabled={isInputDisabled}
                      value={form.orderMika}
                      placeholder="0"
                      onChange={(e) => handleChange('orderMika', e.target.value)}
                      className={`w-full h-10 px-2 border rounded-lg text-xs tabular-nums font-bold text-[#2C3E50] text-center focus-visible:outline-none transition shadow-2xs ${
                        isInputDisabled ? 'bg-[#F5F1EB]/50 border-[#EDE8DF] cursor-not-allowed opacity-80' : 'bg-white border-[#EDE8DF] focus-visible:border-[#3A6B80]'
                      }`}
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Pesanan pembeli, Vakum 25"
                      disabled={isInputDisabled}
                      value={form.orderVakum}
                      placeholder="0"
                      onChange={(e) => handleChange('orderVakum', e.target.value)}
                      className={`w-full h-10 px-2 border rounded-lg text-xs tabular-nums font-bold text-[#2C3E50] text-center focus-visible:outline-none transition shadow-2xs ${
                        isInputDisabled ? 'bg-[#F5F1EB]/50 border-[#EDE8DF] cursor-not-allowed opacity-80' : 'bg-white border-[#EDE8DF] focus-visible:border-[#3A6B80]'
                      }`}
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Pesanan pembeli, Vakum 150"
                      disabled={isInputDisabled}
                      value={form.orderVakum150}
                      placeholder="0"
                      onChange={(e) => handleChange('orderVakum150', e.target.value)}
                      className={`w-full h-10 px-2 border rounded-lg text-xs tabular-nums font-bold text-[#2C3E50] text-center focus-visible:outline-none transition shadow-2xs ${
                        isInputDisabled ? 'bg-[#F5F1EB]/50 border-[#EDE8DF] cursor-not-allowed opacity-80' : 'bg-white border-[#EDE8DF] focus-visible:border-[#3A6B80]'
                      }`}
                    />
                  </div>
                </div>

                {/* Baris 2: Cadangan Freezer */}
                <div className="grid grid-cols-12 items-center p-2 border-b border-[#EDE8DF] gap-2 bg-white">
                  <div className="col-span-3 pl-1">
                    <span className="text-xs font-bold text-[#2C3E50] block leading-tight">
                      Cadangan Freezer
                    </span>
                  </div>
                  <div className="col-span-3">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Cadangan freezer, Mika"
                      disabled={isInputDisabled}
                      value={form.bumperMika}
                      placeholder="0"
                      onChange={(e) => handleChange('bumperMika', e.target.value)}
                      className={`w-full h-10 px-2 border rounded-lg text-xs tabular-nums font-bold text-[#2C3E50] text-center focus-visible:outline-none transition shadow-2xs ${
                        isInputDisabled ? 'bg-[#F5F1EB]/50 border-[#EDE8DF] cursor-not-allowed opacity-80' : 'bg-white border-[#EDE8DF] focus-visible:border-[#3A6B80]'
                      }`}
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Cadangan freezer, Vakum 25"
                      disabled={isInputDisabled}
                      value={form.bumperVakum}
                      placeholder="0"
                      onChange={(e) => handleChange('bumperVakum', e.target.value)}
                      className={`w-full h-10 px-2 border rounded-lg text-xs tabular-nums font-bold text-[#2C3E50] text-center focus-visible:outline-none transition shadow-2xs ${
                        isInputDisabled ? 'bg-[#F5F1EB]/50 border-[#EDE8DF] cursor-not-allowed opacity-80' : 'bg-white border-[#EDE8DF] focus-visible:border-[#3A6B80]'
                      }`}
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Cadangan freezer, Vakum 150"
                      disabled={isInputDisabled}
                      value={form.bumperVakum150}
                      placeholder="0"
                      onChange={(e) => handleChange('bumperVakum150', e.target.value)}
                      className={`w-full h-10 px-2 border rounded-lg text-xs tabular-nums font-bold text-[#2C3E50] text-center focus-visible:outline-none transition shadow-2xs ${
                        isInputDisabled ? 'bg-[#F5F1EB]/50 border-[#EDE8DF] cursor-not-allowed opacity-80' : 'bg-white border-[#EDE8DF] focus-visible:border-[#3A6B80]'
                      }`}
                    />
                  </div>
                </div>

                {/* Baris 3: Total Target */}
                <div className="grid grid-cols-12 items-center p-2 bg-[#F5F1EB] text-center font-bold text-xs text-[#2C3E50]">
                  <span className="col-span-3 text-left pl-1">Total Target</span>
                  <span className="col-span-3 tabular-nums text-[#2C3E50]">
                    {metrics.totalMika} pack
                  </span>
                  <span className="col-span-3 tabular-nums text-[#2C3E50]">
                    {metrics.totalVakum} pack
                  </span>
                  <span className="col-span-3 tabular-nums text-[#2C3E50]">
                    {metrics.totalVakum150} pack
                  </span>
                </div>
              </div>
            </div>

            {/* ② LANGKAH 2: Kebutuhan QR (4 Kartu Stasiun Bahan Kontekstual) */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-brand-blue-dark text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <h2 className="text-sm font-semibold text-text-primary">
                  Kebutuhan QR
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* 1. Adonan Daging */}
                <div className="bg-[#FAF8F4]/80 border border-[#EDE8DF] rounded-2xl p-3.5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[#FDF2F2] border border-[#F6D5D4] text-[#B43C38] flex items-center justify-center shrink-0">
                        <Beef className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs sm:text-sm font-semibold text-[#2C3E50] block">
                          Adonan Daging
                        </span>
                        <span className="text-[11px] text-[#556575] block">
                          Gilingan adonan · ~19 kg/gil
                        </span>
                      </div>
                    </div>
                    {plannedGilingan > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#EEF5F9] text-[#3A6B80] border border-[#CBDDE6] tabular-nums shrink-0">
                        {plannedGilingan} QR
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    <MaterialRow
                      field="gilingan"
                      name="Gilingan"
                      count={plannedGilingan}
                      unit="gil"
                      value={form.gilingan}
                      isPublished={isPublished}
                      isInputDisabled={isInputDisabled}
                      onStep={handleStep}
                      onChange={handleChange}
                    />
                  </div>
                </div>

                {/* 2. Bumbu Sparta */}
                <div className="bg-[#FAF8F4]/80 border border-[#EDE8DF] rounded-2xl p-3.5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[#FAF4E6] border border-[#F0E1BE] text-[#8F6A16] flex items-center justify-center shrink-0">
                        <CookingPot className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs sm:text-sm font-semibold text-[#2C3E50] block">
                          Bumbu Sparta
                        </span>
                        <span className="text-[11px] text-[#556575] block">
                          Racikan bumbu · 20 kresek/krg
                        </span>
                      </div>
                    </div>
                    {plannedKarung > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#EEF5F9] text-[#3A6B80] border border-[#CBDDE6] tabular-nums shrink-0">
                        {plannedKarung} QR
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    <MaterialRow
                      field="bumbu"
                      name="Bumbu"
                      count={plannedKarung}
                      unit="krg"
                      value={form.bumbu}
                      isPublished={isPublished}
                      isInputDisabled={isInputDisabled}
                      onStep={handleStep}
                      onChange={handleChange}
                    />
                  </div>
                </div>

                {/* 3. Kulit Pangsit */}
                <div className="bg-[#FAF8F4]/80 border border-[#EDE8DF] rounded-2xl p-3.5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[#F7F3EA] border border-[#E8DEC8] text-[#7D5E2A] flex items-center justify-center shrink-0">
                        <Layers className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs sm:text-sm font-semibold text-[#2C3E50] block">
                          Kulit Pangsit
                        </span>
                        <span className="text-[11px] text-[#556575] block">
                          Lembaran kulit · 15 kg/bal
                        </span>
                      </div>
                    </div>
                    {plannedKulit > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#EEF5F9] text-[#3A6B80] border border-[#CBDDE6] tabular-nums shrink-0">
                        {plannedKulit} QR
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    {isDetailed ? (
                      <>
                        <MaterialRow
                          field="kulit9cm"
                          name="Kulit 9cm"
                          sublabel="Untuk Mika 50"
                          count={plannedKulit9cm}
                          unit="bal"
                          value={form.kulit9cm}
                          isPublished={isPublished}
                          isInputDisabled={isInputDisabled}
                          onStep={handleStep}
                          onChange={handleChange}
                        />
                        <MaterialRow
                          field="kulit7cm"
                          name="Kulit 7cm"
                          sublabel="Untuk Vakum 25 & 150"
                          count={plannedKulit7cm}
                          unit="bal"
                          value={form.kulit7cm}
                          isPublished={isPublished}
                          isInputDisabled={isInputDisabled}
                          onStep={handleStep}
                          onChange={handleChange}
                        />
                      </>
                    ) : (
                      <MaterialRow
                        field="kulit"
                        name="Kulit Pangsit"
                        count={plannedKulit}
                        unit="bal"
                        value={form.kulit}
                        isPublished={isPublished}
                        isInputDisabled={isInputDisabled}
                        onStep={handleStep}
                        onChange={handleChange}
                      />
                    )}
                  </div>
                </div>

                {/* 4. Saos Dimsum */}
                <div className="bg-[#FAF8F4]/80 border border-[#EDE8DF] rounded-2xl p-3.5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[#FEF3EC] border border-[#F9D8C2] text-[#B54708] flex items-center justify-center shrink-0">
                        <Droplets className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs sm:text-sm font-semibold text-[#2C3E50] block">
                          Saos Dimsum
                        </span>
                        <span className="text-[11px] text-[#556575] block">
                          Pouch &amp; sachet kemasan bal
                        </span>
                      </div>
                    </div>
                    {plannedSaos > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#EEF5F9] text-[#3A6B80] border border-[#CBDDE6] tabular-nums shrink-0">
                        {plannedSaos} QR
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    {isDetailed ? (
                      <>
                        <MaterialRow
                          field="saosMika"
                          name="Saos Mika"
                          sublabel="Untuk Mika 50"
                          count={plannedSaosMika}
                          unit="bal"
                          value={form.saosMika}
                          isPublished={isPublished}
                          isInputDisabled={isInputDisabled}
                          onStep={handleStep}
                          onChange={handleChange}
                        />
                        <MaterialRow
                          field="saosVakum"
                          name="Saos Vakum"
                          sublabel="Untuk Vakum 25 & 150"
                          count={plannedSaosVakum}
                          unit="bal"
                          value={form.saosVakum}
                          isPublished={isPublished}
                          isInputDisabled={isInputDisabled}
                          onStep={handleStep}
                          onChange={handleChange}
                        />
                      </>
                    ) : (
                      <MaterialRow
                        field="saos"
                        name="Saos Dimsum"
                        count={plannedSaos}
                        unit="bal"
                        value={form.saos}
                        isPublished={isPublished}
                        isInputDisabled={isInputDisabled}
                        onStep={handleStep}
                        onChange={handleChange}
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Aksi Penerbitan: Ringkas berdampingan pada PC, Sticky di mobile */}
            <div className="pt-2 space-y-3">
              {validationError && (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="flex items-center gap-2 p-2.5 bg-[#FDEDEC] border border-[#FADBD8] rounded-xl text-[#9F2F2D] text-xs font-semibold"
                >
                  <AlertCircle className="w-4 h-4 text-[#E8352D] shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}

              <div className="sticky bottom-16 lg:static left-0 right-0 z-20 lg:z-auto bg-white/95 lg:bg-[#EEF5F9] lg:border lg:border-[#CBDDE6] lg:rounded-xl border-t border-[#EDE8DF] p-3 lg:p-3.5 -mx-4 -mb-4 lg:mx-0 lg:mb-0 shadow-[0_-4px_16px_rgba(44,62,80,0.06)] lg:shadow-none pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div className="flex items-center justify-between lg:block">
                  <span className="text-xs font-medium text-[#556575] lg:text-[#2A5266] block">
                    Total QR produksi
                  </span>
                  <span className="text-lg lg:text-xl font-semibold text-[#3A6B80] tabular-nums leading-tight">
                    {totalLotsToIssue} QR
                  </span>
                </div>

                {isAuthorized ? (
                  !isPublished ? (
                    <button
                      type="button"
                      disabled={totalLotsToIssue === 0}
                      onClick={handleOpenPublishConfirm}
                      className="w-full lg:w-auto min-h-[44px] h-11 px-5 rounded-xl bg-[#4685ac] hover:bg-[#3A6B80] active:scale-[0.98] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 ease-out cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none shrink-0"
                    >
                      <Printer className="w-4 h-4 text-white" />
                      <span>Terbitkan {totalLotsToIssue} QR</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleOpenAddBatchModal}
                      className="w-full lg:w-auto min-h-[44px] h-11 px-5 rounded-xl bg-[#4685ac] hover:bg-[#3A6B80] active:scale-[0.98] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 ease-out cursor-pointer focus-visible:outline-none shrink-0"
                    >
                      <PlusCircle className="w-4 h-4 text-white" />
                      <span>Tambah Batch Baru</span>
                    </button>
                  )
                ) : (
                  <span className="text-xs text-[#556575] font-medium">
                    Mode baca (khusus PPIC)
                  </span>
                )}
              </div>
            </div>

            {/* DAFTAR BATCH PENERBITAN (Jika sudah ada batch terbit) */}
            {isPublished && planBatches.length > 0 && (
              <div className="space-y-2.5 pt-3 border-t border-[#EDE8DF]">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#3A6B80]" />
                  <h2 className="text-sm font-semibold text-[#2C3E50]">
                    Riwayat batch produksi
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                  {planBatches.map((batch) => {
                    const isVoid = batch.status === 'VOID'
                    const counts = batch.counts || {}
                    const batchTotal = counts.total || (counts.adonan || 0) + (counts.bumbu || 0) + (counts.kulit || 0) + (counts.saos || 0)

                    return (
                      <div
                        key={batch.batch_no}
                        className={`p-3 rounded-xl border transition-colors ${
                          isVoid
                            ? 'bg-[#F5F1EB]/50 border-[#EDE8DF] opacity-60'
                            : 'bg-white border-[#EDE8DF]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className={`text-xs font-semibold ${isVoid ? 'line-through text-[#556575]' : 'text-[#2C3E50]'}`}>
                                Batch {batch.batch_no}
                              </span>
                              {isVoid ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#FDEDEC] text-[#9F2F2D] border border-[#FADBD8]">
                                  DIBATALKAN
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#EEF5F9] text-[#3A6B80] border border-[#D1E4EF]">
                                  {batchTotal} QR
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#556575] mt-0.5">
                              Pukul {formatTime(batch.created_at)} · {batch.created_by || 'PPIC'}
                            </p>
                          </div>

                          {/* Aksi Batalkan Batch */}
                          {!isVoid && isAuthorized && batch.is_voidable && (
                            <div>
                              <button
                                type="button"
                                onClick={() => setBatchToVoid(batch)}
                                className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-[#E8352D] hover:bg-[#FDEDEC] rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Batalkan</span>
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Breakdown per Tipe QR */}
                        {!isVoid && (
                          <div className="flex items-center gap-1.5 flex-wrap mt-2 pt-2 border-t border-[#EDE8DF]/70 text-[11px] text-[#556575]">
                            {counts.adonan > 0 && <span className="px-1.5 py-0.5 rounded bg-[#F5F1EB] border border-[#EDE8DF]">{counts.adonan} Gilingan</span>}
                            {counts.bumbu > 0 && <span className="px-1.5 py-0.5 rounded bg-[#F5F1EB] border border-[#EDE8DF]">{counts.bumbu} Bumbu</span>}
                            {counts.kulit > 0 && <span className="px-1.5 py-0.5 rounded bg-[#F5F1EB] border border-[#EDE8DF]">{counts.kulit} Kulit</span>}
                            {counts.saos > 0 && <span className="px-1.5 py-0.5 rounded bg-[#F5F1EB] border border-[#EDE8DF]">{counts.saos} Saos</span>}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* SEGMEN 2: CETAK QR KEMASAN PRODUK JADI (Tab Terfokus)                      */}
      {/* ========================================================================= */}
      {activeMainSegment === 'PACKAGING' && (
        <Card className="w-full border-[#EDE8DF] bg-white shadow-2xs">
          <CardContent className="p-4 sm:p-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Kiri: Progres Kemasan (3 SKU) */}
              <div className="lg:col-span-6 space-y-2.5">
                <span className="text-xs font-semibold text-[#2C3E50] block">
                  Pilih SKU kemasan
                </span>
                <div className="grid grid-cols-3 lg:grid-cols-1 gap-2 text-xs">
                  {[
                    { type: 'FG_MIKA', label: 'Dimsum Mika', shortLabel: 'Mika (50)', spec: '50 pcs / mika', printed: printedMikaLots.length, target: targetMikaPacks },
                    { type: 'FG_VAKUM', label: 'Dimsum Vakum', shortLabel: 'Vakum (25)', spec: '25 pcs / pack', printed: printedVakumLots.length, target: targetVakumPacks },
                    { type: 'FG_VAKUM_150', label: 'Dimsum Vakum 150', shortLabel: 'Vakum (150)', spec: '150 pcs / pack', printed: printedVakum150Lots.length, target: targetVakum150Packs }
                  ].map((opt) => (
                    <button
                      key={opt.type}
                      type="button"
                      onClick={() => {
                        setSelectedPkgType(opt.type)
                        setPkgError('')
                      }}
                      className={`p-2.5 sm:p-3 rounded-xl border text-left transition cursor-pointer flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1 ${
                        selectedPkgType === opt.type
                          ? 'bg-[#EEF5F9] border-[#3A6B80] ring-1 ring-[#3A6B80]'
                          : 'bg-[#FAF8F4] border-[#EDE8DF] hover:bg-[#F5F1EB]'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="lg:hidden text-[11px] font-semibold text-[#2C3E50] block truncate">{opt.shortLabel}</span>
                        <span className="hidden lg:block text-xs font-semibold text-[#2C3E50] truncate">{opt.label}</span>
                        <span className="hidden lg:block text-[11px] text-[#556575]">{opt.spec}</span>
                      </div>
                      <div className="tabular-nums shrink-0">
                        <span className="text-sm sm:text-base font-bold text-[#2C3E50]">
                          {opt.printed}
                          <span className="text-[11px] font-normal text-[#556575]"> / {opt.target}</span>
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Kanan: Kontrol Jumlah Batch Cetak & CTA Tunggal */}
              <div className="lg:col-span-6 space-y-3.5">
                <div className="space-y-2.5 p-3.5 bg-[#FAF8F4] rounded-2xl border border-[#EDE8DF]">
                  <span className="text-xs font-semibold text-[#2C3E50] block">
                    Jumlah cetak batch ({selectedPkgMeta.shortLabel})
                  </span>

                  <div className="grid grid-cols-3 gap-2">
                    {[50, 100].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPkgBatchQty(preset)}
                        className={`min-h-[44px] text-xs font-semibold rounded-xl border transition cursor-pointer ${
                          pkgBatchQty === preset
                            ? 'bg-[#3A6B80] text-white border-[#3A6B80] shadow-xs'
                            : 'bg-white text-[#2C3E50] border-[#EDE8DF] hover:bg-[#F5F1EB]'
                        }`}
                      >
                        {preset} Pack
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedRemainingPacks > 0) setPkgBatchQty(selectedRemainingPacks)
                      }}
                      disabled={selectedRemainingPacks <= 0}
                      className="min-h-[44px] text-xs font-semibold rounded-xl bg-white text-[#2C3E50] border border-[#EDE8DF] hover:bg-[#F5F1EB] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer truncate px-1"
                    >
                      Sisa ({selectedRemainingPacks})
                    </button>
                  </div>

                  {/* Stepper Manual */}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs font-medium text-[#556575]">Atur manual</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={pkgBatchQty <= 2}
                        onClick={() => setPkgBatchQty((q) => Math.max(2, q - 2))}
                        className="w-10 h-10 rounded-xl bg-white border border-[#EDE8DF] flex items-center justify-center font-bold text-[#2C3E50] hover:bg-[#F5F1EB] disabled:opacity-40 cursor-pointer"
                      >
                        -2
                      </button>
                      <input
                        type="number"
                        min="2"
                        step="2"
                        value={pkgBatchQty}
                        onChange={(e) => {
                          const val = Math.max(0, parseInt(e.target.value, 10) || 0)
                          setPkgBatchQty(val)
                        }}
                        className="w-20 h-10 text-center font-bold tabular-nums text-sm bg-white border border-[#EDE8DF] rounded-xl text-[#2C3E50] focus:outline-none focus:border-[#3A6B80]"
                      />
                      <button
                        type="button"
                        onClick={() => setPkgBatchQty((q) => q + 2)}
                        className="w-10 h-10 rounded-xl bg-white border border-[#EDE8DF] flex items-center justify-center font-bold text-[#2C3E50] hover:bg-[#F5F1EB] cursor-pointer"
                      >
                        +2
                      </button>
                    </div>
                  </div>
                </div>

                {/* Pesan Feedback */}
                {pkgError && (
                  <div role="alert" className="p-2.5 bg-[#FDEDEC] border border-[#FADBD8] rounded-xl text-[#9F2F2D] text-xs font-semibold">
                    {pkgError}
                  </div>
                )}
                {pkgSuccessMsg && (
                  <div role="status" className="p-2.5 bg-[#EAF5EE] border border-[#CBEAD6] rounded-xl text-[#2F7D5B] text-xs font-semibold">
                    {pkgSuccessMsg}
                  </div>
                )}

                {/* Tombol Cetak Batch */}
                {isAuthorized ? (
                  <button
                    type="button"
                    disabled={isGeneratingPkg || pkgBatchQty <= 0}
                    onClick={handlePrintPackagingBatch}
                    className="w-full min-h-[48px] h-12 rounded-xl bg-[#4685ac] hover:bg-[#3A6B80] active:scale-[0.98] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-[background-color,transform] duration-150 ease-out cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none"
                  >
                    <Printer className="w-4 h-4 text-white" />
                    <span>
                      {isGeneratingPkg
                        ? 'Menerbitkan...'
                        : `Cetak ${pkgBatchQty} Label ${selectedPkgMeta.shortLabel}`}
                    </span>
                  </button>
                ) : (
                  <div className="bg-[#F5F1EB] border border-[#EDE8DF] rounded-xl p-3 text-center text-xs text-[#556575] font-medium">
                    Mode baca. Hanya PPIC yang berwenang mencetak QR kemasan.
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* SEGMEN 2: CETAK ULANG QR (Satu Daftar Tunggal & Chip Filter)               */}
      {/* ========================================================================= */}
      {activeMainSegment === 'REPRINT' && (
        <Card className="border-[#EDE8DF] bg-white shadow-2xs">
          <CardContent className="p-4 space-y-3.5">
            {/* Header Daftar Tunggal Cetak Ulang */}
            <div className="border-b border-[#EDE8DF] pb-2.5">
              <h2 className="text-sm font-semibold text-[#2C3E50]">
                Cetak ulang QR hari ini
              </h2>
              <p className="text-[11px] text-[#556575] mt-0.5">
                Pilih QR yang perlu dicetak ulang untuk operasional dapur
              </p>
            </div>

            {totalIssuedCount === 0 ? (
              <div className="p-6 bg-[#F5F1EB]/50 border border-[#EDE8DF] rounded-xl text-center text-xs text-[#556575] space-y-2">
                <p className="font-semibold text-[#2C3E50]">Belum ada QR yang diterbitkan hari ini.</p>
                <p>Silakan buat rencana dan terbitkan QR di tab Rencana terlebih dahulu.</p>
                <button
                  type="button"
                  onClick={() => setActiveMainSegment('PLAN')}
                  className="mt-2 min-h-[44px] px-4 py-2 bg-[#4685ac] hover:bg-[#3A6B80] text-white text-xs font-bold rounded-xl cursor-pointer transition shadow-2xs"
                >
                  Buka Tab Rencana
                </button>
              </div>
            ) : (
              <>
                {/* Chip Filter Kategori (Semua, Daging, Kulit, Bumbu, Saos) */}
                <div className="relative">
                  <div
                    ref={chipContainerRef}
                    role="tablist"
                    aria-label="Filter kategori cetak ulang"
                    className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none pt-0.5"
                  >
                    {filterChips.map((chip, idx) => {
                      const isActive = activeCategoryTab === chip.id
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          tabIndex={isActive ? 0 : -1}
                          onClick={() => {
                            setActiveCategoryTab(chip.id)
                            setShowAllRows(false)
                          }}
                          onKeyDown={(e) => handleChipKeyDown(e, idx)}
                          className={`min-h-[44px] h-9 px-3.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition active:scale-95 border focus-visible:outline-none ${
                            isActive
                              ? 'bg-[#3A6B80] text-white border-[#3A6B80] shadow-xs'
                              : 'bg-white text-[#556575] border-[#EDE8DF] hover:bg-[#F5F1EB] hover:text-[#2C3E50]'
                          }`}
                        >
                          {chip.label}
                        </button>
                      )
                    })}
                  </div>
                  {/* Fade hint di tepi kanan */}
                  <div className="absolute right-0 top-0 bottom-1 w-6 pointer-events-none bg-gradient-to-l from-white to-transparent" />
                </div>

                {/* Baris Pilih Semua & Status Dipilih */}
                <div className="flex items-center justify-between px-3 py-1.5 bg-[#F5F1EB] rounded-xl border border-[#EDE8DF]">
                  <label className="flex items-center gap-2.5 cursor-pointer font-bold text-xs text-[#2C3E50] select-none min-h-[44px]">
                    <input
                      type="checkbox"
                      checked={isAllFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      aria-label="Pilih semua QR pada kategori aktif"
                      className="w-4 h-4 rounded border-[#B7C3CE] text-[#3A6B80] accent-[#3A6B80] cursor-pointer"
                    />
                    <span>Pilih semua</span>
                  </label>
                  <span
                    aria-live="polite"
                    className="text-xs font-semibold text-[#556575] tabular-nums"
                  >
                    {selectedLotCodes.size} dipilih
                  </span>
                </div>

                {/* Daftar Tunggal QR */}
                {filteredReprintLots.length === 0 ? (
                  <div className="p-4 bg-white border border-[#EDE8DF] rounded-xl text-center text-xs text-[#556575]">
                    Belum ada QR untuk kategori ini hari ini.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 items-start">
                    {visibleReprintRanges.map((group) => {
                      const isRange = group.lots.length > 1
                      const isAllRangeSelected = group.lots.every((l) => selectedLotCodes.has(l.lotCode))
                      const isSomeRangeSelected =
                        group.lots.some((l) => selectedLotCodes.has(l.lotCode)) && !isAllRangeSelected
                      const isExpanded = expandedRanges.has(group.key)

                      if (!isRange) {
                        const lot = group.lots[0]
                        const isSelected = selectedLotCodes.has(lot.lotCode)

                        return (
                          <label
                            key={lot.lotCode}
                            className={`flex items-center justify-between p-3 rounded-xl border transition-colors cursor-pointer min-h-[52px] select-none ${
                              isSelected
                                ? 'bg-[#EEF5F9] border-[#3A6B80]/40'
                                : 'bg-white border-[#EDE8DF] hover:bg-[#F5F1EB]/60'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectLot(lot.lotCode)}
                                className="w-4 h-4 rounded border-[#B7C3CE] text-[#3A6B80] accent-[#3A6B80] cursor-pointer shrink-0"
                              />
                              <div className="min-w-0">
                                <span className="font-mono text-xs font-bold text-[#2C3E50] block truncate">
                                  {lot.lotCode}
                                </span>
                                <span className="text-[11px] text-[#556575] block truncate">
                                  {lot.detail}
                                </span>
                              </div>
                            </div>
                          </label>
                        )
                      }

                      // Baris Rentang Lot Identik
                      const firstCode = group.lots[0].lotCode
                      const lastCode = group.lots[group.lots.length - 1].lotCode

                      return (
                        <div
                          key={group.key}
                          className={`rounded-xl border transition-colors overflow-hidden ${
                            isAllRangeSelected || isSomeRangeSelected
                              ? 'bg-[#EEF5F9]/60 border-[#3A6B80]/40'
                              : 'bg-white border-[#EDE8DF]'
                          }`}
                        >
                          <div className="flex items-center justify-between p-3 gap-2">
                            <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer select-none min-h-[44px]">
                              <input
                                type="checkbox"
                                checked={isAllRangeSelected}
                                ref={(el) => {
                                  if (el) el.indeterminate = isSomeRangeSelected
                                }}
                                onChange={() => toggleSelectRange(group.lots)}
                                className="w-4 h-4 rounded border-[#B7C3CE] text-[#3A6B80] accent-[#3A6B80] cursor-pointer shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-xs font-bold text-[#2C3E50] truncate">
                                    {firstCode} s/d {lastCode}
                                  </span>
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FAF7F2] text-[#3A6B80] border border-[#EDE8DF]">
                                    {group.lots.length} lot
                                  </span>
                                </div>
                                <span className="text-[11px] text-[#556575] block truncate mt-0.5">
                                  {group.detail}
                                </span>
                              </div>
                            </label>

                            <button
                              type="button"
                              onClick={() => toggleExpandRange(group.key)}
                              aria-label={isExpanded ? 'Tutup rincian lot' : 'Lihat rincian lot'}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-[#EDE8DF]/60 text-[#556575] cursor-pointer transition shrink-0"
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="border-t border-[#EDE8DF] divide-y divide-[#EDE8DF] bg-white">
                              {group.lots.map((lot) => {
                                const isSelected = selectedLotCodes.has(lot.lotCode)
                                return (
                                  <label
                                    key={lot.lotCode}
                                    className={`flex items-center gap-3 pl-8 pr-3 py-2 cursor-pointer transition-colors min-h-[44px] select-none ${
                                      isSelected ? 'bg-[#EEF5F9]' : 'hover:bg-[#F5F1EB]/60'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() => toggleSelectLot(lot.lotCode)}
                                      className="w-4 h-4 rounded border-[#B7C3CE] text-[#3A6B80] accent-[#3A6B80] cursor-pointer shrink-0"
                                    />
                                    <span className="font-mono text-xs font-bold text-[#2C3E50] truncate">
                                      {lot.lotCode}
                                    </span>
                                  </label>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )
                    })}

                    {hasMoreRows && (
                      <button
                        type="button"
                        onClick={() => setShowAllRows((prev) => !prev)}
                        className="w-full min-h-[44px] py-2.5 px-3 rounded-xl border border-dashed border-[#B7C3CE] text-xs font-semibold text-[#3A6B80] hover:bg-[#F5F1EB] flex items-center justify-center gap-1.5 cursor-pointer transition-colors mt-2"
                      >
                        {showAllRows ? (
                          <>
                            <ChevronUp className="w-4 h-4" />
                            <span>Tampilkan lebih sedikit</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-4 h-4" />
                            <span>Lihat {remainingRowsCount} lainnya</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}

                {/* Tombol Sticky Cetak Terpilih */}
                {selectedLotCodes.size > 0 && (
                  <div className="sticky bottom-16 left-0 right-0 z-30 bg-white/95 backdrop-blur-xs border-t border-[#EDE8DF] p-3 -mx-4 -mb-4 mt-4 shadow-[0_-4px_16px_rgba(44,62,80,0.06)] pb-[max(0.75rem,env(safe-area-inset-bottom))] animate-in fade-in">
                    <button
                      type="button"
                      onClick={handlePrintSelected}
                      className="w-full min-h-[48px] h-12 rounded-xl bg-[#4685ac] hover:bg-[#3A6B80] active:scale-[0.98] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-[background-color,transform] duration-150 ease-out cursor-pointer focus-visible:outline-none"
                    >
                      <Printer className="w-4 h-4 text-white" />
                      <span>Cetak {selectedLotCodes.size} QR dipilih</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* BOTTOM SHEET 1: KONFIRMASI TERBITKAN QR BATCH 1                           */}
      {/* ========================================================================= */}
      {showPublishModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in duration-150 p-0 sm:p-4"
        >
          <div
            className="fixed inset-0 -z-10"
            onClick={() => !isPublishing && setShowPublishModal(false)}
            aria-hidden="true"
          />

          <div className="w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl border border-[#EDE8DF] shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-150">
            {/* Header Sheet */}
            <div className="px-4 py-3 border-b border-[#EDE8DF] flex items-center justify-between bg-[#F5F1EB]/70">
              <h2 id="publish-modal-title" className="text-xs font-bold text-[#2C3E50] uppercase tracking-wide">
                Konfirmasi Terbitkan QR (Batch 1)
              </h2>
              <button
                type="button"
                disabled={isPublishing}
                onClick={() => setShowPublishModal(false)}
                aria-label="Tutup konfirmasi"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#556575] hover:bg-[#EDE8DF] cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Konten Sheet */}
            <div className="p-4 space-y-3.5 overflow-y-auto">
              <div className="p-3 bg-[#EEF5F9] border border-[#D1E4EF] rounded-xl space-y-1.5 text-xs text-[#2C3E50]">
                <span className="font-bold block text-[#3A6B80]">Ringkasan Kuantitas Terbit:</span>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>Gilingan: <span className="font-bold">{plannedGilingan} gil</span></div>
                  <div>Bumbu: <span className="font-bold">{plannedKarung} krg</span></div>
                  <div>Kulit: <span className="font-bold">{plannedKulit} bal</span></div>
                  <div>Saos: <span className="font-bold">{plannedSaos} bal</span></div>
                </div>
                <div className="pt-2 border-t border-[#D1E4EF] font-bold text-sm text-[#3A6B80]">
                  Total: {totalLotsToIssue} QR Baru
                </div>
              </div>

              <div className="p-3 bg-[#FAF7F2] border border-[#EDE8DF] rounded-xl flex items-start gap-2.5 text-xs text-[#556575]">
                <AlertCircle className="w-4 h-4 text-[#C9A23D] shrink-0 mt-0.5" />
                <p>
                  Setelah terbit, rencana dikunci. Tambahan tetap bisa dibuat lewat batch berikutnya.
                </p>
              </div>

              {validationError && (
                <div role="alert" className="p-2.5 bg-[#FDEDEC] border border-[#FADBD8] rounded-xl text-[#9F2F2D] text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#E8352D] shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}
            </div>

            {/* Footer Aksi Sheet */}
            <div className="p-3 border-t border-[#EDE8DF] bg-[#F5F1EB]/50 flex items-center gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Button
                variant="outline"
                disabled={isPublishing}
                onClick={() => setShowPublishModal(false)}
                className="flex-1 min-h-[44px]"
              >
                Kembali
              </Button>
              <Button
                variant="primary"
                disabled={isPublishing}
                loading={isPublishing}
                isSuccess={publishSuccess}
                successText="QR Berhasil Diterbitkan!"
                onClick={handleExecutePublish}
                className="flex-1 min-h-[44px]"
              >
                <Printer className="w-4 h-4 text-white" />
                <span>Terbitkan QR</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* BOTTOM SHEET 2: TAMBAH PRODUKSI (BATCH 2+)                                */}
      {/* ========================================================================= */}
      {showAddBatchModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-batch-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in duration-150 p-0 sm:p-4"
        >
          <div
            className="fixed inset-0 -z-10"
            onClick={() => !isAddingBatch && setShowAddBatchModal(false)}
            aria-hidden="true"
          />

          <div className="w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl border border-[#EDE8DF] shadow-xl overflow-hidden flex flex-col max-h-[92vh] animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-150">
            {/* Header Sheet */}
            <div className="px-4 py-3 border-b border-[#EDE8DF] flex items-center justify-between bg-[#F5F1EB]/70">
              <div>
                <h2 id="add-batch-modal-title" className="text-xs font-bold text-[#2C3E50] uppercase tracking-wide">
                  Tambah Produksi (Batch Baru)
                </h2>
                <p className="text-[11px] text-[#556575] mt-0.5">
                  Tambahan kuantitas dihitung kumulatif agar bahan yang cukup tidak dicetak ulang
                </p>
              </div>
              <button
                type="button"
                disabled={isAddingBatch}
                onClick={() => setShowAddBatchModal(false)}
                aria-label="Tutup tambah produksi"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#556575] hover:bg-[#EDE8DF] cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Konten Sheet */}
            <div className="p-4 space-y-3.5 overflow-y-auto">
              {/* Input Tambahan Pesanan */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#2C3E50] block">
                  Jumlah Tambahan (Pack)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <span className="text-[11px] text-[#556575] block mb-1">Mika (+pack)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Tambahan Mika"
                      value={addMikaPacks}
                      placeholder="0"
                      onChange={(e) => setAddMikaPacks(e.target.value.replace(/[^0-9]/g, ''))}
                      className="w-full h-11 px-3 bg-white border border-[#EDE8DF] rounded-xl text-xs font-bold text-[#2C3E50] text-center focus-visible:outline-none focus-visible:border-[#3A6B80] shadow-2xs"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-[#556575] block mb-1">Vakum 25 (+pack)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Tambahan Vakum 25"
                      value={addVakumPacks}
                      placeholder="0"
                      onChange={(e) => setAddVakumPacks(e.target.value.replace(/[^0-9]/g, ''))}
                      className="w-full h-11 px-3 bg-white border border-[#EDE8DF] rounded-xl text-xs font-bold text-[#2C3E50] text-center focus-visible:outline-none focus-visible:border-[#3A6B80] shadow-2xs"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-[#556575] block mb-1">Vakum 150 (+pack)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="Tambahan Vakum 150"
                      value={addVakum150Packs}
                      placeholder="0"
                      onChange={(e) => setAddVakum150Packs(e.target.value.replace(/[^0-9]/g, ''))}
                      className="w-full h-11 px-3 bg-white border border-[#EDE8DF] rounded-xl text-xs font-bold text-[#2C3E50] text-center focus-visible:outline-none focus-visible:border-[#3A6B80] shadow-2xs"
                    />
                  </div>
                </div>
              </div>

              {/* Pratinjau Selisih Kebutuhan QR */}
              <div className="p-3 bg-[#EEF5F9] border border-[#D1E4EF] rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#3A6B80]">
                    Pratinjau Selisih QR:
                  </span>
                  {isPreviewLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#3A6B80]" />}
                </div>

                {batchPreviewData ? (
                  <div className="space-y-1.5 text-xs text-[#2C3E50]">
                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="font-semibold">+{batchPreviewData.delta?.adonan || 0} Gilingan</div>
                      <div className="font-semibold">+{batchPreviewData.delta?.bumbu || 0} Bumbu</div>
                      <div className="font-semibold">+{batchPreviewData.delta?.kulit || 0} Kulit</div>
                      <div className="font-semibold">+{batchPreviewData.delta?.saos || 0} Saos</div>
                    </div>
                    <div className="pt-2 border-t border-[#D1E4EF] font-bold text-sm text-[#3A6B80] flex items-center justify-between">
                      <span>Total QR Baru:</span>
                      <span>+{batchPreviewData.delta?.total || 0} QR</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#556575]">
                    Masukkan jumlah pack tambahan untuk melihat selisih QR yang perlu dicetak.
                  </p>
                )}
              </div>

              {/* Alasan Tambahan */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#2C3E50] block">
                  Alasan Tambahan (Opsional)
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {['Pesanan mendadak', 'Stok kurang', 'Lainnya'].map((reason) => {
                    const isSelected = addReasonChoice === reason
                    return (
                      <button
                        key={reason}
                        type="button"
                        onClick={() => setAddReasonChoice(reason)}
                        className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                          isSelected
                            ? 'bg-[#3A6B80] text-white border-[#3A6B80]'
                            : 'bg-white text-[#556575] border-[#EDE8DF] hover:bg-[#F5F1EB]'
                        }`}
                      >
                        {reason}
                      </button>
                    )
                  })}
                </div>
                {addReasonChoice === 'Lainnya' && (
                  <input
                    type="text"
                    value={customReason}
                    placeholder="Tulis alasan tambahan..."
                    onChange={(e) => setCustomReason(e.target.value)}
                    className="w-full h-10 px-3 bg-white border border-[#EDE8DF] rounded-xl text-xs text-[#2C3E50] focus-visible:outline-none focus-visible:border-[#3A6B80] mt-1"
                  />
                )}
              </div>

              {validationError && (
                <div role="alert" className="p-2.5 bg-[#FDEDEC] border border-[#FADBD8] rounded-xl text-[#9F2F2D] text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#E8352D] shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}
            </div>

            {/* Footer Aksi Sheet */}
            <div className="p-3 border-t border-[#EDE8DF] bg-[#F5F1EB]/50 flex items-center gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Button
                variant="outline"
                disabled={isAddingBatch}
                onClick={() => setShowAddBatchModal(false)}
                className="flex-1 min-h-[44px]"
              >
                Kembali
              </Button>
              <Button
                variant="primary"
                disabled={isAddingBatch || !batchPreviewData || batchPreviewData.delta?.total === 0}
                loading={isAddingBatch}
                isSuccess={addBatchSuccess}
                successText="Batch Berhasil Ditambahkan!"
                onClick={handleExecuteAddBatch}
                className="flex-1 min-h-[44px]"
              >
                <Printer className="w-4 h-4 text-white" />
                <span>Terbitkan Batch {batchPreviewData?.next_batch_no || planBatches.length + 1}</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* DIALOG 3: KONFIRMASI PEMBATALAN BATCH (VOID)                               */}
      {/* ========================================================================= */}
      {batchToVoid && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="void-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in duration-150 p-4"
        >
          <div
            className="fixed inset-0 -z-10"
            onClick={() => !isVoiding && setBatchToVoid(null)}
            aria-hidden="true"
          />

          <div className="w-full max-w-sm bg-white rounded-2xl border border-[#EDE8DF] shadow-xl overflow-hidden p-4 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-[#E8352D]">
              <span className="w-10 h-10 rounded-full bg-[#FDEDEC] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-[#E8352D]" />
              </span>
              <div>
                <h2 id="void-modal-title" className="text-sm font-bold text-[#2C3E50]">
                  Batalkan Batch {batchToVoid.batch_no}?
                </h2>
                <p className="text-xs text-[#556575] mt-0.5">
                  Aksi ini tidak dapat dibatalkan
                </p>
              </div>
            </div>

            <p className="text-xs text-[#556575] leading-relaxed">
              Seluruh QR pada Batch {batchToVoid.batch_no} akan diberi status VOID. Scanner stasiun kerja akan menolak barcode ini secara otomatis.
            </p>

            <div className="flex items-center gap-2 pt-2 border-t border-[#EDE8DF]">
              <Button
                variant="outline"
                disabled={isVoiding}
                onClick={() => setBatchToVoid(null)}
                className="flex-1 min-h-[44px]"
              >
                Kembali
              </Button>
              <Button
                variant="danger"
                disabled={isVoiding}
                loading={isVoiding}
                isSuccess={voidBatchSuccess}
                successText="Batch Dibatalkan!"
                onClick={handleExecuteVoidBatch}
                className="flex-1 min-h-[44px]"
              >
                Batalkan Batch
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
