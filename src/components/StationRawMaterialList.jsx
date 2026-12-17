import { useMemo, useState } from 'react'
import { Button } from './ui/Button'

/**
 * Daftar bahan baku di ruangan yang dikelompokkan berdasarkan jenis/nama bahan
 * dengan ringkasan total per kategori dan chip filter cepat di dalam card yang sama.
 */
export default function StationRawMaterialList({
  items = [],
  emptyText = 'Belum ada bahan baku di ruangan.'
}) {
  const [selectedGroup, setSelectedGroup] = useState('ALL')

  const groups = useMemo(() => {
    const map = new Map()
    for (const item of items) {
      const displayName = String(item.itemName || 'Bahan Baku').trim() || 'Bahan Baku'
      const normKey = displayName.toLowerCase()
      if (!map.has(normKey)) {
        map.set(normKey, {
          key: normKey,
          label: displayName,
          lots: []
        })
      }
      map.get(normKey).lots.push(item)
    }

    return Array.from(map.values()).map((grp) => {
      const unitTotals = new Map()
      for (const lot of grp.lots) {
        const unitLabel = String(lot.unit || 'KG').trim() || 'KG'
        const qtyNum = Number(lot.quantity) || 0
        unitTotals.set(unitLabel, (unitTotals.get(unitLabel) || 0) + qtyNum)
      }
      const totalLabel = Array.from(unitTotals.entries())
        .map(([u, total]) => {
          const rounded = Math.round(total * 100) / 100
          return `${rounded} ${u}`
        })
        .join(' + ')

      return {
        ...grp,
        totalLabel
      }
    })
  }, [items])

  const effectiveGroup = useMemo(() => {
    if (selectedGroup === 'ALL') return 'ALL'
    return groups.some((g) => g.key === selectedGroup) ? selectedGroup : 'ALL'
  }, [selectedGroup, groups])

  const visibleGroups = useMemo(() => {
    if (effectiveGroup === 'ALL') return groups
    return groups.filter((g) => g.key === effectiveGroup)
  }, [groups, effectiveGroup])

  if (items.length === 0) {
    return (
      <div className="bg-[#F5F1EB] border border-[#EDE8DF] rounded-xl p-5 text-center text-[#6B7B8D] text-xs">
        {emptyText}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {groups.length >= 2 && (
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
          role="tablist"
          aria-label="Filter jenis bahan baku"
        >
          <button
            type="button"
            role="tab"
            aria-selected={effectiveGroup === 'ALL'}
            onClick={() => setSelectedGroup('ALL')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
              effectiveGroup === 'ALL'
                ? 'bg-[#2C3E50] text-white border-[#2C3E50]'
                : 'bg-[#F5F1EB] text-[#556575] border-[#EDE8DF] hover:bg-[#EDE8DF]'
            }`}
          >
            Semua ({items.length})
          </button>
          {groups.map((group) => {
            const isActive = effectiveGroup === group.key
            return (
              <button
                key={group.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedGroup(group.key)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[#2C3E50] text-white border-[#2C3E50]'
                    : 'bg-[#F5F1EB] text-[#556575] border-[#EDE8DF] hover:bg-[#EDE8DF]'
                }`}
              >
                {group.label} ({group.lots.length})
              </button>
            )
          })}
        </div>
      )}

      <div className="space-y-3">
        {visibleGroups.map((group) => (
          <div key={group.key}>
            <div className="flex items-baseline justify-between gap-2 px-0.5 mb-1.5">
              <span className="text-xs font-bold text-[#2C3E50] truncate">
                {group.label}
              </span>
              <span className="text-[11px] font-semibold text-[#3A6B80] tabular-nums shrink-0">
                {group.totalLabel} · {group.lots.length} lot
              </span>
            </div>

            <div className="bg-[#F5F1EB] border border-[#EDE8DF] rounded-xl divide-y divide-[#E6DFD3] overflow-hidden">
              {group.lots.map((item) => (
                <div
                  key={item.key || item.lotCode}
                  className="px-3 py-2.5 flex items-center justify-between text-xs gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-semibold text-[#2C3E50] block truncate">
                      {item.lotCode}
                    </span>
                    <span className="text-[11px] text-[#6B7B8D] mt-0.5 block">
                      Tersedia:{' '}
                      <strong className="text-[#2C3E50] tabular-nums font-bold">
                        {item.quantity}
                      </strong>{' '}
                      {item.unit || 'KG'}
                    </span>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={item.onUse}
                  >
                    Gunakan
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
