import { useEffect, useState, useRef } from 'react'
import './App.css'
import { useProduction1Store } from './store/production1Store'
import MeatStation from './components/MeatStation'
import SeasoningStation from './components/SeasoningStation'
import WrapperStation from './components/WrapperStation'
import SauceStation from './components/SauceStation'
import CustodyLogsView from './components/CustodyLogsView'
import QRCodeModal from './components/QRCodeModal'
import CameraQRScannerModal from './components/CameraQRScannerModal'
import ToastNotification from './components/ToastNotification'
import TopProgressBar from './components/TopProgressBar'
import Production2View from './components/Production2View'
import ProductionPlanView from './components/ProductionPlanView'
import PpicDailySummaryView from './components/PpicDailySummaryView'
import PpicSalesReportView from './components/PpicSalesReportView'
import PpicFinishedGoodsView from './components/PpicFinishedGoodsView'
import SupplierInboundView from './components/SupplierInboundView'
import ProfileView from './components/ProfileView'
import AdminView from './components/admin/AdminView'
import ProductEditPage from './components/ProductEditPage'
import POSView from './components/pos/POSView'
import POSStoreManageView from './components/pos/POSStoreManageView'
import POSWebsiteNotificationBell from './components/pos/POSWebsiteNotificationBell'
import ForbiddenView from './components/ForbiddenView'
import LoginScreen from './components/LoginScreen'
import BottomNav from './components/navigation/BottomNav'
import CMSSidebar from './components/navigation/CMSSidebar'
import { useNavigationTabs } from './components/navigation/useNavigationTabs'
import StationSheet from './components/navigation/StationSheet'
import { MixerIcon, BagIcon, WrapperIcon, SauceIcon } from './components/Icons'
import { Avatar } from './components/ui/Avatar'
import { useHashNavigation } from './utils/useHashNavigation'
import { canAccess } from './utils/rbac'
import { ArrowLeftRight, ChevronDown } from 'lucide-react'
import { motion } from 'motion/react'
import logoAdmin from './assets/logo_admin.png'

const P1_STATION_CHIPS = [
  { id: 'MEAT', label: 'Giling & Mix', icon: MixerIcon, permission: 'meat:view' },
  { id: 'SEASONING', label: 'Bumbu', icon: BagIcon, permission: 'seasoning:view' },
  { id: 'WRAPPER', label: 'Kulit', icon: WrapperIcon, permission: 'wrapper:view' },
  { id: 'SAUCE', label: 'Saos', icon: SauceIcon, permission: 'sauce:view' }
]

export default function App() {
  const activeProductionStage = useProduction1Store((s) => s.activeProductionStage)
  const toggleProductionStage = useProduction1Store((s) => s.toggleProductionStage)
  const activeProd2Tab = useProduction1Store((s) => s.activeProd2Tab)
  const activeStation = useProduction1Store((s) => s.activeStation)
  const setStation = useProduction1Store((s) => s.setStation)
  const isProfileActive = useProduction1Store((s) => s.isProfileActive)
  const openProfile = useProduction1Store((s) => s.openProfile)
  const isAdminActive = useProduction1Store((s) => s.isAdminActive)
  const activeAdminTab = useProduction1Store((s) => s.activeAdminTab)
  const adminForm = useProduction1Store((s) => s.adminForm)
  const editingProduct = useProduction1Store((s) => s.editingProduct)
  const closeProductEdit = useProduction1Store((s) => s.closeProductEdit)
  const operatorName = useProduction1Store((s) => s.operatorName)
  const operatorId = useProduction1Store((s) => s.operatorId)
  const startAutoSync = useProduction1Store((s) => s.startAutoSync)
  const stopAutoSync = useProduction1Store((s) => s.stopAutoSync)
  const syncStatus = useProduction1Store((s) => s.syncStatus)
  const userRole = useProduction1Store((s) => s.userRole)
  const isAuthenticated = useProduction1Store((s) => s.isAuthenticated)
  const authChecked = useProduction1Store((s) => s.authChecked)
  const hydrateSession = useProduction1Store((s) => s.hydrateSession)
  const currentUser = useProduction1Store((s) => s.currentUser)
  const isDevMode = useProduction1Store((s) => s.isDevMode)
  const processUniversalBarcode = useProduction1Store((s) => s.processUniversalBarcode)

  const [isStationSheetOpen, setIsStationSheetOpen] = useState(false)

  // Deteksi status scroll memakai IntersectionObserver pada sentinel paling atas
  const [isScrolled, setIsScrolled] = useState(false)
  const sentinelRef = useRef(null)

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsScrolled(!entry.isIntersecting)
      },
      { threshold: [1.0] }
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [])

  const {
    isSuper,
    isCurrentlyAdmin,
    canSwitchAll,
    activeLabel
  } = useNavigationTabs()

  const isFullPageForm = (isCurrentlyAdmin && Boolean(adminForm)) || Boolean(editingProduct)
  const showPosWebsiteNotif =
    !isSuper &&
    !isCurrentlyAdmin &&
    !isFullPageForm &&
    activeProductionStage === 'PROD_2' &&
    canAccess('pos:view', currentUser, isDevMode)

  const allowedP1Stations = P1_STATION_CHIPS.filter((st) => canAccess(st.permission, currentUser))
  const isP1StationPage = activeProductionStage === 'PROD_1' && ['MEAT', 'SEASONING', 'WRAPPER', 'SAUCE'].includes(activeStation)
  const showStationChip = !isAdminActive && !isProfileActive && isP1StationPage && allowedP1Stations.length > 1
  const currentStationObj = allowedP1Stations.find((st) => st.id === activeStation)

  const currentRouteKey = editingProduct
    ? `product-edit-${editingProduct}`
    : isCurrentlyAdmin
    ? adminForm
      ? `admin-form-${adminForm.type}-${adminForm.mode}-${adminForm.id || 'new'}`
      : `admin-${activeAdminTab}`
    : isProfileActive
    ? 'profile'
    : activeProductionStage === 'PROD_2'
    ? `prod2-${activeProd2Tab}`
    : `prod1-${activeStation}`

  useHashNavigation()

  useEffect(() => {
    if (hydrateSession) {
      hydrateSession()
    }
  }, [hydrateSession])

  useEffect(() => {
    if (!isAuthenticated) {
      stopAutoSync()
      return
    }
    startAutoSync()
    return () => {
      stopAutoSync()
    }
  }, [isAuthenticated, startAutoSync, stopAutoSync])

  // Global listener untuk Scanner Barcode Fisik (Hardware Gun / Ring Scanner)
  const barcodeBufferRef = useRef('')
  const lastKeyTimeRef = useRef(0)

  useEffect(() => {
    const handleKeyDown = (e) => {
      // Abaikan jika user sedang berinteraksi di input/textarea form
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return

      const now = Date.now()
      // Jika jeda antar karakter > 100ms, reset buffer (hardware scanner mengetik sangat cepat ~10-30ms)
      if (now - lastKeyTimeRef.current > 100) {
        barcodeBufferRef.current = ''
      }
      lastKeyTimeRef.current = now

      if (e.key === 'Enter') {
        const scanned = barcodeBufferRef.current.trim()
        barcodeBufferRef.current = ''
        if (scanned.length >= 3) {
          e.preventDefault()
          processUniversalBarcode(scanned)
        }
      } else if (e.key.length === 1) {
        barcodeBufferRef.current += e.key
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [processUniversalBarcode])

  if (!authChecked) {
    return (
      <div className="w-full min-h-screen min-h-[100dvh] bg-[var(--canvas)] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-3 border-[#E6DFD3] border-t-[#3A6B80] animate-spin" />
      </div>
    )
  }

  // Tampilkan layar login jika belum login
  if (!isAuthenticated) {
    return <LoginScreen />
  }

  return (
    <div className={`w-full min-h-screen min-h-[100dvh] bg-[var(--canvas)] text-[#2C3E50] flex flex-col md:flex-row font-sans relative ${
      isFullPageForm ? 'pb-0' : 'pb-24 md:pb-0'
    }`}>
      {/* Global Top Progress Bar (YouTube/GitHub Style) */}
      <TopProgressBar />

      {/* Sidebar Navigasi CMS (Tablet & Desktop md+) */}
      {!isFullPageForm && <CMSSidebar />}

      {/* Area Konten Utama */}
      <div className="flex-1 min-w-0 flex flex-col relative">
        {/* Sentinel Elemen di Paling Atas untuk Deteksi Scroll Bebas Lag */}
        <div ref={sentinelRef} className="h-px inset-x-0 absolute top-0 pointer-events-none -z-10" />

        {/* Blok Sticky Header (Disembunyikan di Halaman Form Penuh) */}
        {!isFullPageForm && (
          <div
            className={`sticky top-0 z-30 transition-[background-color,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none ${
              isScrolled
                ? 'bg-white border-b border-[#EDE8DF] shadow-2xs'
                : 'bg-[#F5F1EB] md:bg-white border-b border-transparent md:border-[#EDE8DF] shadow-none'
            }`}
          >
            {/* Header Ramping & Bersih Dapur Dimsum */}
            <header className="px-4 sm:px-6 min-h-[56px] md:h-16 py-2 md:py-0 pt-[max(0.5rem,env(safe-area-inset-top))] md:pt-0 flex items-center justify-between gap-3 shrink-0">
              {/* Mobile kiri (< md): Logo + Chip Stage (P1/P2) + Chip Stasiun */}
              <div className="flex md:hidden items-center gap-1.5 min-w-0">
                <div className="shrink-0 select-none py-0.5">
                  <img
                    src={logoAdmin}
                    alt="MDI Dimsum MES"
                    width={145}
                    height={28}
                    className="h-7 w-auto object-contain select-none pointer-events-none drop-shadow-md max-w-[100px] sm:max-w-[145px]"
                  />
                </div>

                {/* Chip Ganti Tahap Produksi (P1 / P2) - Hanya untuk PIC/Stakeholder (Bukan Super Admin) */}
                {canSwitchAll && !currentUser?.is_superadmin && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    whileHover={{ scale: 1.02 }}
                    onClick={toggleProductionStage}
                    className="min-h-[44px] min-w-[44px] text-xs font-bold font-heading text-[#3A6B80] bg-[#EEF5F9] hover:bg-[#D1E4EF] active:bg-[#BCE3CF] border border-[#6A9DB3]/40 px-2 py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-all shadow-2xs shrink-0 focus-visible:outline-2 focus-visible:outline-[#3A6B80]"
                    title="Ganti Tahap Produksi"
                    aria-label="Ganti Tahap Produksi P1 atau P2"
                  >
                    <ArrowLeftRight className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                    <span>{activeProductionStage === 'PROD_1' ? 'P1' : 'P2'}</span>
                  </motion.button>
                )}

                {/* Chip Pindah Stasiun (Mobile) */}
                {showStationChip && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => setIsStationSheetOpen(true)}
                    className="min-h-[44px] text-xs font-bold font-heading text-[#3A6B80] bg-[#EEF5F9] hover:bg-[#D1E4EF] active:bg-[#BCE3CF] border border-[#6A9DB3]/40 px-2.5 py-1 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-all shadow-2xs shrink-0 focus-visible:outline-2 focus-visible:outline-[#3A6B80]"
                    title="Pindah Stasiun Kerja"
                    aria-label="Pilih Stasiun Kerja"
                  >
                    <span className="truncate max-w-[85px] sm:max-w-none">
                      {currentStationObj?.label || 'Stasiun'}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 stroke-[2.5] shrink-0" aria-hidden="true" />
                  </motion.button>
                )}
              </div>

              {/* Desktop / Tablet kiri (md+): Judul Halaman Aktif + Chip Stasiun */}
              <div className="hidden md:flex items-center gap-2.5 min-w-0">
                <h1 className="font-heading text-base font-semibold text-[#2C3E50] truncate m-0">
                  {activeLabel}
                </h1>

                {showStationChip && (
                  <button
                    type="button"
                    onClick={() => setIsStationSheetOpen(true)}
                    className="min-h-[38px] text-xs font-bold font-heading text-[#2A5266] bg-[#EEF5F9] hover:bg-[#D1E4EF] border border-[#CBDDE6] px-2.5 py-1 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#3A6B80]"
                    title="Pindah Stasiun Kerja"
                    aria-label="Pilih Stasiun Kerja"
                  >
                    <span className="truncate">{currentStationObj?.label || 'Stasiun'}</span>
                    <ChevronDown className="w-3.5 h-3.5 stroke-[2.5] shrink-0" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Kanan: Notifikasi Pesanan Website + Status Koneksi (md+) + Klaster Pengguna (Mobile) */}
              <div className="flex items-center gap-2 shrink-0">
                {showPosWebsiteNotif && <POSWebsiteNotificationBell />}

                {/* Indikator Status Backend Ringkas pada Desktop/Tablet (Profil sudah di footer sidebar) */}
                <span
                  className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                    syncStatus === 'ONLINE'
                      ? 'bg-[#EAF5EE] border-[#BCE3CF] text-[#216347]'
                      : 'bg-[#F5F1EB] border-[#EDE8DF] text-[#556575]'
                  }`}
                  title={`Status Backend: ${syncStatus}`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      syncStatus === 'ONLINE' ? 'bg-[#216347]' : 'bg-[#556575]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{syncStatus === 'ONLINE' ? 'Terhubung' : 'Offline'}</span>
                </span>

                {!isProfileActive && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={openProfile}
                    className="md:hidden min-h-[44px] flex items-center gap-2 text-right transition-opacity cursor-pointer min-w-0 shrink-0 p-1 focus-visible:outline-2 focus-visible:outline-[#3A6B80]"
                    title="Buka Profil Pengguna"
                    aria-label="Profil Pengguna"
                  >
                    <div className="flex flex-col items-end min-w-0 max-w-[120px]">
                      <span className="text-[13px] font-semibold text-[#2C3E50] leading-tight truncate w-full">
                        {currentUser?.is_superadmin ? 'Admin' : (currentUser?.full_name?.split(' ')[0] || operatorName || operatorId || 'Operator')}
                      </span>
                      <span className="text-[11px] text-[#556575] leading-tight truncate w-full">
                        {currentUser?.is_superadmin
                          ? 'Super Admin'
                          : (typeof currentUser?.roles?.[0] === 'string'
                              ? currentUser.roles[0]
                              : currentUser?.roles?.[0]?.name) ||
                            (userRole === 'STAKEHOLDER' || userRole === 'PIC' ? 'PIC' : 'Karyawan')}
                      </span>
                    </div>

                    <div className="relative shrink-0 w-10 h-10 flex items-center justify-center">
                      <Avatar size="md" />
                      <span
                        className={`w-3 h-3 rounded-full absolute -bottom-0.5 -right-0.5 border-2 border-white transition-colors ${
                          syncStatus === 'ONLINE' ? 'bg-[#2F7D5B]' : 'bg-[#556575]'
                        }`}
                        title={`Status Backend: ${syncStatus}`}
                      />
                    </div>
                  </motion.button>
                )}
              </div>
            </header>
          </div>
        )}

        {/* Konten Halaman Aktif */}
        <main className={isFullPageForm ? 'w-full flex-1 p-0 flex flex-col' : 'flex-1 p-4 sm:p-6 md:pb-8'}>
          <motion.div
            key={currentRouteKey}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className={isFullPageForm ? 'w-full flex-1' : 'max-w-7xl w-full mx-auto flex-1'}
          >
          {editingProduct ? (
            <ProductEditPage
              productId={editingProduct}
              onClose={closeProductEdit}
            />
          ) : isCurrentlyAdmin ? (
            currentUser?.is_superadmin || canAccess('admin_users:view', currentUser, isDevMode) ? (
              <AdminView />
            ) : (
              <ForbiddenView pageName="Panel Super Admin" />
            )
          ) : isProfileActive ? (
            <ProfileView />
          ) : activeProductionStage === 'PROD_2' ? (
            <>
              {activeProd2Tab === 'PPIC_SALES' && (
                canAccess('ppic_sales:view', currentUser, isDevMode) ? (
                  <PpicSalesReportView />
                ) : (
                  <ForbiddenView pageName="Laporan Penjualan (PPIC)" />
                )
              )}
              {activeProd2Tab === 'PPIC_FG_STOCK' && (
                canAccess('ppic_fg_stock:view', currentUser, isDevMode) ? (
                  <PpicFinishedGoodsView />
                ) : (
                  <ForbiddenView pageName="Stok Barang Jadi (PPIC)" />
                )
              )}
              {(activeProd2Tab === 'INBOUND' || activeProd2Tab === 'ASSEMBLY') && (
                canAccess('prod2_assembly:view', currentUser, isDevMode) ? (
                  <Production2View />
                ) : (
                  <ForbiddenView pageName="Produksi 2: Assembly / Cetak" />
                )
              )}
              {activeProd2Tab === 'FREEZER' && (
                canAccess('prod2_packing:view', currentUser, isDevMode) ? (
                  <Production2View />
                ) : (
                  <ForbiddenView pageName="Produksi 2: Packing & Freezer" />
                )
              )}
              {activeProd2Tab === 'PRODUCTS' && (
                canAccess('freezer_sales:view', currentUser, isDevMode) ? (
                  <Production2View />
                ) : (
                  <ForbiddenView pageName="Produksi 2: Stok Produk Jadi" />
                )
              )}
              {(activeProd2Tab === 'POS' || activeProd2Tab === 'POS_QUEUE' || activeProd2Tab === 'POS_RECAP') && (
                canAccess('pos:view', currentUser, isDevMode) ? (
                  <POSView />
                ) : (
                  <ForbiddenView pageName="Kasir & POS" />
                )
              )}
              {activeProd2Tab === 'POS_MANAGE' && (
                canAccess('freezer_sales:edit_price', currentUser, isDevMode) ||
                canAccess('freezer_sales:update', currentUser, isDevMode) ||
                canAccess('promotions:view', currentUser, isDevMode) ? (
                  <POSStoreManageView />
                ) : (
                  <ForbiddenView pageName="Kelola Toko POS" />
                )
              )}
              {activeProd2Tab === 'LOGS' && (
                canAccess('logs:view', currentUser, isDevMode) ? (
                  <CustodyLogsView />
                ) : (
                  <ForbiddenView pageName="Riwayat Produksi 2" />
                )
              )}
            </>
          ) : (
            <>
              {activeStation === 'PLAN' && (
                canAccess('plan:view', currentUser, isDevMode) ? (
                  <ProductionPlanView />
                ) : (
                  <ForbiddenView pageName="Rencana Produksi (PPIC)" />
                )
              )}
              {activeStation === 'SUMMARY' && (
                canAccess('ppic_recap:view', currentUser, isDevMode) ? (
                  <PpicDailySummaryView />
                ) : (
                  <ForbiddenView pageName="Rekapitulasi Harian PPIC" />
                )
              )}
              {activeStation === 'SUPPLIER' && (
                canAccess('inbound:view', currentUser, isDevMode) ? (
                  <SupplierInboundView />
                ) : (
                  <ForbiddenView pageName="Barang Masuk Supplier" />
                )
              )}
              {activeStation === 'MEAT' && (
                canAccess('meat:view', currentUser, isDevMode) ? (
                  <MeatStation />
                ) : (
                  <ForbiddenView pageName="Stasiun Daging & Mixer" />
                )
              )}
              {activeStation === 'SEASONING' && (
                canAccess('seasoning:view', currentUser, isDevMode) ? (
                  <SeasoningStation />
                ) : (
                  <ForbiddenView pageName="Stasiun Bumbu Sparta" />
                )
              )}
              {activeStation === 'WRAPPER' && (
                canAccess('wrapper:view', currentUser, isDevMode) ? (
                  <WrapperStation />
                ) : (
                  <ForbiddenView pageName="Stasiun Kulit Pangsit" />
                )
              )}
              {activeStation === 'SAUCE' && (
                canAccess('sauce:view', currentUser, isDevMode) ? (
                  <SauceStation />
                ) : (
                  <ForbiddenView pageName="Stasiun Saos Dimsum" />
                )
              )}
              {activeStation === 'LOGS' && (
                canAccess('logs:view', currentUser, isDevMode) ? (
                  <CustodyLogsView />
                ) : (
                  <ForbiddenView pageName="Riwayat Rantai Kustodi" />
                )
              )}
            </>
          )}
          </motion.div>
        </main>
      </div>

      {/* Bottom Navigation Terpadu & Responsif (khusus mobile < md) */}
      <BottomNav />

      {/* Bottom Sheet Pindah Stasiun (Hanya jika pengguna punya > 1 stasiun di halaman stasiun) */}
      {showStationChip && (
        <StationSheet
          isOpen={isStationSheetOpen}
          onClose={() => setIsStationSheetOpen(false)}
          activeStation={activeStation}
          onSelectStation={(stId) => setStation(stId)}
          stations={allowedP1Stations}
        />
      )}

      {/* Toast Notification Floating */}
      <ToastNotification />

      {/* Modal Cetak Label */}
      <QRCodeModal />

      {/* Modal Scanner QR Kamera */}
      <CameraQRScannerModal />
    </div>
  )
}
