import { useState, useEffect, useRef } from 'react'
import { QrCode, Building, MapPin, Upload, Plus, Trash2, Check, Loader2 } from 'lucide-react'
import { apiGet, apiPut, apiUpload } from '../../utils/api'

export default function AdminPaymentSettingsTab() {
  const [qrisImageUrl, setQrisImageUrl] = useState(null)
  const [bankAccounts, setBankAccounts] = useState([])
  const [storeAddress, setStoreAddress] = useState('')
  const [storePhone, setStorePhone] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isUploading, setIsUploading] = useState(false)
  const [isSavingBanks, setIsSavingBanks] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const fileInputRef = useRef(null)

  useEffect(() => {
    let isMounted = true
    apiGet('/pos/payment-settings')
      .then((res) => {
        if (!isMounted) return
        setQrisImageUrl(res?.qris_image_url || null)
        setBankAccounts(Array.isArray(res?.bank_accounts) ? res.bank_accounts : [])
        setStoreAddress(res?.store_address || '')
        setStorePhone(res?.store_phone || '')
      })
      .catch((err) => {
        if (isMounted) setFeedback({ type: 'error', text: err?.message || 'Gagal memuat pengaturan pembayaran.' })
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })
    return () => {
      isMounted = false
    }
  }, [])

  const handleUploadQris = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setIsUploading(true)
    setFeedback(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await apiUpload('/pos/payment-settings/qris-upload', formData)
      setQrisImageUrl(res?.qris_image_url || null)
      setFeedback({ type: 'success', text: 'PNG QRIS toko berhasil diperbarui.' })
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Gagal mengunggah gambar QRIS.' })
    } finally {
      setIsUploading(false)
    }
  }

  const handleAddAccount = () => {
    setBankAccounts((prev) => [...prev, { bank_name: '', account_number: '', account_name: '' }])
  }

  const handleChangeAccount = (idx, field, val) => {
    setBankAccounts((prev) =>
      prev.map((acc, i) => (i === idx ? { ...acc, [field]: val } : acc))
    )
  }

  const handleRemoveAccount = (idx) => {
    setBankAccounts((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleSaveBankAccounts = async (e) => {
    e.preventDefault()
    const valid = bankAccounts.filter(
      (a) => a.bank_name.trim() || a.account_number.trim() || a.account_name.trim()
    )
    const incomplete = valid.some(
      (a) => !a.bank_name.trim() || !a.account_number.trim() || !a.account_name.trim()
    )
    if (incomplete) {
      setFeedback({ type: 'error', text: 'Lengkapi Nama Bank, Nomor Rekening, dan Atas Nama pada semua baris.' })
      return
    }

    setIsSavingBanks(true)
    setFeedback(null)
    try {
      const res = await apiPut('/pos/payment-settings', {
        bank_accounts: valid,
        store_address: storeAddress.trim(),
        store_phone: storePhone.trim()
      })
      setBankAccounts(res?.bank_accounts || [])
      setStoreAddress(res?.store_address || '')
      setStorePhone(res?.store_phone || '')
      setFeedback({ type: 'success', text: 'Pengaturan rekening dan struk berhasil disimpan.' })
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Gagal menyimpan pengaturan.' })
    } finally {
      setIsSavingBanks(false)
    }
  }

  if (isLoading) {
    return (
      <div className="bg-white border border-[#EDE8DF] rounded-2xl p-8 text-center text-xs text-[#6B7B8D]">
        Memuat pengaturan pembayaran...
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
            feedback.type === 'success'
              ? 'bg-[#EBF7F1] border-[#B6E0C9] text-[#226B4D]'
              : 'bg-[#FDECEC] border-[#F6B8B6] text-[#B82520]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. Upload PNG QRIS Toko */}
      <div className="bg-white border border-[#EDE8DF] rounded-2xl p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F5F1EB] border border-[#EDE8DF] text-[#3A6B80] flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-[#2C3E50]">PNG QRIS Toko</h3>
              <p className="text-[11px] text-[#6B7B8D]">
                Ditampilkan ke pembeli saat kasir memproses pembayaran QRIS.
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleUploadQris}
            className="hidden"
          />
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="h-9 px-3.5 rounded-xl bg-[#3A6B80] hover:bg-[#2F586B] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span>{qrisImageUrl ? 'Ganti PNG QRIS' : 'Unggah PNG QRIS'}</span>
          </button>
        </div>

        <div className="bg-[#F5F1EB] border border-[#EDE8DF] rounded-xl p-4 flex flex-col items-center justify-center">
          {qrisImageUrl ? (
            <img
              src={qrisImageUrl}
              alt="Preview QRIS Toko"
              className="w-48 h-48 object-contain rounded-xl bg-white p-2 border border-[#EDE8DF]"
            />
          ) : (
            <span className="text-xs text-[#6B7B8D] py-6">
              Belum ada gambar QRIS toko yang diunggah.
            </span>
          )}
        </div>
      </div>

      {/* 2. Rekening Transfer Manual */}
      <form
        onSubmit={handleSaveBankAccounts}
        className="bg-white border border-[#EDE8DF] rounded-2xl p-4 shadow-2xs space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F5F1EB] border border-[#EDE8DF] text-[#3A6B80] flex items-center justify-center shrink-0">
              <Building className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-[#2C3E50]">Rekening Transfer Bank</h3>
              <p className="text-[11px] text-[#6B7B8D]">
                Ditampilkan sebagai teks di halaman Kasir saat metode Transfer dipilih.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAddAccount}
            className="h-9 px-3 rounded-xl bg-[#F5F1EB] hover:bg-[#EDE8DF] border border-[#EDE8DF] text-[#2C3E50] text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Rekening</span>
          </button>
        </div>

        {bankAccounts.length === 0 ? (
          <div className="bg-[#F5F1EB] border border-dashed border-[#D6CEC2] rounded-xl p-4 text-center text-xs text-[#6B7B8D]">
            Belum ada rekening tersimpan.
          </div>
        ) : (
          <div className="space-y-2.5">
            {bankAccounts.map((acc, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-[#F5F1EB] border border-[#EDE8DF] rounded-xl p-2.5"
              >
                <input
                  type="text"
                  value={acc.bank_name}
                  onChange={(e) => handleChangeAccount(idx, 'bank_name', e.target.value)}
                  placeholder="Bank (misal BCA)"
                  className="sm:col-span-3 h-9 px-2.5 rounded-lg bg-white border border-[#EDE8DF] text-xs text-[#2C3E50] focus:outline-none focus:border-[#3A6B80]"
                />
                <input
                  type="text"
                  value={acc.account_number}
                  onChange={(e) => handleChangeAccount(idx, 'account_number', e.target.value)}
                  placeholder="Nomor Rekening"
                  className="sm:col-span-4 h-9 px-2.5 rounded-lg bg-white border border-[#EDE8DF] text-xs font-mono text-[#2C3E50] focus:outline-none focus:border-[#3A6B80]"
                />
                <input
                  type="text"
                  value={acc.account_name}
                  onChange={(e) => handleChangeAccount(idx, 'account_name', e.target.value)}
                  placeholder="Atas Nama"
                  className="sm:col-span-4 h-9 px-2.5 rounded-lg bg-white border border-[#EDE8DF] text-xs text-[#2C3E50] focus:outline-none focus:border-[#3A6B80]"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveAccount(idx)}
                  aria-label="Hapus rekening"
                  className="sm:col-span-1 h-9 rounded-lg bg-white border border-[#EDE8DF] hover:bg-[#FDECEC] hover:text-[#E8352D] text-[#6B7B8D] flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* 3. Alamat & No. Telp Struk */}
        <div className="pt-3 border-t border-[#EDE8DF] space-y-2.5">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#3A6B80] shrink-0" />
            <h4 className="text-xs font-bold text-[#2C3E50]">Alamat &amp; No. Telepon Struk</h4>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={storeAddress}
              onChange={(e) => setStoreAddress(e.target.value)}
              placeholder="Alamat toko / pabrik"
              aria-label="Alamat toko atau pabrik"
              className="sm:col-span-8 h-9 px-2.5 rounded-lg bg-[#F5F1EB] focus:bg-white border border-[#EDE8DF] text-xs text-[#2C3E50] focus:outline-none focus:border-[#3A6B80]"
            />
            <input
              type="text"
              value={storePhone}
              onChange={(e) => setStorePhone(e.target.value)}
              placeholder="No. Telepon"
              aria-label="Nomor telepon toko"
              className="sm:col-span-4 h-9 px-2.5 rounded-lg bg-[#F5F1EB] focus:bg-white border border-[#EDE8DF] text-xs font-mono text-[#2C3E50] focus:outline-none focus:border-[#3A6B80]"
            />
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={isSavingBanks}
            className="h-9 px-4 rounded-xl bg-[#2F7D5B] hover:bg-[#256348] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isSavingBanks ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            <span>Simpan Pengaturan</span>
          </button>
        </div>
      </form>
    </div>
  )
}
