import { useState, useEffect, useCallback, useMemo } from 'react'
import { Plus } from 'lucide-react'
import { useProduction1Store } from '../../store/production1Store'
import { canAccess } from '../../utils/rbac'
import { apiGet } from '../../utils/api'
import ProductsView from '../ProductsView'
import PromotionsManagementView from '../promotions/PromotionsManagementView'

export default function POSStoreManageView() {
  const currentUser = useProduction1Store((s) => s.currentUser)
  const isDevMode = useProduction1Store((s) => s.isDevMode)
  const catalogProducts = useProduction1Store((s) => s.catalogProducts) || []
  const fetchCatalogProducts = useProduction1Store((s) => s.fetchCatalogProducts)

  const canManageCatalog =
    canAccess('freezer_sales:edit_price', currentUser, isDevMode) ||
    canAccess('freezer_sales:update', currentUser, isDevMode)
  const canManagePromo = canAccess('promotions:view', currentUser, isDevMode)
  const canEditPromo = canAccess('promotions:manage', currentUser, isDevMode)

  const tabs = useMemo(() => {
    const list = []
    if (canManageCatalog) list.push({ id: 'PRODUCTS', label: 'Produk' })
    if (canManagePromo) {
      list.push({ id: 'BANNERS', label: 'Banner' })
      list.push({ id: 'VOUCHERS', label: 'Kupon' })
    }
    return list
  }, [canManageCatalog, canManagePromo])

  const [activeTab, setActiveTab] = useState(() => (canManageCatalog ? 'PRODUCTS' : 'BANNERS'))
  const [promoSummaryData, setPromoSummaryData] = useState({ banners: [], vouchers: [] })
  const [bannerModalNonce, setBannerModalNonce] = useState(0)
  const [voucherModalNonce, setVoucherModalNonce] = useState(0)

  const effectiveTab = tabs.some((t) => t.id === activeTab) ? activeTab : (tabs[0]?.id || 'PRODUCTS')

  useEffect(() => {
    if (canManageCatalog) {
      fetchCatalogProducts()
    }
  }, [canManageCatalog, fetchCatalogProducts])

  useEffect(() => {
    if (!canManagePromo) return
    let active = true
    Promise.all([
      apiGet('/promotions/banners', { silent: true }).catch(() => []),
      apiGet('/promotions/vouchers', { silent: true }).catch(() => [])
    ]).then(([banners, vouchers]) => {
      if (!active) return
      setPromoSummaryData({
        banners: Array.isArray(banners) ? banners : [],
        vouchers: Array.isArray(vouchers) ? vouchers : []
      })
    })
    return () => {
      active = false
    }
  }, [canManagePromo])

  const handlePromoDataChange = useCallback(({ banners, vouchers }) => {
    setPromoSummaryData((prev) => ({
      banners: Array.isArray(banners) ? banners : prev.banners,
      vouchers: Array.isArray(vouchers) ? vouchers : prev.vouchers
    }))
  }, [])

  const totalProducts = catalogProducts.length
  const activeProducts = catalogProducts.filter((p) => Boolean(p.is_active ?? p.isDisplayActive)).length
  const discountedProducts = catalogProducts.filter((p) => Boolean(p.is_discount)).length

  const totalBanners = promoSummaryData.banners.length
  const activeBanners = promoSummaryData.banners.filter((b) => Boolean(b.is_active)).length
  const activeVouchers = promoSummaryData.vouchers.filter((v) => Boolean(v.is_active)).length
  const totalRedeemed = promoSummaryData.vouchers.reduce((acc, v) => acc + (v.used_count || 0), 0)

  const gridColsDesktop = canManageCatalog && canManagePromo ? 'lg:grid-cols-4' : 'lg:grid-cols-2'
  const mobileTabGridCols = tabs.length === 3 ? 'grid-cols-3' : tabs.length === 2 ? 'grid-cols-2' : 'grid-cols-1'

  return (
    <div className="space-y-4 pb-24 md:pb-8">
      {/* Strip Metrik Terpadu (Center of Information) */}
      <div className={`grid grid-cols-2 ${gridColsDesktop} gap-3 items-stretch`}>
        {canManageCatalog && (
          <>
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EDE8DF] shadow-2xs flex flex-col justify-between">
              <div className="text-xs font-medium text-[#556575]">Produk aktif</div>
              <div className="mt-2 text-xl sm:text-2xl font-semibold tabular-nums text-[#3A6B80] leading-none">
                {activeProducts}
              </div>
              <div className="text-xs text-[#556575] mt-1 tabular-nums">dari {totalProducts} SKU</div>
            </div>

            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EDE8DF] shadow-2xs flex flex-col justify-between">
              <div className="text-xs font-medium text-[#556575]">Produk diskon</div>
              <div className={`mt-2 text-xl sm:text-2xl font-semibold tabular-nums leading-none ${discountedProducts > 0 ? 'text-[#8F6A16]' : 'text-[#2C3E50]'}`}>
                {discountedProducts}
              </div>
              <div className="text-xs text-[#556575] mt-1">promo harga aktif</div>
            </div>
          </>
        )}

        {canManagePromo && (
          <>
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EDE8DF] shadow-2xs flex flex-col justify-between">
              <div className="text-xs font-medium text-[#556575]">Banner tayang</div>
              <div className="mt-2 text-xl sm:text-2xl font-semibold tabular-nums text-[#3A6B80] leading-none">
                {activeBanners}
              </div>
              <div className="text-xs text-[#556575] mt-1 tabular-nums">dari {totalBanners} banner</div>
            </div>

            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#EDE8DF] shadow-2xs flex flex-col justify-between">
              <div className="text-xs font-medium text-[#556575]">Kupon aktif</div>
              <div className="mt-2 text-xl sm:text-2xl font-semibold tabular-nums text-[#216347] leading-none">
                {activeVouchers}
              </div>
              <div className="text-xs text-[#556575] mt-1 tabular-nums">{totalRedeemed}x diklaim</div>
            </div>
          </>
        )}
      </div>

      {/* Bar Tab Kontekstual + CTA Primer */}
      {tabs.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 w-full">
          <div
            role="tablist"
            aria-label="Navigasi Kelola Toko POS"
            className={`grid ${mobileTabGridCols} sm:flex sm:items-center sm:gap-1.5 bg-white sm:bg-transparent rounded-2xl sm:rounded-none border sm:border-0 border-[#EDE8DF] overflow-hidden sm:overflow-visible w-full sm:w-auto`}
          >
            {tabs.map((tab, idx) => {
              const isActive = effectiveTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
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

          {canEditPromo && effectiveTab === 'BANNERS' && (
            <div className="flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setBannerModalNonce((n) => n + 1)}
                className="h-9 px-3.5 rounded-xl bg-[#2F7D5B] hover:bg-[#256348] active:bg-[#1E523B] text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                <span>Upload Banner</span>
              </button>
            </div>
          )}

          {canEditPromo && effectiveTab === 'VOUCHERS' && (
            <div className="flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setVoucherModalNonce((n) => n + 1)}
                className="h-9 px-3.5 rounded-xl bg-[#2F7D5B] hover:bg-[#256348] active:bg-[#1E523B] text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                <span>Buat Kupon</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Konten Tab Aktif */}
      {effectiveTab === 'PRODUCTS' && canManageCatalog && <ProductsView embedded />}

      {(effectiveTab === 'BANNERS' || effectiveTab === 'VOUCHERS') && canManagePromo && (
        <PromotionsManagementView
          externalSection={effectiveTab}
          openBannerModalNonce={bannerModalNonce}
          openVoucherModalNonce={voucherModalNonce}
          onDataChange={handlePromoDataChange}
        />
      )}
    </div>
  )
}
