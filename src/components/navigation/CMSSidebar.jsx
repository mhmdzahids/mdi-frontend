import { useState, useEffect } from 'react'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useProduction1Store } from '../../store/production1Store'
import { Avatar } from '../ui/Avatar'
import { useNavigationTabs } from './useNavigationTabs'
import logoAdmin from '../../assets/logo_admin.png'

/**
 * Sidebar navigasi CMS untuk viewport tablet dan desktop (md+).
 * Menu dikelompokkan berdasarkan tahap (Produksi 1 & Produksi 2) tanpa tombol switch terpisah.
 */
export default function CMSSidebar() {
  const currentUser = useProduction1Store((s) => s.currentUser)
  const operatorName = useProduction1Store((s) => s.operatorName)
  const operatorId = useProduction1Store((s) => s.operatorId)
  const userRole = useProduction1Store((s) => s.userRole)
  const syncStatus = useProduction1Store((s) => s.syncStatus)

  const {
    isHidden,
    sidebarGroups,
    profileTab
  } = useNavigationTabs()

  // Pada tablet (md..lg), mulai dalam mode rail ringkas agar konten utama tetap lega; desktop mulai terbuka & simpan preferensi
  const [hasManualToggle, setHasManualToggle] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false
    try {
      const saved = localStorage.getItem('mdi_sidebar_collapsed')
      if (saved === 'true' || saved === 'false') return saved === 'true'
    } catch {
      // ignore storage errors
    }
    return window.innerWidth < 1024
  })

  useEffect(() => {
    if (typeof window === 'undefined' || hasManualToggle) return
    const handleResize = () => {
      try {
        if (localStorage.getItem('mdi_sidebar_collapsed') !== null) return
      } catch {
        // ignore
      }
      setIsCollapsed(window.innerWidth < 1024)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [hasManualToggle])

  const handleToggleCollapse = () => {
    setHasManualToggle(true)
    setIsCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem('mdi_sidebar_collapsed', String(next))
      } catch {
        // ignore
      }
      return next
    })
  }

  if (isHidden) return null

  const displayName = currentUser?.is_superadmin
    ? 'Admin'
    : (currentUser?.full_name?.split(' ')[0] || operatorName || operatorId || 'Operator')

  const roleSubtitle = currentUser?.is_superadmin
    ? 'Super Admin'
    : (typeof currentUser?.roles?.[0] === 'string'
        ? currentUser.roles[0]
        : currentUser?.roles?.[0]?.name) ||
      (userRole === 'STAKEHOLDER' || userRole === 'PIC' ? 'PIC' : 'Karyawan')

  return (
    <aside
      aria-label="Sidebar Navigasi Utama"
      className={`hidden md:flex flex-col sticky top-0 h-[100dvh] shrink-0 bg-white border-r border-[#EDE8DF] select-none z-30 transition-[width] duration-200 ease-out motion-reduce:transition-none ${
        isCollapsed ? 'w-[76px]' : 'w-60 lg:w-64'
      }`}
    >
      {/* 1. Brand Header Sidebar + Tombol Lipat */}
      <div
        className={`h-16 px-4 border-b border-[#EDE8DF] flex items-center shrink-0 ${
          isCollapsed ? 'justify-center px-2' : 'justify-between gap-2'
        }`}
      >
        {!isCollapsed && (
          <img
            src={logoAdmin}
            alt="MDI Dimsum MES"
            width={132}
            height={26}
            className="h-6.5 w-auto object-contain select-none pointer-events-none"
          />
        )}

        <button
          type="button"
          onClick={handleToggleCollapse}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
          title={isCollapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
          className="min-w-[40px] min-h-[40px] w-10 h-10 rounded-xl text-[#556575] hover:text-[#2C3E50] hover:bg-[#F5F1EB] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3A6B80]"
        >
          {isCollapsed ? (
            <PanelLeftOpen className="w-[18px] h-[18px] stroke-[1.75]" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="w-[18px] h-[18px] stroke-[1.75]" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* 2. Daftar Menu Navigasi Dikelompokkan per Header (Produksi 1 / Produksi 2) */}
      <nav aria-label="Menu Utama Sidebar" className="flex-1 overflow-y-auto px-3 py-4">
        {sidebarGroups.map((group, groupIndex) => (
          <div
            key={group.key}
            className={
              groupIndex === 0
                ? ''
                : isCollapsed
                ? 'mt-3 pt-3 border-t border-[#EDE8DF]'
                : 'mt-6'
            }
          >
            {group.title && (
              isCollapsed ? (
                <div className="mb-1.5 text-center text-[11px] font-medium text-[#556575] leading-4">
                  {group.shortTitle}
                </div>
              ) : (
                <div className="px-3 mb-2 text-[12px] font-medium text-[#556575] leading-4">
                  {group.title}
                </div>
              )
            )}

            <ul role="list" className="space-y-1 list-none p-0 m-0">
              {group.items.map((tab) => {
                const Icon = tab.icon
                const isActive = tab.isActive

                return (
                  <li key={tab.key}>
                    <button
                      type="button"
                      onClick={tab.onClick}
                      aria-current={isActive ? 'page' : undefined}
                      aria-label={isCollapsed ? `${group.title ? `${group.title} - ` : ''}${tab.label}` : undefined}
                      title={isCollapsed ? `${group.title ? `${group.title}: ` : ''}${tab.label}` : undefined}
                      className={`w-full min-h-[40px] rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3A6B80] ${
                        isCollapsed ? 'justify-center px-0' : 'px-3'
                      } ${
                        isActive
                          ? 'bg-[#EEF5F9] text-[#2A5266] border border-[#CBDDE6] font-medium'
                          : 'text-[#556575] hover:bg-[#F5F1EB] hover:text-[#2C3E50] border border-transparent font-normal'
                      }`}
                    >
                      <span className="w-5 h-5 flex items-center justify-center shrink-0">
                        <Icon className="w-[18px] h-[18px] stroke-[1.75]" aria-hidden="true" />
                      </span>
                      {!isCollapsed && (
                        <span className="text-[14px] leading-5 truncate">
                          {tab.label}
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* 3. Footer Akun Pengguna (Akses Halaman Profil & Status Koneksi) */}
      <div className="p-3 border-t border-[#EDE8DF] shrink-0">
        <button
          type="button"
          onClick={profileTab.onClick}
          aria-current={profileTab.isActive ? 'page' : undefined}
          aria-label="Profil Pengguna"
          title={isCollapsed ? `${displayName} (${roleSubtitle})` : 'Buka Profil Pengguna'}
          className={`w-full min-h-[48px] rounded-[10px] flex items-center gap-2.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#3A6B80] ${
            isCollapsed ? 'justify-center px-0 py-1.5' : 'px-2.5 py-1.5 text-left'
          } ${
            profileTab.isActive
              ? 'bg-[#EEF5F9] border border-[#CBDDE6]'
              : 'hover:bg-[#F5F1EB] border border-transparent'
          }`}
        >
          <div className="relative shrink-0 w-9 h-9 flex items-center justify-center">
            <Avatar size="sm" active={profileTab.isActive} />
            <span
              className={`w-2.5 h-2.5 rounded-full absolute bottom-0 right-0 border-2 border-white transition-colors ${
                syncStatus === 'ONLINE' ? 'bg-[#2F7D5B]' : 'bg-[#556575]'
              }`}
              aria-hidden="true"
            />
          </div>

          {!isCollapsed && (
            <div className="min-w-0 flex-1">
              <span className="text-[13px] font-medium text-[#2C3E50] block truncate leading-tight">
                {displayName}
              </span>
              <span className="text-[12px] text-[#556575] block truncate leading-tight mt-0.5">
                {roleSubtitle}
              </span>
            </div>
          )}
        </button>
      </div>
    </aside>
  )
}
