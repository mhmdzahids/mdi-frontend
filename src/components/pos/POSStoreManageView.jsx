import { useProduction1Store } from '../../store/production1Store'
import { canAccess } from '../../utils/rbac'
import ProductsView from '../ProductsView'
import PromotionsManagementView from '../promotions/PromotionsManagementView'

export default function POSStoreManageView() {
  const currentUser = useProduction1Store((s) => s.currentUser)
  const isDevMode = useProduction1Store((s) => s.isDevMode)

  const canManageCatalog =
    canAccess('freezer_sales:edit_price', currentUser, isDevMode) ||
    canAccess('freezer_sales:update', currentUser, isDevMode)
  const canManagePromo = canAccess('promotions:view', currentUser, isDevMode)

  return (
    <div className="space-y-6 pb-24 md:pb-8">
      <div className="px-1">
        <h1 className="text-lg font-semibold text-[#2C3E50] font-heading">
          Kelola Toko POS
        </h1>
        <p className="text-xs text-[#556575]">
          Atur katalog harga, diskon produk, banner promosi, dan kupon dalam satu halaman.
        </p>
      </div>

      {canManageCatalog && <ProductsView embedded />}

      {canManagePromo && <PromotionsManagementView unified />}
    </div>
  )
}
