import { FileText, ShieldCheck, ShoppingBag, ListOrdered, History, BarChart3, SlidersHorizontal } from 'lucide-react'
import { useProduction1Store } from '../../store/production1Store'
import { canAccess, hasCrossStageAccess } from '../../utils/rbac'
import {
  MixerIcon,
  BagIcon,
  WrapperIcon,
  SauceIcon,
  LogIcon,
  CetakIcon,
  SendIcon,
  ReceiveIcon,
  ProductIcon,
  PlanIcon
} from '../Icons'

const P1_STATION_DEFS = [
  { key: 'MEAT', label: 'Giling', icon: MixerIcon, perm: 'meat:view' },
  { key: 'SEASONING', label: 'Bumbu', icon: BagIcon, perm: 'seasoning:view' },
  { key: 'WRAPPER', label: 'Kulit', icon: WrapperIcon, perm: 'wrapper:view' },
  { key: 'SAUCE', label: 'Saos', icon: SauceIcon, perm: 'sauce:view' }
]

const P1_PAGE_TITLES = {
  PLAN: 'Rencana Produksi',
  SUMMARY: 'Rekap Harian PPIC',
  SUPPLIER: 'Barang Masuk',
  LOGS: 'Riwayat Aktivitas',
  MEAT: 'Giling & Mix',
  SEASONING: 'Stasiun Bumbu',
  WRAPPER: 'Kulit Pangsit',
  SAUCE: 'Stasiun Saos'
}

/**
 * Menyediakan daftar menu navigasi terpadu untuk BottomNav (mobile) dan CMSSidebar (tablet/desktop).
 */
export function useNavigationTabs() {
  const activeProductionStage = useProduction1Store((s) => s.activeProductionStage)
  const setProductionStage = useProduction1Store((s) => s.setProductionStage)
  const toggleProductionStage = useProduction1Store((s) => s.toggleProductionStage)
  const activeStation = useProduction1Store((s) => s.activeStation)
  const setStation = useProduction1Store((s) => s.setStation)
  const activeProd2Tab = useProduction1Store((s) => s.activeProd2Tab)
  const setProd2Tab = useProduction1Store((s) => s.setProd2Tab)
  const currentUser = useProduction1Store((s) => s.currentUser)
  const isDevMode = useProduction1Store((s) => s.isDevMode)
  const isProfileActive = useProduction1Store((s) => s.isProfileActive)
  const openProfile = useProduction1Store((s) => s.openProfile)
  const isAdminActive = useProduction1Store((s) => s.isAdminActive)
  const openAdmin = useProduction1Store((s) => s.openAdmin)
  const adminForm = useProduction1Store((s) => s.adminForm)
  const editingProduct = useProduction1Store((s) => s.editingProduct)

  const isSuper = Boolean(currentUser?.is_superadmin)
  const isCurrentlyAdmin = isAdminActive || (isSuper && !isProfileActive)
  const isHidden = Boolean((isAdminActive && adminForm) || editingProduct)
  const canSwitchAll = Boolean(!isSuper && hasCrossStageAccess(currentUser))

  const isPpicWorkspace =
    !isSuper &&
    !isCurrentlyAdmin &&
    !editingProduct &&
    (canAccess('plan:update', currentUser, isDevMode) ||
      canAccess('ppic_recap:notes', currentUser, isDevMode))

  const isPOSPage =
    activeProductionStage === 'PROD_2' &&
    ['POS', 'POS_QUEUE', 'POS_RECAP', 'POS_MANAGE'].includes(activeProd2Tab) &&
    !isCurrentlyAdmin &&
    !editingProduct

  const isWideWorkspace = isPOSPage || isPpicWorkspace

  const profileTab = {
    key: 'PROFILE',
    label: 'Profil',
    isProfile: true,
    isActive: isProfileActive && !isCurrentlyAdmin,
    onClick: () => openProfile()
  }

  let sidebarGroups
  let sidebarTabs
  let mobileTabs

  if (isSuper) {
    const adminTab = {
      key: 'ADMIN',
      label: 'Admin',
      icon: ShieldCheck,
      isActive: isCurrentlyAdmin,
      onClick: () => openAdmin()
    }
    sidebarGroups = [{ key: 'ADMIN', title: null, shortTitle: null, items: [adminTab] }]
    sidebarTabs = [adminTab]
    mobileTabs = [adminTab, profileTab]
  } else {
    const hasP1Operational =
      canAccess('plan:view', currentUser) ||
      canAccess('ppic_recap:view', currentUser) ||
      canAccess('inbound:view', currentUser) ||
      P1_STATION_DEFS.some((st) => canAccess(st.perm, currentUser))

    const hasP2Operational =
      canAccess('prod2_assembly:view', currentUser) ||
      canAccess('prod2_packing:view', currentUser) ||
      canAccess('freezer_sales:view', currentUser) ||
      canAccess('pos:view', currentUser) ||
      canAccess('pos:manage_orders', currentUser) ||
      canAccess('freezer_sales:edit_price', currentUser) ||
      canAccess('freezer_sales:update', currentUser) ||
      canAccess('promotions:view', currentUser)

    const p1Tabs = []
    if (canAccess('plan:view', currentUser)) {
      p1Tabs.push({
        key: 'PLAN',
        label: 'Rencana',
        icon: PlanIcon,
        isActive: !isProfileActive && activeProductionStage === 'PROD_1' && activeStation === 'PLAN',
        onClick: () => setStation('PLAN')
      })
    }
    if (canAccess('ppic_recap:view', currentUser)) {
      p1Tabs.push({
        key: 'SUMMARY',
        label: 'Rekap',
        icon: FileText,
        isActive: !isProfileActive && activeProductionStage === 'PROD_1' && activeStation === 'SUMMARY',
        onClick: () => setStation('SUMMARY')
      })
    }

    const userRoles = (currentUser?.roles || []).map((r) => (typeof r === 'string' ? r : r?.name || ''))
    const functionalRoles = userRoles.filter((r) => r !== 'Viewer')
    const isPpicOnly = functionalRoles.length === 1 && functionalRoles[0] === 'PPIC'

    if (!isPpicOnly) {
      const allowedStations = P1_STATION_DEFS.filter((st) => canAccess(st.perm, currentUser))
      if (allowedStations.length > 0) {
        const activeAllowed = allowedStations.find((st) => st.key === activeStation)
        const defaultAllowed = allowedStations.find((st) => st.key === currentUser?.default_station)
        const currentStationDef = activeAllowed || defaultAllowed || allowedStations[0]

        p1Tabs.push({
          key: currentStationDef.key,
          label: currentStationDef.label,
          icon: currentStationDef.icon,
          isActive: !isProfileActive && activeProductionStage === 'PROD_1' && activeStation === currentStationDef.key,
          onClick: () => setStation(currentStationDef.key)
        })
      }
    }

    if (canAccess('inbound:view', currentUser)) {
      p1Tabs.push({
        key: 'SUPPLIER',
        label: 'Masuk',
        icon: ReceiveIcon,
        isActive: !isProfileActive && activeProductionStage === 'PROD_1' && activeStation === 'SUPPLIER',
        onClick: () => setStation('SUPPLIER')
      })
    }

    const p2Tabs = []
    if (canAccess('prod2_assembly:view', currentUser)) {
      p2Tabs.push({
        key: 'ASSEMBLY',
        label: 'Cetak',
        icon: CetakIcon,
        isActive:
          !isProfileActive &&
          activeProductionStage === 'PROD_2' &&
          (activeProd2Tab === 'INBOUND' || activeProd2Tab === 'ASSEMBLY'),
        onClick: () => setProd2Tab('INBOUND')
      })
    }
    if (canAccess('prod2_packing:view', currentUser)) {
      p2Tabs.push({
        key: 'FREEZER',
        label: 'Packing',
        icon: SendIcon,
        isActive: !isProfileActive && activeProductionStage === 'PROD_2' && activeProd2Tab === 'FREEZER',
        onClick: () => setProd2Tab('FREEZER')
      })
    }
    if (canAccess('freezer_sales:view', currentUser)) {
      p2Tabs.push({
        key: 'PRODUCTS',
        label: 'Gudang',
        icon: ProductIcon,
        isActive: !isProfileActive && activeProductionStage === 'PROD_2' && activeProd2Tab === 'PRODUCTS',
        onClick: () => setProd2Tab('PRODUCTS')
      })
    }
    if (canAccess('pos:view', currentUser)) {
      p2Tabs.push({
        key: 'POS',
        label: 'Kasir',
        icon: ShoppingBag,
        isActive: !isProfileActive && activeProductionStage === 'PROD_2' && activeProd2Tab === 'POS',
        onClick: () => setProd2Tab('POS')
      })
    }
    if (canAccess('pos:manage_orders', currentUser)) {
      p2Tabs.push({
        key: 'POS_QUEUE',
        label: 'Antrean',
        icon: ListOrdered,
        isActive: !isProfileActive && activeProductionStage === 'PROD_2' && activeProd2Tab === 'POS_QUEUE',
        onClick: () => setProd2Tab('POS_QUEUE')
      })
    }
    if (canAccess('pos:view', currentUser)) {
      const isSupervisorRecap = canAccess('pos:view_revenue', currentUser)
      p2Tabs.push({
        key: 'POS_RECAP',
        label: isSupervisorRecap ? 'Omzet' : 'Riwayat',
        icon: isSupervisorRecap ? BarChart3 : History,
        isActive: !isProfileActive && activeProductionStage === 'PROD_2' && activeProd2Tab === 'POS_RECAP',
        onClick: () => setProd2Tab('POS_RECAP')
      })
    }
    if (
      !canAccess('freezer_sales:view', currentUser) &&
      (canAccess('freezer_sales:edit_price', currentUser) ||
        canAccess('freezer_sales:update', currentUser) ||
        canAccess('promotions:view', currentUser))
    ) {
      p2Tabs.push({
        key: 'POS_MANAGE',
        label: 'Kelola',
        icon: SlidersHorizontal,
        isActive: !isProfileActive && activeProductionStage === 'PROD_2' && activeProd2Tab === 'POS_MANAGE',
        onClick: () => setProd2Tab('POS_MANAGE')
      })
    }

    const ppicAnalyticsTabs = []
    if (canAccess('ppic_sales:view', currentUser)) {
      ppicAnalyticsTabs.push({
        key: 'PPIC_SALES',
        label: 'Penjualan',
        icon: BarChart3,
        isActive: !isProfileActive && activeProductionStage === 'PROD_2' && activeProd2Tab === 'PPIC_SALES',
        onClick: () => setProd2Tab('PPIC_SALES')
      })
    }

    const canViewLogs = canAccess('logs:view', currentUser)
    const isCrossStageLogs = canViewLogs && ((hasP1Operational && hasP2Operational) || (isPpicOnly && ppicAnalyticsTabs.length > 0))
    const p1LogsTab = {
      key: 'P1_LOGS',
      label: 'Riwayat',
      icon: LogIcon,
      isActive: !isProfileActive && activeProductionStage === 'PROD_1' && activeStation === 'LOGS',
      onClick: () => setStation('LOGS')
    }
    const p2LogsTab = {
      key: 'P2_LOGS',
      label: 'Riwayat',
      icon: LogIcon,
      isActive: !isProfileActive && activeProductionStage === 'PROD_2' && activeProd2Tab === 'LOGS',
      onClick: () => setProd2Tab('LOGS')
    }

    const p1SidebarItems = [...p1Tabs]
    const p2SidebarItems = isPpicOnly ? [] : [...p2Tabs]
    const sharedMonitoringItems = []

    if (canViewLogs) {
      if (isCrossStageLogs) {
        sharedMonitoringItems.push({
          key: 'SHARED_LOGS',
          label: 'Riwayat',
          icon: LogIcon,
          isActive:
            !isProfileActive &&
            ((activeProductionStage === 'PROD_1' && activeStation === 'LOGS') ||
              (activeProductionStage === 'PROD_2' && activeProd2Tab === 'LOGS')),
          onClick: () => setStation('LOGS')
        })
      } else if (hasP1Operational || !hasP2Operational) {
        p1SidebarItems.push(p1LogsTab)
      } else {
        p2SidebarItems.push(p2LogsTab)
      }
    }

    const groups = []
    if (p1SidebarItems.length > 0) {
      groups.push({
        key: 'PROD_1',
        title: isPpicOnly ? 'Produksi' : 'Produksi 1',
        shortTitle: isPpicOnly ? 'Prod' : 'P1',
        items: p1SidebarItems
      })
    }
    if (p2SidebarItems.length > 0) {
      groups.push({ key: 'PROD_2', title: 'Produksi 2', shortTitle: 'P2', items: p2SidebarItems })
    }
    if (ppicAnalyticsTabs.length > 0) {
      groups.push({ key: 'PPIC_DATA', title: 'Laporan', shortTitle: 'Lap', items: ppicAnalyticsTabs })
    }
    if (sharedMonitoringItems.length > 0) {
      groups.push({ key: 'MONITORING', title: 'Monitoring', shortTitle: 'Log', items: sharedMonitoringItems })
    }

    sidebarGroups = groups
    sidebarTabs = [...p1SidebarItems, ...p2SidebarItems, ...ppicAnalyticsTabs, ...sharedMonitoringItems]

    const mobileP1Tabs = canViewLogs && (hasP1Operational || !hasP2Operational) ? [...p1Tabs, p1LogsTab] : p1Tabs
    const mobileP2Source = isPpicOnly && ppicAnalyticsTabs.length > 0 ? ppicAnalyticsTabs : p2Tabs
    const mobileP2Tabs = canViewLogs && (mobileP2Source.length > 0) ? [...mobileP2Source, p2LogsTab] : mobileP2Source
    const activeStageTabs =
      activeProductionStage === 'PROD_2' && mobileP2Tabs.length > 0
        ? mobileP2Tabs
        : mobileP1Tabs.length > 0
        ? mobileP1Tabs
        : mobileP2Tabs
    mobileTabs = [...activeStageTabs.slice(0, 4), { ...profileTab, isActive: isProfileActive }]
  }

  let activeLabel
  if (editingProduct) activeLabel = 'Edit Produk'
  else if (isCurrentlyAdmin) activeLabel = 'Panel Super Admin'
  else if (isProfileActive) activeLabel = 'Profil Pengguna'
  else if (activeProductionStage === 'PROD_2') {
    const p2Titles = {
      PPIC_SALES: 'Laporan Penjualan',
      PPIC_FG_STOCK: 'Stok Barang Jadi',
      INBOUND: 'Meja Cetak',
      ASSEMBLY: 'Meja Cetak',
      FREEZER: 'Packing & Freezer',
      PRODUCTS: 'Gudang Produk Jadi',
      POS: 'Kasir POS',
      POS_QUEUE: 'Antrean Pesanan',
      POS_RECAP: canAccess('pos:view_revenue', currentUser) ? 'Omzet Penjualan' : 'Riwayat Transaksi',
      POS_MANAGE: 'Kelola Toko POS',
      LOGS: 'Riwayat Produksi 2'
    }
    activeLabel = p2Titles[activeProd2Tab] || 'Produksi 2'
  } else {
    activeLabel = P1_PAGE_TITLES[activeStation] || 'Produksi 1'
  }

  return {
    isSuper,
    isCurrentlyAdmin,
    isHidden,
    isWideWorkspace,
    canSwitchAll,
    activeProductionStage,
    setProductionStage,
    toggleProductionStage,
    sidebarGroups,
    sidebarTabs,
    mobileTabs,
    profileTab,
    activeLabel
  }
}
