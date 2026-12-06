import { z } from 'zod';
import { CATEGORIES } from './domain.mjs';

const docIdPattern = /^[a-zA-Z0-9_-]{1,128}$/;

export const signupSchema = z.object({
  name: z
    .string({ required_error: 'Ad soyad gerekli.' })
    .trim()
    .min(2, 'Ad soyad en az 2 karakter olmalıdır.')
    .max(60, 'Ad soyad en fazla 60 karakter olabilir.'),
  email: z
    .string({ required_error: 'E-posta adresi gerekli.' })
    .trim()
    .email('Geçerli bir e-posta adresi girin.')
    .max(120, 'E-posta adresi çok uzun.'),
  password: z
    .string({ required_error: 'Şifre gerekli.' })
    .min(6, 'Şifre en az 6 karakter olmalıdır.')
    .max(128, 'Şifre en fazla 128 karakter olabilir.'),
});

export const loginSchema = z.object({
  email: z
    .string({ required_error: 'E-posta adresi gerekli.' })
    .trim()
    .email('Geçerli bir e-posta adresi girin.')
    .max(120),
  password: z.string({ required_error: 'Şifre gerekli.' }).min(1, 'Şifre gerekli.').max(128),
});

export const sellerApplySchema = z.object({
  storeName: z
    .string({ required_error: 'Mağaza veya koleksiyon adı gerekli.' })
    .trim()
    .min(2, 'Mağaza veya koleksiyon adı en az 2 karakter olmalıdır.')
    .max(80, 'Mağaza adı en fazla 80 karakter olabilir.'),
  city: z
    .string({ required_error: 'Şehir adı gerekli.' })
    .trim()
    .min(2, 'Şehir adı en az 2 karakter olmalıdır.')
    .max(40, 'Şehir adı en fazla 40 karakter olabilir.'),
  categoryFocus: z.enum(CATEGORIES, { errorMap: () => ({ message: 'Geçerli bir kategori seçin.' }) }),
  bio: z
    .string({ required_error: 'Kısa tanıtım gerekli.' })
    .trim()
    .min(12, 'Lütfen satacağınız ürünler hakkında en az 12 karakter bilgi verin.')
    .max(600, 'Tanıtım en fazla 600 karakter olabilir.'),
});

export const createLotSchema = z.object({
  title: z
    .string({ required_error: 'Ürün başlığı gerekli.' })
    .trim()
    .min(3, 'Ürün başlığı en az 3 karakter olmalıdır.')
    .max(110, 'Ürün başlığı en fazla 110 karakter olabilir.'),
  description: z
    .string({ required_error: 'Açıklama gerekli.' })
    .trim()
    .min(10, 'Açıklama en az 10 karakter olmalıdır.')
    .max(1200, 'Açıklama en fazla 1200 karakter olabilir.'),
  category: z.enum(CATEGORIES, { errorMap: () => ({ message: 'Geçerli bir kategori seçin.' }) }),
  mode: z.enum(['auction', 'fixed'], { errorMap: () => ({ message: 'Geçersiz satış tipi.' }) }),
  startPrice: z
    .number({ invalid_type_error: 'Başlangıç tutarı sayı olmalıdır.' })
    .int('Başlangıç tutarı tam sayı olmalıdır.')
    .min(10, 'Başlangıç tutarı en az 10 ₺ olmalıdır.')
    .max(100_000_000, 'Başlangıç tutarı üst sınırı aşıyor.'),
  increment: z
    .number({ invalid_type_error: 'Artış adımı sayı olmalıdır.' })
    .int('Artış adımı tam sayı olmalıdır.')
    .min(10, 'Artış adımı en az 10 ₺ olmalıdır.')
    .max(10_000_000, 'Artış adımı üst sınırı aşıyor.')
    .default(100),
  duration: z
    .number({ invalid_type_error: 'Süre sayı olmalıdır.' })
    .int('Süre tam sayı olmalıdır.')
    .min(60, 'Süre en az 60 saniye olmalıdır.')
    .max(86_400 * 7, 'Süre en fazla 7 gün olabilir.'),
  stock: z
    .number({ invalid_type_error: 'Stok sayı olmalıdır.' })
    .int('Stok tam sayı olmalıdır.')
    .min(1, 'Stok en az 1 olmalıdır.')
    .max(500, 'Stok en fazla 500 olabilir.')
    .default(1),
  antiSnipeSeconds: z
    .number({ invalid_type_error: 'Son saniye süresi sayı olmalıdır.' })
    .int('Son saniye süresi tam sayı olmalıdır.')
    .min(0, 'Son saniye süresi negatif olamaz.')
    .max(120, 'Son saniye süresi en fazla 120 saniye olabilir.')
    .default(20),
  conditionGrade: z.string().trim().max(80, 'Kondisyon alanı en fazla 80 karakter olabilir.').default(''),
  period: z.string().trim().max(60, 'Dönem alanı en fazla 60 karakter olabilir.').default(''),
  origin: z.string().trim().max(60, 'Menşei alanı en fazla 60 karakter olabilir.').default(''),
  image: z.string().max(150_000, 'Görsel verisi çok büyük.').default(''),
  publishNow: z.boolean().default(false),
});

export const bidSchema = z.object({
  amount: z
    .number({ invalid_type_error: 'Teklif tutarı sayı olmalıdır.' })
    .int('Teklif tutarı tam sayı olmalıdır.')
    .min(10, 'Teklif tutarı en az 10 ₺ olmalıdır.')
    .max(1_000_000_000_000, 'Teklif tutarı üst sınırı aşıyor.'),
  idempotencyKey: z.string().trim().regex(/^[a-zA-Z0-9_-]{6,64}$/, 'Geçersiz işlem anahtarı.'),
});

export const buySchema = z.object({
  idempotencyKey: z.string().trim().regex(/^[a-zA-Z0-9_-]{6,64}$/, 'Geçersiz işlem anahtarı.'),
});

export const commentSchema = z.object({
  text: z
    .string({ required_error: 'Yorum metni gerekli.' })
    .trim()
    .min(1, 'Yorum boş olamaz.')
    .max(400, 'Yorum en fazla 400 karakter olabilir.'),
});

export const noteSchema = z.object({
  text: z.string().trim().max(1000, 'Not en fazla 1000 karakter olabilir.'),
});

export const orderNoteSchema = z.object({
  note: z.string().trim().max(600, 'Sipariş notu en fazla 600 karakter olabilir.'),
});

export const adminSellerReviewSchema = z.object({
  uid: z.string().trim().regex(docIdPattern, 'Geçersiz kullanıcı kimliği.'),
  decision: z.enum(['approve', 'reject'], { errorMap: () => ({ message: 'Geçersiz karar.' }) }),
});

export const livekitTokenSchema = z.object({
  lotId: z.string().trim().regex(docIdPattern, 'Geçersiz lot kimliği.'),
  role: z.enum(['viewer', 'publisher']).default('viewer'),
});
