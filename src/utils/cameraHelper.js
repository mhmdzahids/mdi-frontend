import { Html5Qrcode } from 'html5-qrcode'

/**
 * Klasifikasikan error kamera dari string html5-qrcode maupun DOMException/Error browser
 * agar pesan ke operator akurat (mis. koneksi HTTP non-HTTPS vs izin diblokir vs kamera sibuk).
 */
export function classifyCameraError(err) {
  const rawName = (err && typeof err === 'object' && err.name) ? String(err.name) : ''
  const rawMessage =
    typeof err === 'string'
      ? err
      : (err && typeof err === 'object' && (err.message || err.toString))
      ? String(err.message || err)
      : ''
  const combined = `${rawName} ${rawMessage}`.trim()
  const lower = combined.toLowerCase()

  const hasMediaDevices =
    typeof window !== 'undefined' &&
    Boolean(navigator?.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')
  const isSecure = typeof window !== 'undefined' ? window.isSecureContext !== false : true

  if (!isSecure || !hasMediaDevices || lower.includes('camera streaming not supported') || lower.includes('mediadevices')) {
    return {
      code: 'INSECURE_CONTEXT',
      title: 'Kamera butuh koneksi HTTPS',
      message:
        'Browser menonaktifkan kamera pada alamat HTTP non-localhost sehingga izin tidak bisa diminta. Buka lewat link HTTPS (ngrok/domain) atau http://localhost.',
      canRetry: false
    }
  }

  if (
    lower.includes('notallowederror') ||
    lower.includes('permissiondeniederror') ||
    lower.includes('permission dismissed') ||
    lower.includes('permission denied') ||
    lower.includes('not allowed')
  ) {
    return {
      code: 'PERMISSION_DENIED',
      title: 'Izin kamera diblokir browser',
      message:
        'Aktifkan izin Kamera lewat ikon pengaturan/gembok di sebelah alamat URL browser, lalu tekan Coba Lagi.',
      canRetry: true
    }
  }

  if (
    lower.includes('notfounderror') ||
    lower.includes('devicesnotfounderror') ||
    lower.includes('requested device not found') ||
    lower.includes('no camera')
  ) {
    return {
      code: 'NOT_FOUND',
      title: 'Kamera tidak ditemukan',
      message: 'Perangkat ini tidak memiliki kamera aktif yang terdeteksi browser.',
      canRetry: true
    }
  }

  if (
    lower.includes('notreadableerror') ||
    lower.includes('trackstarterror') ||
    lower.includes('could not start video source') ||
    lower.includes('device in use')
  ) {
    return {
      code: 'BUSY',
      title: 'Kamera sedang digunakan',
      message:
        'Kamera sedang dipakai aplikasi atau tab lain. Tutup kamera di aplikasi lain lalu tekan Coba Lagi.',
      canRetry: true
    }
  }

  if (
    lower.includes('overconstrainederror') ||
    lower.includes('constraintnotsatisfiederror') ||
    lower.includes('overconstrained')
  ) {
    return {
      code: 'OVERCONSTRAINED',
      title: 'Mode kamera tidak didukung',
      message: 'Kamera perangkat tidak mendukung konfigurasi lensa yang dipilih.',
      canRetry: true
    }
  }

  return {
    code: 'UNKNOWN',
    title: 'Gagal menyalakan kamera',
    message: combined || 'Terjadi kendala saat membuka kamera.',
    canRetry: true
  }
}

/**
 * Hentikan dan bersihkan instance Html5Qrcode dengan aman pada semua state (idle/scanning/paused).
 */
export async function safeStopScanner(scanner) {
  if (!scanner) return
  try {
    const state = typeof scanner.getState === 'function' ? scanner.getState() : null
    // Html5QrcodeScannerState: 2 = SCANNING, 3 = PAUSED
    if (scanner.isScanning || state === 2 || state === 3) {
      await scanner.stop().catch(() => {})
    }
  } catch {
    // Abaikan error transisi state saat cleanup StrictMode
  }
  try {
    await scanner.clear()
  } catch {
    // clear() dapat melempar error jika container DOM sudah terlepas
  }
}

/**
 * Minta izin kamera langsung dalam konteks klik pengguna (user gesture),
 * lalu segera lepaskan track agar tidak mengunci perangkat sebelum Html5Qrcode berjalan.
 */
export async function requestCameraPermissionDirect(preferredFacingMode = 'environment') {
  const isSecure = typeof window !== 'undefined' ? window.isSecureContext !== false : true
  const hasMediaDevices =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')

  if (!isSecure || !hasMediaDevices) {
    return {
      ok: false,
      error: classifyCameraError('Camera streaming not supported by the browser.')
    }
  }

  let stream = null
  try {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: preferredFacingMode } },
        audio: false
      })
    } catch (firstErr) {
      const firstInfo = classifyCameraError(firstErr)
      if (firstInfo.code === 'PERMISSION_DENIED' || firstInfo.code === 'INSECURE_CONTEXT' || firstInfo.code === 'BUSY') {
        throw firstErr
      }
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
    }
    return { ok: true, error: null }
  } catch (err) {
    return { ok: false, error: classifyCameraError(err) }
  } finally {
    if (stream) {
      try {
        stream.getTracks().forEach((track) => track.stop())
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Jalankan Html5Qrcode dengan rantai fallback:
 * facingMode pilihan -> facingMode berlawanan -> deviceId kamera pertama yang tersedia.
 */
export async function startScannerWithFallback(
  scanner,
  {
    facingMode = 'environment',
    config,
    onSuccess,
    onFailure,
    isCancelled = () => false
  }
) {
  const isSecure = typeof window !== 'undefined' ? window.isSecureContext !== false : true
  const hasMediaDevices =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')

  if (!isSecure || !hasMediaDevices) {
    throw classifyCameraError('Camera streaming not supported by the browser.')
  }

  // Cek cepat status permission bila didukung browser agar error izin langsung jelas
  try {
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      const permStatus = await navigator.permissions.query({ name: 'camera' })
      if (permStatus && permStatus.state === 'denied') {
        throw classifyCameraError(new DOMException('Permission denied', 'NotAllowedError'))
      }
    }
  } catch (permErr) {
    if (permErr && permErr.code === 'PERMISSION_DENIED') {
      throw permErr
    }
    // Sebagian browser (Safari/Firefox versi tertentu) tidak mendukung query({ name: 'camera' })
  }

  const alternateFacingMode = facingMode === 'environment' ? 'user' : 'environment'
  const candidates = [{ facingMode }, { facingMode: alternateFacingMode }]

  let lastClassified = null

  for (const constraint of candidates) {
    if (isCancelled()) return
    try {
      await scanner.start(constraint, config, onSuccess, onFailure)
      return
    } catch (err) {
      const info = classifyCameraError(err)
      lastClassified = info
      if (info.code === 'PERMISSION_DENIED' || info.code === 'INSECURE_CONTEXT' || info.code === 'BUSY') {
        throw info
      }
    }
  }

  // Fallback terakhir: enumerasi deviceId kamera yang terpasang (laptop / USB webcam)
  if (isCancelled()) return
  try {
    const cameras = await Html5Qrcode.getCameras()
    if (Array.isArray(cameras) && cameras.length > 0) {
      await scanner.start(cameras[0].id, config, onSuccess, onFailure)
      return
    }
  } catch (camErr) {
    lastClassified = classifyCameraError(camErr)
  }

  throw lastClassified || classifyCameraError('Camera start failed')
}
