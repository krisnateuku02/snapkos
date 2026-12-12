import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { formatRupiah, sanitizeAiAnalysisResponse } from './src/utils/expenseMath.ts';
import type { FinancialChatContext } from './src/types/expense.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl.trim());
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.post('/api/analyze', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error:
            'Kunci API Gemini belum dikonfigurasi di server. Silakan cek pengaturan Secrets.',
        });
      }

      const { noteText, imageDataUrl } = req.body as {
        noteText?: string;
        imageDataUrl?: string;
      };

      const trimmedNote = typeof noteText === 'string' ? noteText.trim() : '';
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
      const friendlyMessage = isBusy
        ? 'Server AI sedang padat sementara. Tunggu beberapa detik lalu tekan Analisis Sekarang lagi.'
        : `Gagal menganalisis pengeluaran: ${rawMsg}`;
      return res.status(isBusy ? 503 : 500).json({
        error: friendlyMessage,
      });
    }
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error:
            'Kunci API Gemini belum dikonfigurasi di server. Silakan cek pengaturan Secrets.',
        });
      }

      const { message, history, financialContext } = req.body as {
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

      const ctx = financialContext;
      const categorySummaryText =
        ctx && Array.isArray(ctx.categoryTotals) && ctx.categoryTotals.length > 0
          ? ctx.categoryTotals
              .map((c) => `- ${c.category}: ${formatRupiah(c.amount)} (${c.percentage}%)`)
              .join('\n')
          : '- Belum ada pengeluaran per kategori.';

      const impulsiveSummaryText =
        ctx && Array.isArray(ctx.recentImpulsiveItems) && ctx.recentImpulsiveItems.length > 0
          ? ctx.recentImpulsiveItems
              .map((i) => `- ${i.name} (${i.category}): ${formatRupiah(i.totalPrice)}`)
              .join('\n')
          : '- Tidak ada item impulsif tercatat saat ini.';

      const nowDateId = new Date().toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });

      const chatSystemInstruction = `Kamu adalah SnapKos ("Tanya SnapKos"), penasihat keuangan harian anak kos yang ramah, solutif, jujur, dan praktis.
Tanggal hari ini: ${nowDateId}.

Berikut adalah DATA KEUANGAN NYATA PENGGUNA SAAT INI yang wajib kamu jadikan acuan dalam setiap jawaban:
- Saldo Dompet Saat Ini: ${formatRupiah(ctx?.currentBalance ?? 0)}
- Total Uang Masuk: ${formatRupiah(ctx?.totalIncome ?? 0)}
- Total Pengeluaran Tercatat: ${formatRupiah(ctx?.totalExpense ?? 0)} (${ctx?.recordCount ?? 0} catatan/struk)
- Sisa Persentase Saldo vs Pemasukan: ${ctx?.balancePercentOfIncome ?? 0}%
- Status Peringatan Saldo: ${ctx?.isLowBalance ? 'MENIPIS (< 20% dari pemasukan — perlu penghematan ketat!)' : 'Masih aman (>= 20% dari pemasukan)'}

Rincian Pengeluaran per Kategori:
${categorySummaryText}

Item Boros / Impulsif Terakhir:
${impulsiveSummaryText}

Aturan Menjawab:
1. Selalu rujuk angka nyata milik pengguna di atas (misal sisa saldo, nominal harian, item boros spesifik). Jangan mengarang data yang tidak ada.
2. Jika ditanya apakah uangnya cukup sampai akhir bulan, hitung estimasi bujet harian yang aman berdasarkan sisa saldo dibagi perkiraan sisa hari di bulan ini, lalu berikan saran konkret menu/kebiasaan anak kos (misal masak nasi sendiri + lauk warteg, stop kopi kafe, bawa air minum).
3. Gunakan bahasa Indonesia yang santai, suportif, ringkas, dan langsung ke inti solusi (maksimal 3-4 paragraf pendek atau poin rapi dengan simbol •, tanpa format markdown seperti ** atau #).`;

      const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
      if (Array.isArray(history)) {
        for (const turn of history.slice(-8)) {
          if (
            turn &&
            (turn.role === 'user' || turn.role === 'model') &&
            typeof turn.text === 'string' &&
            turn.text.trim().length > 0
          ) {
            contents.push({
              role: turn.role,
              parts: [{ text: turn.text.trim() }],
            });
          }
        }
      }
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
      const friendlyMessage = isBusy
        ? 'Server AI sedang padat sementara. Tunggu beberapa detik lalu kirim pertanyaanmu lagi.'
        : `Gagal menghubungi Konsultasi AI: ${rawMsg}`;
      return res.status(isBusy ? 503 : 500).json({
        error: friendlyMessage,
      });
    }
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
