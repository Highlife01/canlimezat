const tryFormatter = new Intl.NumberFormat('tr-TR', {
  maximumFractionDigits: 0,
});

export function formatTRY(amount) {
  const safe = Number.isFinite(Number(amount)) ? Math.round(Number(amount)) : 0;
  return `${tryFormatter.format(safe)}\u00A0₺`;
}

export function formatRemaining(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatDateTime(ts) {
  if (!ts) return '';
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

export function formatTimeOnly(ts) {
  if (!ts) return '';
  return new Intl.DateTimeFormat('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(ts));
}

export function statusLabel(status) {
  switch (status) {
    case 'live':
      return 'Canlı';
    case 'sold':
      return 'Satıldı';
    case 'unsold':
      return 'Satılmadı';
    case 'completed':
      return 'Tamamlandı';
    case 'draft':
      return 'Taslak';
    case 'cancelled':
      return 'İptal edildi';
    default:
      return status || '';
  }
}

export function applicationStatusLabel(status) {
  switch (status) {
    case 'pending':
      return 'İncelemede';
    case 'approved':
      return 'Onaylandı';
    case 'rejected':
      return 'Reddedildi';
    default:
      return status || '';
  }
}

export function orderStatusLabel(status) {
  switch (status) {
    case 'awaiting_payment':
      return 'Ödeme bekleniyor';
    default:
      return status || 'İşlemde';
  }
}

/**
 * Compresses an uploaded image file to a crisp JPEG data URL under 140 KB
 * stored in dedicated lotImages/{id} and served via cached /api/lots/[id]/image.
 */
export function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Lütfen geçerli bir görsel dosyası seçin.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Görsel işlenemedi.'));
      img.onload = () => {
        const maxSide = 840;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Tarayıcı görsel dönüştürmeyi desteklemiyor.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let quality = 0.8;
        let result = canvas.toDataURL('image/jpeg', quality);
        while (result.length > 135_000 && quality > 0.32) {
          quality -= 0.08;
          result = canvas.toDataURL('image/jpeg', quality);
        }
        if (result.length > 145_000) {
          reject(new Error('Görsel sıkıştırılamadı. Daha düşük çözünürlüklü bir fotoğraf seçin.'));
          return;
        }
        resolve(result);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
