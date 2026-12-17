import { useState, useMemo } from 'react'
import { Card, CardContent } from './ui/Card'

const VB_WIDTH = 560
const VB_HEIGHT = 260
const PAD_LEFT = 64
const PAD_RIGHT = 14
const PAD_TOP = 16
const PAD_BOTTOM = 28

function formatRp(amount) {
  if (amount === null || amount === undefined) return '-'
  return `Rp ${new Intl.NumberFormat('id-ID').format(Number(amount) || 0)}`
}

function formatCompactYAxis(val, metric) {
  const num = Number(val || 0)
  if (metric === 'PACKS') {
    return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num)}`
  }
  if (num === 0) return 'Rp 0'
  if (num >= 1_000_000) {
    const jt = num / 1_000_000
    return `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(jt)} jt`
  }
  if (num >= 1_000) {
    const rb = num / 1_000
    return `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(rb)} rb`
  }
  return `Rp ${Math.round(num)}`
}

function formatShortDate(isoStr) {
  if (!isoStr || isoStr.length < 10) return isoStr || ''
  const parts = isoStr.slice(0, 10).split('-')
  if (parts.length !== 3) return isoStr
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  if (isNaN(dt.getTime())) return isoStr
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(dt)
}

function niceCeil(rawMax, isInteger = false) {
  if (rawMax <= 0) return 0
  if (isInteger && rawMax < 2) return 2
  const pow = 10 ** Math.floor(Math.log10(rawMax))
  const norm = rawMax / pow
  const steps = [1, 2, 4, 5, 6, 8, 10]
  const step = steps.find((s) => norm <= s) || 10
  return step * pow
}

export default function SalesTrendChart({
  dailyTrend = [],
  hourlyTrend = null,
  canViewRevenue = false,
  isLoading = false,
  className = ''
}) {
  const [metric, setMetric] = useState('REVENUE')
  const [activeKey, setActiveKey] = useState(null)

  const activeMetric = canViewRevenue ? metric : 'PACKS'

  const { chartTitle, points } = useMemo(() => {
    if (Array.isArray(hourlyTrend) && hourlyTrend.length === 24) {
      let firstActive = -1
      let lastActive = -1
      hourlyTrend.forEach((h, idx) => {
        if ((h?.packs || 0) > 0 || (h?.transactions || 0) > 0) {
          if (firstActive === -1) firstActive = idx
          lastActive = idx
        }
      })
      const startHour = firstActive >= 0 ? Math.min(8, firstActive) : 8
      const endHour = lastActive >= 0 ? Math.max(21, lastActive) : 21
      return {
        chartTitle: 'Tren per jam',
        points: hourlyTrend.slice(startHour, endHour + 1).map((h) => ({
          key: h.label,
          label: h.label,
          revenue: Number(h.revenue || 0),
          packs: Number(h.packs || 0),
          transactions: Number(h.transactions || 0)
        }))
      }
    }

    return {
      chartTitle: 'Tren harian',
      points: (dailyTrend || []).map((d) => {
        const shortLabel = formatShortDate(d.date)
        return {
          key: d.date,
          label: shortLabel,
          revenue: Number(d.revenue || 0),
          packs: Number(d.packs || 0),
          transactions: Number(d.transactions || 0)
        }
      })
    }
  }, [dailyTrend, hourlyTrend])

  const activePoint = useMemo(
    () => points.find((pt) => pt.key === activeKey) || null,
    [points, activeKey]
  )

  const rawMax = useMemo(() => {
    if (points.length === 0) return 0
    return Math.max(0, ...points.map((pt) => (activeMetric === 'REVENUE' ? pt.revenue : pt.packs)))
  }, [points, activeMetric])

  const maxVal = useMemo(
    () => niceCeil(rawMax, activeMetric === 'PACKS'),
    [rawMax, activeMetric]
  )

  const plotW = VB_WIDTH - PAD_LEFT - PAD_RIGHT
  const plotH = VB_HEIGHT - PAD_TOP - PAD_BOTTOM
  const baseLineY = PAD_TOP + plotH
  const gridTicks = [0, maxVal / 2, maxVal]
  const labelStep = points.length <= 10 ? 1 : Math.ceil(points.length / 8)
  const slotW = points.length > 0 ? plotW / points.length : plotW
  const barW = Math.min(40, Math.max(10, slotW * 0.56))

  const barBaseColor = activeMetric === 'REVENUE' ? '#216347' : '#3A6B80'
  const barHoverColor = activeMetric === 'REVENUE' ? '#194D36' : '#2A5266'

  const activePointInfo = useMemo(() => {
    const activeIdx = points.findIndex((pt) => pt.key === activeKey)
    if (activeIdx < 0) return null
    const pt = points[activeIdx]
    const slotX = PAD_LEFT + activeIdx * slotW
    const barCenterX = slotX + slotW / 2
    const val = activeMetric === 'REVENUE' ? pt.revenue : pt.packs
    const barH = maxVal > 0 && val > 0 ? Math.max(4, (val / maxVal) * plotH) : 0
    const barY = baseLineY - barH
    const placeOnLeft = barCenterX > PAD_LEFT + plotW * 0.55
    const topPct = barH > 0
      ? Math.min(62, Math.max(6, ((barY - 10) / VB_HEIGHT) * 100))
      : 28

    return {
      point: pt,
      placeOnLeft,
      topPct,
      leftPct: Math.min(65, ((slotX + slotW) / VB_WIDTH) * 100),
      rightPct: Math.min(65, ((VB_WIDTH - slotX) / VB_WIDTH) * 100)
    }
  }, [points, activeKey, slotW, activeMetric, maxVal, plotH, baseLineY, plotW])

  return (
    <Card className={`border border-[#EDE8DF] shadow-2xs ${className}`}>
      <CardContent className="p-4 flex-1 flex flex-col gap-2.5">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#2C3E50] shrink-0">{chartTitle}</h2>

          {canViewRevenue && (
            <div className="inline-flex items-center bg-[#F5F1EB] p-0.5 rounded-lg border border-[#EDE8DF] shrink-0">
              <button
                type="button"
                onClick={() => setMetric('REVENUE')}
                className={`min-h-[30px] px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  activeMetric === 'REVENUE'
                    ? 'bg-white text-[#216347] shadow-2xs font-semibold'
                    : 'text-[#556575] hover:text-[#2C3E50]'
                }`}
              >
                Omzet
              </button>
              <button
                type="button"
                onClick={() => setMetric('PACKS')}
                className={`min-h-[30px] px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  activeMetric === 'PACKS'
                    ? 'bg-white text-[#3A6B80] shadow-2xs font-semibold'
                    : 'text-[#556575] hover:text-[#2C3E50]'
                }`}
              >
                Pack
              </button>
            </div>
          )}
        </div>

        {/* SVG Chart */}
        <div className="relative w-full flex-1 flex items-center">
          {activePointInfo && (
            <div
              role="status"
              aria-live="polite"
              style={{
                top: `${activePointInfo.topPct}%`,
                ...(activePointInfo.placeOnLeft
                  ? { right: `${activePointInfo.rightPct}%` }
                  : { left: `${activePointInfo.leftPct}%` })
              }}
              className={`pointer-events-none absolute z-10 bg-white/95 backdrop-blur-xs border border-[#EDE8DF] rounded-xl px-2.5 py-1.5 shadow-sm text-[11px] leading-snug whitespace-nowrap tabular-nums ${
                activePointInfo.placeOnLeft ? 'mr-1.5' : 'ml-1.5'
              }`}
            >
              <div className="font-bold text-[#2C3E50]">
                {activePointInfo.point.label}
              </div>
              {canViewRevenue && (
                <div className="font-semibold text-[#216347]">
                  {formatRp(activePointInfo.point.revenue)}
                </div>
              )}
              <div className="text-[#556575]">
                {activePointInfo.point.packs} pack · {activePointInfo.point.transactions} order
              </div>
            </div>
          )}

          <svg
            viewBox={`0 0 ${VB_WIDTH} ${VB_HEIGHT}`}
            className="w-full h-[210px] lg:h-full lg:min-h-[260px] select-none overflow-visible"
            role="img"
            aria-label={`${chartTitle} penjualan`}
            onMouseLeave={() => setActiveKey(null)}
          >
            {/* Horizontal Gridlines & Y-Axis Labels */}
            {gridTicks.map((tickVal, idx) => {
              const ratio = maxVal > 0 ? tickVal / maxVal : idx / 2
              const yPos = baseLineY - ratio * plotH
              const isBase = idx === 0
              return (
                <g key={`grid-${idx}`}>
                  <line
                    x1={PAD_LEFT}
                    y1={yPos}
                    x2={VB_WIDTH - PAD_RIGHT}
                    y2={yPos}
                    stroke="#EDE8DF"
                    strokeWidth={1}
                    strokeDasharray={isBase ? undefined : '4 4'}
                  />
                  {(maxVal > 0 || isBase) && (
                    <text
                      x={PAD_LEFT - 10}
                      y={yPos + 4}
                      textAnchor="end"
                      fill="#556575"
                      fontSize="11"
                      className="tabular-nums"
                    >
                      {formatCompactYAxis(tickVal, activeMetric)}
                    </text>
                  )}
                </g>
              )
            })}

            {/* Empty / Loading Overlay inside Chart Area */}
            {maxVal === 0 && !activePoint && (
              <text
                x={PAD_LEFT + plotW / 2}
                y={PAD_TOP + plotH / 2 + 4}
                textAnchor="middle"
                fill="#556575"
                fontSize="12"
              >
                {isLoading && points.length === 0 ? 'Memuat grafik...' : 'Belum ada penjualan'}
              </text>
            )}

            {/* Bar Slots & X-Axis Labels */}
            {points.map((pt, idx) => {
              const slotX = PAD_LEFT + idx * slotW
              const centerX = slotX + slotW / 2
              const val = activeMetric === 'REVENUE' ? pt.revenue : pt.packs
              const barH = maxVal > 0 && val > 0 ? Math.max(4, (val / maxVal) * plotH) : 0
              const barY = baseLineY - barH
              const isHovered = activeKey === pt.key
              const hasActive = activePoint !== null
              const showLabel = (idx % labelStep === 0 && (points.length - 1 - idx) >= labelStep) || idx === points.length - 1
              const tooltipText = canViewRevenue
                ? `${pt.label}: ${formatRp(pt.revenue)} · ${pt.packs} pack · ${pt.transactions} order`
                : `${pt.label}: ${pt.packs} pack · ${pt.transactions} order`

              return (
                <g key={pt.key}>
                  {/* Subtle Highlight Column on Hover */}
                  {isHovered && (
                    <rect
                      x={slotX + 2}
                      y={PAD_TOP}
                      width={Math.max(4, slotW - 4)}
                      height={plotH}
                      rx={6}
                      fill="#FAF8F4"
                    />
                  )}

                  {/* Data Bar or Baseline Tick */}
                  {barH > 0 ? (
                    <rect
                      x={centerX - barW / 2}
                      y={barY}
                      width={barW}
                      height={barH}
                      rx={5}
                      fill={isHovered ? barHoverColor : barBaseColor}
                      opacity={hasActive && !isHovered ? 0.45 : 1}
                      className="transition-opacity duration-150"
                    />
                  ) : (
                    maxVal > 0 && (
                      <rect
                        x={centerX - Math.min(barW, 18) / 2}
                        y={baseLineY - 2}
                        width={Math.min(barW, 18)}
                        height={2}
                        rx={1}
                        fill="#EDE8DF"
                      />
                    )
                  )}

                  {/* X-Axis Label */}
                  {showLabel && (
                    <text
                      x={centerX}
                      y={baseLineY + 18}
                      textAnchor="middle"
                      fill={isHovered ? '#2C3E50' : '#556575'}
                      fontWeight={isHovered ? 600 : 400}
                      fontSize="11"
                      className="tabular-nums"
                    >
                      {pt.label}
                    </text>
                  )}

                  {/* Interactive Hit Target */}
                  <rect
                    x={slotX}
                    y={PAD_TOP}
                    width={slotW}
                    height={plotH + PAD_BOTTOM}
                    fill="transparent"
                    className="cursor-pointer focus:outline-none"
                    tabIndex={0}
                    role="button"
                    aria-label={tooltipText}
                    onMouseEnter={() => setActiveKey(pt.key)}
                    onFocus={() => setActiveKey(pt.key)}
                    onBlur={() => setActiveKey((prev) => (prev === pt.key ? null : prev))}
                    onClick={() => setActiveKey(pt.key)}
                  >
                    <title>{tooltipText}</title>
                  </rect>
                </g>
              )
            })}
          </svg>
        </div>
      </CardContent>
    </Card>
  )
}
