import { useState, useEffect } from 'react'
import { User, Building2, Calendar, LogOut, KeyRound, ChevronRight, ShieldCheck } from 'lucide-react'
import { motion } from 'motion/react'
import { useProduction1Store } from '../store/production1Store'
import { Avatar } from './ui/Avatar'
import { useLockBodyScroll } from '../utils/useLockBodyScroll'
import BarcodeCalibrationStudio from './BarcodeCalibrationStudio'
import OperationalSettingsCard from './OperationalSettingsCard'
import ChangePasswordModal from './ChangePasswordModal'

function formatIndonesianDate(dateString) {
  if (!dateString) return '-'
  try {
    const d = new Date(dateString)
    if (isNaN(d.getTime())) return '-'
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(d)
  } catch {
    return '-'
  }
}

// Data fallback tanggal terdaftar akun
const DEFAULT_ACCOUNT_REGISTRATIONS = {
  opr_daging: '2024-02-15T08:00:00Z',
  pic_daging: '2023-08-01T08:00:00Z',
  opr_bumbu: '2024-03-10T08:00:00Z',
  pic_bumbu: '2023-09-01T08:00:00Z',
  opr_kulit: '2024-04-05T08:00:00Z',
  pic_kulit: '2023-11-20T08:00:00Z',
  opr_saos: '2024-05-12T08:00:00Z',
  pic_saos: '2024-01-08T08:00:00Z',
  opr_cetak: '2024-06-01T08:00:00Z',
  pic_cetak: '2023-10-15T08:00:00Z',
  opr_packing: '2024-07-15T08:00:00Z',
  pic_packing: '2023-12-01T08:00:00Z',
  opr_gudang: '2024-08-20T08:00:00Z',
  pic_gudang: '2024-01-15T08:00:00Z',
  ppic_ayu: '2023-05-15T08:00:00Z',
  supervisor: '2023-01-10T08:00:00Z'
}

export default function ProfileView() {
  const currentUser = useProduction1Store((s) => s.currentUser)
  const operatorName = useProduction1Store((s) => s.operatorName)
  const operatorId = useProduction1Store((s) => s.operatorId)
  const userRole = useProduction1Store((s) => s.userRole)
  const isPpicUser = useProduction1Store((s) => s.isPpicUser)
  const fetchCurrentUserProfile = useProduction1Store((s) => s.fetchCurrentUserProfile)
  const logout = useProduction1Store((s) => s.logout)

  const isPPIC = Boolean(isPpicUser && isPpicUser())

  const [activeTab, setActiveTab] = useState('ACCOUNT')
  const [showConfirmLogout, setShowConfirmLogout] = useState(false)
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false)
  useLockBodyScroll(showConfirmLogout)

  // Ambil profil lengkap dari backend jika created_at belum ada di session
  useEffect(() => {
    if (!currentUser?.created_at && fetchCurrentUserProfile) {
      fetchCurrentUserProfile()
    }
  }, [currentUser?.created_at, fetchCurrentUserProfile])

  // Karyawan dan PIC tidak berhak mengakses halaman Printer & Label dan Pengaturan
  useEffect(() => {
    if (!isPPIC && activeTab !== 'ACCOUNT') {
      setActiveTab('ACCOUNT')
    }
  }, [isPPIC, activeTab])

  const displayName = currentUser?.full_name || operatorName || operatorId || '-'
  const divisionName = currentUser?.division || '-'
  const userKey = (currentUser?.username || operatorId || '').toLowerCase()
  const rawCreatedAt = currentUser?.created_at || DEFAULT_ACCOUNT_REGISTRATIONS[userKey] || (currentUser?.username ? DEFAULT_ACCOUNT_REGISTRATIONS[currentUser.username] : null)
  const registeredDate = rawCreatedAt ? formatIndonesianDate(rawCreatedAt) : '-'

  const renderLogoutButton = (extraClassName) => (
    <motion.button
      type="button"
      whileTap={{ scale: 0.98 }}
      onClick={() => setShowConfirmLogout(true)}
      className={`px-4 rounded-xl border border-[#FADBD8] bg-[#FDEDEC]/80 hover:bg-[#FDEDEC] text-[#E8352D] font-bold text-xs items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 ${extraClassName}`}
    >
      <LogOut className="w-4 h-4 stroke-[2.2]" />
      <span>Keluar Akun</span>
    </motion.button>
  )

  return (
    <div className="@container w-full flex flex-col space-y-4 pb-4 md:pb-0">
      {/* Header Profil Ringkas */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="bg-white border border-[#EDE8DF] rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-3.5"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="shrink-0">
            <Avatar size="md" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[#1E293B] truncate" title={displayName}>
                {displayName}
              </span>
            </div>
            <span className="text-xs text-[#64748B] block truncate mt-0.5">
              {divisionName}
            </span>
          </div>
        </div>

        {/* Tombol Keluar (non-phone view: pojok kanan header profil) */}
        {renderLogoutButton('hidden md:inline-flex min-h-[44px]')}
      </motion.div>

      {/* Navigasi Kategori (Segmented Switcher) - Khusus Akun PPIC */}
      {isPPIC && (
        <div className="grid grid-cols-3 md:inline-grid md:w-fit md:min-w-[360px] gap-1 bg-[#EDE8DF]/60 p-1 rounded-xl border border-[#EDE8DF]">
          <button
            type="button"
            onClick={() => setActiveTab('ACCOUNT')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center ${activeTab === 'ACCOUNT'
              ? 'bg-white text-[#1E293B] shadow-2xs'
              : 'text-[#556575] hover:text-[#1E293B]'
              }`}
          >
            Akun
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('PRINTER')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center ${activeTab === 'PRINTER'
              ? 'bg-white text-[#1E293B] shadow-2xs'
              : 'text-[#556575] hover:text-[#1E293B]'
              }`}
          >
            Printer & Label
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('SETTINGS')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center ${activeTab === 'SETTINGS'
              ? 'bg-white text-[#1E293B] shadow-2xs'
              : 'text-[#556575] hover:text-[#1E293B]'
              }`}
          >
            Pengaturan
          </button>
        </div>
      )}

      {/* Konten Kategori 1: Akun & Info Pribadi (Semua Akun / Karyawan & PIC) */}
      {(!isPPIC || activeTab === 'ACCOUNT') && (
        <div className="flex flex-col space-y-4">
          <div className="grid grid-cols-1 @3xl:grid-cols-2 gap-4 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white border border-[#EDE8DF] rounded-2xl p-4 shadow-2xs flex flex-col"
            >
              <span className="text-xs font-bold text-[#1E293B] block mb-3">
                Informasi Akun
              </span>

              <div className="divide-y divide-[#EDE8DF]/70">
                <div className="py-2.5 first:pt-0 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#F5F1EB] border border-[#EDE8DF] flex items-center justify-center shrink-0 text-[#64748B]">
                    <User className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] text-[#64748B] block leading-tight">Nama</span>
                    <span className="text-xs font-bold text-[#1E293B] block truncate mt-0.5">{displayName}</span>
                  </div>
                </div>

                <div className="py-2.5 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#F5F1EB] border border-[#EDE8DF] flex items-center justify-center shrink-0 text-[#64748B]">
                    <Building2 className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] text-[#64748B] block leading-tight">Divisi</span>
                    <span className="text-xs font-bold text-[#1E293B] block truncate mt-0.5">{divisionName}</span>
                  </div>
                </div>

                <div className="py-2.5 last:pb-0 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#F5F1EB] border border-[#EDE8DF] flex items-center justify-center shrink-0 text-[#64748B]">
                    <Calendar className="w-4 h-4 stroke-[2]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] text-[#64748B] block leading-tight">Terdaftar Sejak</span>
                    <span className="text-xs font-bold text-[#1E293B] block truncate mt-0.5">{registeredDate}</span>
                  </div>
                </div>
              </div>
            </motion.div>

            <div className="flex flex-col gap-4">
              {/* Menu Khusus Super Admin */}
              {currentUser?.is_superadmin && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                  className="bg-white border border-[#F3DFC9] rounded-2xl p-4 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#FFF6EE] border border-[#F3DFC9] flex items-center justify-center shrink-0 text-[#B25E09]">
                        <ShieldCheck className="w-4 h-4 stroke-[2]" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[#2C3E50] block">Panel Super Admin</span>
                        <span className="text-[11px] text-[#6B7B8D] block leading-tight mt-0.5">
                          Kelola akun pegawai, peran & log aktivitas
                        </span>
                      </div>
                    </div>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        useProduction1Store.getState().openAdmin()
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl border border-[#F3DFC9] bg-[#FFF6EE] hover:bg-[#FDEBD0] text-[#B25E09] font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                    >
                      <span>Buka</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </motion.button>
                  </div>
                </motion.div>
              )}

              {/* Bagian Keamanan Akun (Standar Industri: Tenang, Rapi, & Tanpa Kepanikan) */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                className="bg-white border border-[#EDE8DF] rounded-2xl p-4 shadow-2xs flex-1 flex flex-col justify-between"
              >
                <div>
                  <span className="text-xs font-semibold text-[#1E293B] block mb-3">
                    Keamanan akun
                  </span>

                  <div className="divide-y divide-[#EDE8DF]/70">
                    <div className="pb-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-[#F5F1EB] border border-[#EDE8DF] flex items-center justify-center shrink-0 text-[#556575]">
                          <KeyRound className="w-4 h-4 stroke-[1.75]" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs text-[#556575] block leading-tight">Kata sandi</span>
                          <span className="text-xs font-medium text-[#1E293B] block mt-0.5">••••••••</span>
                        </div>
                      </div>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => setIsChangePasswordOpen(true)}
                        className="min-h-[38px] px-3.5 rounded-xl border border-[#EDE8DF] bg-white hover:bg-[#F5F1EB] text-[#1E293B] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                      >
                        <span>Ubah</span>
                        <ChevronRight className="w-3.5 h-3.5 text-[#556575]" />
                      </motion.button>
                    </div>

                    <div className="pt-2.5 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-[#F5F1EB] border border-[#EDE8DF] flex items-center justify-center shrink-0 text-[#556575]">
                        <ShieldCheck className="w-4 h-4 stroke-[1.75]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-xs text-[#556575] block leading-tight">ID akses &amp; peran</span>
                        <span className="text-xs font-semibold text-[#1E293B] block truncate mt-0.5">
                          @{currentUser?.username || operatorId || '-'} · {userRole || 'Staff'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>

          {/* Modal Ganti Password yang Fokus & Interaktif */}
          <ChangePasswordModal
            isOpen={isChangePasswordOpen}
            onClose={() => setIsChangePasswordOpen(false)}
          />

          {/* Tombol Keluar (khusus phone view) */}
          {renderLogoutButton('flex md:hidden w-full min-h-[48px]')}
        </div>
      )}

      {/* Konten Kategori 2: Printer & Kalibrasi Label (Khusus PPIC) */}
      {isPPIC && activeTab === 'PRINTER' && <BarcodeCalibrationStudio />}

      {/* Konten Kategori 3: Pengaturan Operasional & Pemeliharaan (Khusus PPIC) */}
      {isPPIC && activeTab === 'SETTINGS' && <OperationalSettingsCard />}

      {/* Modal Dialog Konfirmasi Keluar */}
      {showConfirmLogout && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-none transition-opacity overscroll-contain select-none"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowConfirmLogout(false)}
        >
          <div
            className="w-full max-w-xs bg-white rounded-2xl p-5 border border-[#EDE8DF] shadow-lg text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-[#1E293B]">
              Keluar Akun?
            </h3>
            <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
              Sesi kerja akan diakhiri dan kembali ke halaman login.
            </p>

            <div className="grid grid-cols-2 gap-2 mt-4">
              <button
                type="button"
                onClick={() => setShowConfirmLogout(false)}
                className="min-h-[44px] px-3 rounded-xl border border-[#EDE8DF] bg-white hover:bg-[#F5F1EB] text-[#1E293B] font-bold text-xs transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowConfirmLogout(false)
                  logout()
                }}
                className="min-h-[44px] px-3 rounded-xl bg-[#E8352D] hover:bg-[#C92A24] text-white font-bold text-xs transition-all cursor-pointer shadow-2xs"
              >
                Keluar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
