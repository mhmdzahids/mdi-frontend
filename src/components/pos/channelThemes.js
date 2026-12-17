export const OJOL_PLATFORMS = [
  {
    id: 'SHOPEEFOOD',
    label: 'ShopeeFood',
    prefix: 'SPF-',
    activeButton: 'border-[#D9421F] bg-[#D9421F] text-white shadow-xs',
    badgeClass: 'border-[#F4B49F] bg-[#FFF1EC] text-[#C43718]',
    prefixText: 'text-[#C43718]',
    ringClass: 'focus-within:border-[#D9421F] focus-within:ring-[#D9421F]/15'
  },
  {
    id: 'GRABFOOD',
    label: 'GrabFood',
    prefix: 'GRB-',
    activeButton: 'border-[#005A2B] bg-[#005A2B] text-white shadow-xs',
    badgeClass: 'border-[#93CBB0] bg-[#E6F3EC] text-[#005A2B]',
    prefixText: 'text-[#005A2B]',
    ringClass: 'focus-within:border-[#005A2B] focus-within:ring-[#005A2B]/15'
  },
  {
    id: 'GOFOOD',
    label: 'GoFood',
    prefix: 'GF-',
    activeButton: 'border-[#008413] bg-[#008413] text-white shadow-xs',
    badgeClass: 'border-[#8CD997] bg-[#EAF9EC] text-[#007210]',
    prefixText: 'text-[#007210]',
    ringClass: 'focus-within:border-[#008413] focus-within:ring-[#008413]/15'
  }
]

const CHANNEL_THEME_MAP = {
  ...Object.fromEntries(OJOL_PLATFORMS.map((p) => [p.id, p])),
  WEBSITE: {
    id: 'WEBSITE',
    label: 'Website',
    activeButton: 'border-[#4685ac] bg-[#4685ac] text-white shadow-xs',
    badgeClass: 'border-[#4685ac]/35 bg-[#4685ac]/10 text-[#4685ac]'
  },
  LAINNYA: {
    id: 'LAINNYA',
    label: 'Lainnya',
    prefix: 'OJL-',
    activeButton: 'border-[#3A6B80] bg-[#3A6B80] text-white shadow-xs',
    badgeClass: 'border-[#CBDDE6] bg-[#EEF5F9] text-[#3A6B80]',
    prefixText: 'text-[#3A6B80]',
    ringClass: 'focus-within:border-[#3A6B80] focus-within:ring-[#3A6B80]/15'
  },
  ALL: {
    id: 'ALL',
    label: 'Semua',
    activeButton: 'border-[#2C3E50] bg-[#2C3E50] text-white shadow-xs',
    badgeClass: 'border-[#EDE8DF] bg-[#FAF8F4] text-[#556575]'
  }
}

export function getChannelTheme(channel) {
  return CHANNEL_THEME_MAP[(channel || '').toUpperCase()] || CHANNEL_THEME_MAP.ALL
}
