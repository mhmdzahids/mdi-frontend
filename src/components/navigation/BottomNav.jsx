import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Avatar } from '../ui/Avatar'
import { useNavigationTabs } from './useNavigationTabs'

/**
 * Navigasi Bawah khusus viewport ponsel (< md).
 * Pada layar tablet dan desktop digantikan oleh CMSSidebar.
 */
export default function BottomNav() {
  const shouldReduceMotion = useReducedMotion()
  const { isSuper, isHidden, isWideWorkspace, mobileTabs } = useNavigationTabs()
  const listRef = useRef(null)
  const itemRefs = useRef({})
  const [indicatorLeft, setIndicatorLeft] = useState(null)

  const activeTab = mobileTabs.find((t) => t.isActive)
  const activeKey = activeTab?.key || null
  const tabCount = mobileTabs.length

  useEffect(() => {
    const updateIndicator = () => {
      if (!activeKey || !listRef.current) {
        setIndicatorLeft(null)
        return
      }
      const activeEl = itemRefs.current[activeKey]
      if (!activeEl) {
        setIndicatorLeft(null)
        return
      }
      // Hitung posisi horizontal lokal terhadap <ul> agar kebal terhadap perubahan scrollY halaman
      setIndicatorLeft(activeEl.offsetLeft + activeEl.offsetWidth / 2)
    }

    updateIndicator()
    window.addEventListener('resize', updateIndicator)
    return () => window.removeEventListener('resize', updateIndicator)
  }, [activeKey, tabCount, isSuper, isWideWorkspace])

  if (isHidden) {
    return null
  }

  return (
    <nav
      aria-label="Navigasi Utama Bawah"
      className={`md:hidden fixed bottom-0 left-0 right-0 ${
        isWideWorkspace ? 'max-w-7xl' : 'max-w-md'
      } mx-auto bg-white border-t border-[#EDE8DF] rounded-t-2xl shadow-[0_-4px_16px_rgba(44,62,80,0.04)] z-40 flex items-center min-h-[64px] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] px-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))] select-none`}
    >
      <ul
        ref={listRef}
        role="list"
        className={`relative flex items-center w-full list-none p-0 m-0 ${
          isSuper ? 'justify-center gap-12 sm:gap-20' : 'justify-around'
        }`}
      >
        {indicatorLeft !== null && (
          <span
            aria-hidden="true"
            data-testid="bottom-nav-active-indicator"
            style={{ left: `${indicatorLeft}px` }}
            className={`pointer-events-none absolute top-0 -translate-x-1/2 w-8 h-1 rounded-full bg-[#3A6B80] ${
              shouldReduceMotion ? '' : 'transition-[left] duration-200 ease-out'
            }`}
          />
        )}

        {mobileTabs.map((tab) => {
          const Icon = tab.icon
          const isActive = tab.isActive

          return (
            <li
              key={tab.key}
              ref={(el) => {
                if (el) itemRefs.current[tab.key] = el
                else delete itemRefs.current[tab.key]
              }}
              className={isSuper ? 'flex justify-center' : 'flex-1 flex justify-center min-w-0'}
            >
              <motion.button
                type="button"
                whileTap={shouldReduceMotion ? undefined : { scale: 0.92 }}
                onClick={tab.onClick}
                aria-current={isActive ? 'page' : undefined}
                className={`relative ${
                  isSuper ? 'w-24' : 'w-full max-w-[96px]'
                } min-h-[48px] min-w-[48px] flex flex-col items-center justify-center transition-colors cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A6B80] focus-visible:ring-offset-2 py-1.5 px-1 ${
                  isActive ? 'text-[#2A5266]' : 'text-[#556575] hover:text-[#2C3E50]'
                }`}
              >
                {tab.isProfile ? (
                  <div className="flex items-center justify-center h-[24px]" aria-hidden="true">
                    <Avatar size="sm" active={isActive} />
                  </div>
                ) : (
                  <Icon className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
                )}

                <span className="text-[11px] font-semibold mt-1 tracking-tight leading-none truncate max-w-full">
                  {tab.label}
                </span>
              </motion.button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
