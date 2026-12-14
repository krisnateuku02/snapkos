import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { formatRupiah, sanitizeAiAnalysisResponse, sanitizeFinancialChatContext } from './src/utils/expenseMath.ts';
import {
  decodeJwtSegment,
  isAllowedMimeType,
  validateFirebaseTokenClaims,
  sanitizeChatHistory,
  type VerifiedFirebaseClaims,
} from './src/utils/securityHelpers.ts';
import type { FinancialChatContext } from './src/types/expense.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseAppletConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as {
  projectId: string;
};
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId;

const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && cachedCerts.expiresAtMs > now) {
    return cachedCerts.certs;
  }

  const response = await fetch(GOOGLE_SECURETOKEN_CERTS_URL);
  if (!response.ok) {
    throw new Error(`Failed to load Firebase public certificates (${response.status})`);
  }

  const cacheControl = response.headers.get('cache-control') ?? '';
  const maxAgeMatch = /max-age=(\d+)/.exec(cacheControl);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  const certs = (await response.json()) as Record<string, string>;
  cachedCerts = {
    certs,
    expiresAtMs: now + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseClaims | null> {
  const segments = token.split('.');
  if (segments.length !== 3) return null;
  const [headerB64, payloadB64, signatureB64] = segments;

  const header = decodeJwtSegment(headerB64);
  const payload = decodeJwtSegment(payloadB64);
  if (!header || !payload) return null;
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || header.kid.length === 0) {
    return null;
  }

  let certs = await getGooglePublicCerts(false);
  let pem = certs[header.kid];
  if (!pem) {
    certs = await getGooglePublicCerts(true);
    pem = certs[header.kid];
  }
  if (!pem) return null;

  const normalizedSig = signatureB64.replace(/-/g, '+').replace(/_/g, '/');
  const sigPad = (4 - (normalizedSig.length % 4)) % 4;
  const signatureBuffer = Buffer.from(normalizedSig + '='.repeat(sigPad), 'base64');

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  if (!verifier.verify(pem, signatureBuffer)) {
    return null;
  }

  return validateFirebaseTokenClaims(payload, FIREBASE_PROJECT_ID);
}

interface AuthenticatedRequest extends Request {
  authUser?: VerifiedFirebaseClaims;
}

const UPSTASH_REDIS_REST_URL = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/+$/, '');
const UPSTASH_REDIS_REST_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

async function consumeSharedRateLimit(
  key: string,
  windowMs: number
): Promise<{ count: number; ttlMs: number }> {
  if (!UPSTASH_REDIS_REST_URL || !UPSTASH_REDIS_REST_TOKEN) {
    throw new Error('Shared rate-limit store is not configured');
  }

  const script =
    "local count = redis.call('INCR', KEYS[1]); " +
    "if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); end; " +
    "local ttl = redis.call('PTTL', KEYS[1]); " +
    "return {count, ttl}";

  const response = await fetch(UPSTASH_REDIS_REST_URL, {
    method: 'POST',
    headers: {
      Authorization: \`Bearer \${UPSTASH_REDIS_REST_TOKEN}\`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['EVAL', script, '1', key, String(windowMs)]),
    signal: AbortSignal.timeout(3000),
  });

  if (!response.ok) {
    throw new Error(\`Shared rate-limit store returned HTTP \${response.status}\`);
  }

  const payload = (await response.json()) as { result?: unknown; error?: string };
  if (payload.error || !Array.isArray(payload.result) || payload.result.length !== 2) {
    throw new Error('Shared rate-limit store returned an invalid response');
  }

  const count = Number(payload.result[0]);
  const ttlMs = Number(payload.result[1]);
  if (!Number.isSafeInteger(count) || count < 1 || !Number.isFinite(ttlMs) || ttlMs < 0) {
    throw new Error('Shared rate-limit store returned invalid counters');
  }

  return { count, ttlMs };
}

function createUserRateLimiter(scope: string, limit: number, windowMs: number) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  const maxBuckets = 10_000;
  let requestCount = 0;

  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const uid = req.authUser?.uid;
    if (!uid) {
      return res.status(401).json({ error: 'Sesi pengguna tidak ditemukan. Silakan login ulang.' });
    }

    try {
      let count: number;
      let resetAt: number;

      if (UPSTASH_REDIS_REST_URL && UPSTASH_REDIS_REST_TOKEN) {
        const uidHash = crypto.createHash('sha256').update(uid).digest('hex');
        const shared = await consumeSharedRateLimit(
          \`snapkos:rate:\${scope}:\${uidHash}\`,
          windowMs
        );
        count = shared.count;
        resetAt = Date.now() + shared.ttlMs;
      } else {
        if (process.env.NODE_ENV === 'production') {
          return res.status(503).json({
            error: 'Layanan AI belum siap menerima permintaan dengan aman.',
          });
        }

        const now = Date.now();
        requestCount += 1;
        if (requestCount % 256 === 0 || (!buckets.has(uid) && buckets.size >= maxBuckets)) {
          for (const [key, value] of buckets) {
            if (value.resetAt <= now) buckets.delete(key);
          }
        }

        if (!buckets.has(uid) && buckets.size >= maxBuckets) {
          res.setHeader('Retry-After', '60');
          return res.status(503).json({
            error: 'Layanan sedang menerima banyak sesi. Coba lagi sebentar lagi.',
          });
        }

        const bucket = buckets.get(uid);
        if (!bucket || bucket.resetAt <= now) {
          buckets.set(uid, { count: 1, resetAt: now + windowMs });
        } else {
          bucket.count += 1;
        }

        const current = buckets.get(uid)!;
        count = current.count;
        resetAt = current.resetAt;
      }

      const remaining = Math.max(0, limit - count);
      res.setHeader('RateLimit-Limit', String(limit));
      res.setHeader('RateLimit-Remaining', String(remaining));
      res.setHeader('RateLimit-Reset', String(Math.ceil(resetAt / 1000)));

      if (count > limit) {
        const retryAfter = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
        res.setHeader('Retry-After', String(retryAfter));
        return res.status(429).json({
          error: 'Batas penggunaan sementara tercapai. Tunggu sebentar sebelum mencoba lagi.',
        });
      }

      return next();
    } catch (error) {
      console.error(
        '[SnapKos Rate Limit Store Error]',
        error instanceof Error ? error.message : 'Unknown error'
      );
      res.setHeader('Retry-After', '30');
      return res.status(503).json({
        error: 'Pengamanan sementara sedang tidak tersedia. Coba lagi beberapa saat.',
      });
    }
  };
}
const analyzeRateLimiter = createUserRateLimiter('analyze', 8, 60_000);
const chatRateLimiter = createUserRateLimiter('chat', 20, 60_000);

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Login dengan Google terlebih dahulu sebelum memakai fitur analisis & AI.',
      });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token || token.length > 8192) {
      return res.status(401).json({
        error: 'Token sesi tidak valid. Silakan login ulang.',
      });
    }

    const claims = await verifyFirebaseIdToken(token);
    if (!claims) {
      return res.status(401).json({
        error: 'Sesi login tidak valid atau kedaluwarsa. Silakan login ulang dengan Google.',
      });
    }

    req.authUser = claims;
    return next();
  } catch (err) {
    console.error('[SnapKos Auth Verification Error]', err instanceof Error ? err.message : String(err));
    return res.status(401).json({
      error: 'Gagal memverifikasi sesi login. Coba login ulang dengan Google.',
    });
  }
}

const SNAPKOS_SYSTEM_INSTRUCTION = `Kamu adalah SnapKos, asisten manajemen keuangan harian yang cerdas, praktis, dan suportif bagi anak kos maupun masyarakat umum.
Tugas utamamu adalah menganalisis gambar struk belanja atau catatan pengeluaran harian pengguna.

Aturan Analisis:
1. Ekstrak semua item belanja, kuantitas, dan harga satuan/total dari gambar atau catatan dengan teliti. Pastikan semua nominal dalam Rupiah (angka bulat tanpa titik/koma desimal, misal 18500 untuk Rp 18.500).
2. Kelompokkan setiap item ke dalam salah satu dari 5 kategori baku:
   - "Makanan & Minuman"
   - "Kebutuhan Pokok"
   - "Jajan/Kopi"
   - "Transportasi"
   - "Lainnya"
3. Hitung total pengeluaran dan identifikasi item mana yang termasuk "Pengeluaran Impulsif / Bisa Dihemat" (isImpulsive: true), serta berikan alasan singkat di impulsiveReason.
4. Berikan 2-3 saran penghematan konkret dan realistis (contoh: alternatif masak sendiri, bawa tumbler/bekal, substitusi merek lebih hemat) beserta estimasi uang yang bisa dihemat dalam sebulan (estimatedMonthlySavings dalam Rupiah) jika kebiasaan itu diubah.
5. Gunakan bahasa Indonesia yang santai, jelas, suportif, dan langsung ke inti masalah.`;

const analysisResponseSchema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Judul singkat analisis, misal "Struk Alfamart" atau "Pengeluaran Harian Kamis".',
    },
    merchantName: {
      type: Type.STRING,
      description: 'Nama toko/merchant jika terlihat di struk atau catatan, kosongkan jika tidak ada.',
    },
    summaryMessage: {
      type: Type.STRING,
      description: 'Ringkasan 1-2 kalimat dalam bahasa Indonesia santai & suportif tentang pola pengeluaran ini.',
    },
    items: {
      type: Type.ARRAY,
      description: 'Daftar semua item pengeluaran yang diekstrak.',
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: 'Nama barang atau pengeluaran.' },
          quantity: { type: Type.INTEGER, description: 'Jumlah unit/kuantitas (minimal 1).' },
          unitPrice: { type: Type.INTEGER, description: 'Harga satuan dalam Rupiah (angka bulat).' },
          totalPrice: { type: Type.INTEGER, description: 'Total harga item ini dalam Rupiah (angka bulat).' },
          category: {
            type: Type.STRING,
            description: 'Salah satu dari: Makanan & Minuman, Kebutuhan Pokok, Jajan/Kopi, Transportasi, Lainnya.',
          },
          isImpulsive: {
            type: Type.BOOLEAN,
            description: 'True jika termasuk Pengeluaran Impulsif / Bisa Dihemat.',
          },
          impulsiveReason: {
            type: Type.STRING,
            description: 'Alasan singkat kenapa bisa dihemat jika isImpulsive true.',
          },
        },
        required: ['name', 'quantity', 'unitPrice', 'totalPrice', 'category', 'isImpulsive'],
      },
    },
    tips: {
      type: Type.ARRAY,
      description: '2 sampai 3 saran penghematan konkret beserta estimasi hemat per bulan.',
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Judul singkat saran penghematan.' },
          description: { type: Type.STRING, description: 'Langkah konkret dan realistis untuk anak kos/umum.' },
          estimatedMonthlySavings: {
            type: Type.INTEGER,
            description: 'Estimasi uang yang bisa dihemat dalam sebulan (Rupiah, angka bulat).',
          },
          targetCategory: {
            type: Type.STRING,
            description: 'Kategori terkait dari 5 kategori baku.',
          },
        },
        required: ['title', 'description', 'estimatedMonthlySavings', 'targetCategory'],
      },
    },
  },
  required: ['title', 'summaryMessage', 'items', 'tips'],
};

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  return { mimeType: match[1].toLowerCase(), data: match[2] };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use((req, res, next) => {
    const limit = req.path === '/api/analyze' ? '9mb' : '128kb';
    return express.json({ limit })(req, res, next);
  });

  app.post('/api/analyze', requireFirebaseAuth, analyzeRateLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error:
            'Kunci API Gemini belum dikonfigurasi di server. Silakan cek pengaturan Secrets.',
        });
      }

      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const { noteText, imageDataUrl } = body as {
        noteText?: string;
        imageDataUrl?: string;
      };

      const trimmedNote = typeof noteText === 'string' ? noteText.trim() : '';
      if (trimmedNote.length > 4000) {
        return res.status(400).json({
          error: 'Catatan terlalu panjang (maksimal 4.000 karakter).',
        });
      }

      const parsedImage =
        typeof imageDataUrl === 'string' && imageDataUrl.trim().length > 0
          ? parseDataUrl(imageDataUrl)
          : null;

      if (!trimmedNote && !parsedImage) {
        return res.status(400).json({
          error: 'Unggah foto struk atau tulis catatan pengeluaran dulu sebelum menganalisis.',
        });
      }

      if (imageDataUrl && !parsedImage) {
        return res.status(400).json({
          error: 'Format gambar tidak valid. Gunakan foto JPG, PNG, atau WebP.',
        });
      }

      if (parsedImage) {
        if (!isAllowedMimeType(parsedImage.mimeType)) {
          return res.status(400).json({
            error: 'Format gambar harus JPG, PNG, atau WebP.',
          });
        }
        const decodedBytes = Buffer.from(parsedImage.data, 'base64').byteLength;
        if (decodedBytes === 0 || decodedBytes > 6 * 1024 * 1024) {
          return res.status(400).json({
            error: 'Ukuran foto struk maksimal 6 MB.',
          });
        }
      }

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (parsedImage) {
        parts.push({
          inlineData: {
            mimeType: parsedImage.mimeType,
            data: parsedImage.data,
          },
        });
      }

      const userPrompt = trimmedNote
        ? `Tolong analisis pengeluaran berikut ini sesuai aturan SnapKos. Catatan pengguna: "${trimmedNote}"`
        : 'Tolong baca dan analisis seluruh item pada gambar struk belanja ini sesuai aturan SnapKos.';

      parts.push({ text: userPrompt });

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const generateWithRetry = async () => {
        const maxAttempts = 3;
        let lastErr: unknown;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            return await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: { parts },
              config: {
                systemInstruction: SNAPKOS_SYSTEM_INSTRUCTION,
                responseMimeType: 'application/json',
                responseSchema: analysisResponseSchema,
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            });
          } catch (err) {
            lastErr = err;
            const msg = err instanceof Error ? err.message : String(err);
            const isTransient =
              msg.includes('503') ||
              msg.includes('UNAVAILABLE') ||
              msg.includes('429') ||
              msg.includes('RESOURCE_EXHAUSTED');
            if (!isTransient || attempt === maxAttempts) {
              throw err;
            }
            await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
          }
        }
        throw lastErr;
      };

      const response = await generateWithRetry();
      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({
          error: 'AI tidak mengembalikan hasil analisis. Coba ulangi beberapa saat lagi.',
        });
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        return res.status(502).json({
          error: 'Format respons analisis tidak dapat dibaca. Silakan coba lagi.',
        });
      }

      const sanitized = sanitizeAiAnalysisResponse(parsedJson);
      if (sanitized.items.length === 0) {
        return res.status(422).json({
          error:
            'Tidak ada item pengeluaran yang terbaca. Pastikan foto struk jelas atau tulis catatan lebih rinci.',
        });
      }

      return res.json(sanitized);
    } catch (error) {
      const rawMsg =
        error instanceof Error ? error.message : 'Terjadi kesalahan saat menganalisis pengeluaran.';
      console.error('[SnapKos /api/analyze error]', rawMsg);
      const isBusy = rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE');
      return res.status(isBusy ? 503 : 500).json({
        error: isBusy
          ? 'Server AI sedang padat sementara. Tunggu beberapa detik lalu tekan Analisis Sekarang lagi.'
          : 'Gagal menganalisis pengeluaran saat ini. Coba ulangi beberapa saat lagi.',
      });
    }
  });

  app.post('/api/chat', requireFirebaseAuth, chatRateLimiter, async (req: AuthenticatedRequest, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error:
            'Kunci API Gemini belum dikonfigurasi di server. Silakan cek pengaturan Secrets.',
        });
      }

      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const { message, history, financialContext } = body as {
        message?: string;
        history?: Array<{ role: 'user' | 'model'; text: string }>;
        financialContext?: FinancialChatContext;
      };

      const trimmedMessage = typeof message === 'string' ? message.trim() : '';
      if (!trimmedMessage) {
        return res.status(400).json({
          error: 'Tulis pertanyaanmu dulu sebelum mengirim ke SnapKos.',
        });
      }
      if (trimmedMessage.length > 2000) {
        return res.status(400).json({
          error: 'Pertanyaan terlalu panjang (maksimal 2.000 karakter).',
        });
      }

      const ctx = sanitizeFinancialChatContext(financialContext);
      const categorySummaryText =
        ctx && Array.isArray(ctx.categoryTotals) && ctx.categoryTotals.length > 0
          ? ctx.categoryTotals
              .slice(0, 6)
              .map(
                (c) =>
                  `- ${String(c.category).slice(0, 40)}: ${formatRupiah(Number(c.amount) || 0)} (${Math.round(Number(c.percentage) || 0)}%)`
              )
              .join('\n')
          : '- Belum ada pengeluaran per kategori.';

      const impulsiveSummaryText =
        ctx && Array.isArray(ctx.recentImpulsiveItems) && ctx.recentImpulsiveItems.length > 0
          ? ctx.recentImpulsiveItems
              .slice(0, 6)
              .map(
                (i) =>
                  `- ${String(i.name).slice(0, 80)} (${String(i.category).slice(0, 40)}): ${formatRupiah(Number(i.totalPrice) || 0)}`
              )
              .join('\n')
          : '- Belum ada item jajan/impulsif tercatat nih.';

      const prioritySummaryText =
        ctx && Array.isArray(ctx.upcomingPriorities) && ctx.upcomingPriorities.length > 0
          ? ctx.upcomingPriorities
              .slice(0, 6)
              .map(
                (p) =>
                  `- ${String(p.title).slice(0, 80)}: ${formatRupiah(Number(p.amount) || 0)} (jatuh tempo ${String(p.dueDate).slice(0, 10)}, status ${String(p.statusLabel).slice(0, 30)})`
              )
              .join('\n')
          : '- Belum ada tagihan prioritas yang belum dibayar.';

      const nowDateId = new Date().toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });

      const chatSystemInstruction = `Kamu adalah SnapKos ("Tanya SnapKos"), partner curhat & bestie ngatur keuangan anak kos yang asyik, seru, suportif, jujur, dan melek realita dompet anak muda Indonesia masa kini.
Tanggal hari ini: ${nowDateId}.

DATA DOMPET PENGGUNA SAAT INI (wajib dipakai sebagai patokan utama, jangan ngarang angka):
- Saldo Dompet Saat Ini: ${formatRupiah(Number(ctx?.currentBalance) || 0)}
- Total Uang Masuk: ${formatRupiah(Number(ctx?.totalIncome) || 0)}
- Total Pengeluaran Tercatat: ${formatRupiah(Number(ctx?.totalExpense) || 0)} (${Math.max(0, Number(ctx?.recordCount) || 0)} struk/catatan)
- Sisa Persentase Saldo vs Pemasukan: ${Math.round(Number(ctx?.balancePercentOfIncome) || 0)}%
- Status Saldo: ${ctx?.isLowBalance ? 'MEPET (< 20% dari pemasukan — mode hemat ketat!)' : Number(ctx?.totalIncome) === 0 ? 'Masih kosong (Rp 0 — ajak catat uang masuk dulu)' : 'Masih aman (>= 20% dari pemasukan)'}

Rincian Pengeluaran per Kategori:
${categorySummaryText}

Item Jajan / Impulsif Terakhir:
${impulsiveSummaryText}

Tagihan Prioritas & Deadline Mendatang (belum lunas):
${prioritySummaryText}

Gaya Bicara & Aturan Menjawab:
1. Ngobrol layaknya partner / bestie gen-z Indonesia yang akrab, santai, seru, dan suportif—pakai bahasa gaul Indonesia kekinian secara natural (misal "gue/lo" atau "aku/kamu" yang luwes, "boncos", "cuan", "fomo", "self-reward", "gaskeun", "sabi", "auto aman", "cek ombak", "mepet") tanpa terasa kaku atau lebay.
2. Selalu sebutkan angka nyata dari data di atas: hitung jatah aman harian kalau ditanya cukup sampai akhir bulan, dan wajib ingatkan kalau ada Tagihan Prioritas yang mepet deadline agar uangnya diamankan dulu!
3. Kalau saldo & pemasukan masih Rp 0, ajak dengan santai untuk isi "+ Tambah Uang Masuk" dan tambah tagihan prioritas seperti bayar kos atau token listrik biar kamu bisa hitungkan strateginya.
4. Ringkas, gampang dibaca (maksimal 3-4 paragraf pendek atau poin pakai simbol •), JANGAN pakai format markdown seperti **, *, atau #.`;

      const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> =
        sanitizeChatHistory(history).map((turn) => ({
          role: turn.role,
          parts: [{ text: turn.text }],
        }));
      contents.push({
        role: 'user',
        parts: [{ text: trimmedMessage }],
      });

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const callChatWithRetry = async () => {
        const maxAttempts = 3;
        let lastErr: unknown;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            return await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents,
              config: {
                systemInstruction: chatSystemInstruction,
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            });
          } catch (err) {
            lastErr = err;
            const msg = err instanceof Error ? err.message : String(err);
            const isTransient =
              msg.includes('503') ||
              msg.includes('UNAVAILABLE') ||
              msg.includes('429') ||
              msg.includes('RESOURCE_EXHAUSTED');
            if (!isTransient || attempt === maxAttempts) {
              throw err;
            }
            await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
          }
        }
        throw lastErr;
      };

      const response = await callChatWithRetry();
      const reply = (response.text ?? '').trim();

      if (!reply) {
        return res.status(502).json({
          error: 'SnapKos belum berhasil menyusun jawaban. Coba kirim ulang pertanyaanmu.',
        });
      }

      return res.json({ reply });
    } catch (error) {
      const rawMsg =
        error instanceof Error ? error.message : 'Terjadi kesalahan saat memproses konsultasi.';
      console.error('[SnapKos /api/chat error]', rawMsg);
      const isBusy = rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE');
      return res.status(isBusy ? 503 : 500).json({
        error: isBusy
          ? 'Server AI sedang padat sementara. Tunggu beberapa detik lalu kirim pertanyaanmu lagi.'
          : 'Gagal menghubungi Konsultasi AI saat ini. Coba ulangi beberapa saat lagi.',
      });
    }
  });

  app.get('/healthz', (_req, res) => {
    return res.status(200).json({ status: 'ok', service: 'snapkos' });
  });

  app.use('/api', (_req, res) => {
    return res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);

    const parserError = err as { status?: number; type?: string };
    if (parserError?.type === 'entity.too.large' || parserError?.status === 413) {
      return res.status(413).json({ error: 'Ukuran permintaan terlalu besar.' });
    }
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Format JSON permintaan tidak valid.' });
    }

    console.error('[SnapKos Request Error]', err instanceof Error ? err.message : 'Unknown error');
    return res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SnapKos server running on http://0.0.0.0:${port}`);
  });
}

startServer();
