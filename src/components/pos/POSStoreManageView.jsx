import { useState } from 'react'
import { useProduction1Store } from '../../store/production1Store'
import { canAccess } from '../../utils/rbac'
import { SegmentedControl } from '../ui/SegmentedControl'
import ProductsView from '../ProductsView'
import PromotionsManagementView from '../promotions/PromotionsManagementView'

export default function POSStoreManageView() {
  const currentUser = useProduction1Store((s) => s.currentUser)
  const isDevMode = useProduction1Store((s) => s.isDevMode)

  const canManageCatalog =
    canAccess('freezer_sales:edit_price', currentUser, isDevMode) ||
    canAccess('freezer_sales:update', currentUser, isDevMode)
  const canManagePromo = canAccess('promotions:view', currentUser, isDevMode)

  const [subTab, setSubTab] = useState(canManageCatalog ? 'CATALOG' : 'PROMO')
  const effectiveTab = subTab === 'CATALOG' && canManageCatalog ? 'CATALOG' : 'PROMO'

  return (
    <div className="space-y-3.5 pb-24">
      {canManageCatalog && canManagePromo && (
        <SegmentedControl
          options={[
            { value: 'CATALOG', label: 'Harga & Diskon' },
            { value: 'PROMO', label: 'Promo & Banner' }
          ]}
          value={effectiveTab}
          onChange={setSubTab}
        />
      )}

      {effectiveTab === 'CATALOG' && canManageCatalog ? (
        <ProductsView />
      ) : canManagePromo ? (
        <PromotionsManagementView />
      ) : null}
    </div>
  )
}
