import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  FileText,
  Loader2,
  Receipt,
  Trash2,
  Upload,
} from 'lucide-react';
import { SAMPLE_NOTE_TEXT, SAMPLE_RECEIPT_IMAGE_PATH } from '../data/demoData';
import { compressReceiptImage } from '../utils/imageCompress';

interface AnalyzerInputPanelProps {
  noteText: string;
  imagePreviewUrl: string;
  isAnalyzing: boolean;
  validationError: string;
  onChangeNoteText: (value: string) => void;
  onChangeImage: (dataUrl: string) => void;
  onSetValidationError: (msg: string) => void;
  onSubmitAnalyze: () => void;
  onClearValidation: () => void;
}

export function AnalyzerInputPanel({
  noteText,
  imagePreviewUrl,
  isAnalyzing,
  validationError,
  onChangeNoteText,
  onChangeImage,
  onSetValidationError,
  onSubmitAnalyze,
  onClearValidation,
}: AnalyzerInputPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);

  const readImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      onSetValidationError('Format file harus berupa gambar (JPG, PNG, atau WebP).');
      return;
    }
    try {
      const compressed = await compressReceiptImage(file);
      setImageLoadFailed(false);
      onChangeImage(compressed);
      onClearValidation();
    } catch {
      onSetValidationError('Gagal memproses foto struk. Coba pilih gambar lain.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void readImageFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void readImageFile(file);
    }
  };

  const handleLoadSampleReceipt = async () => {
    try {
      setLoadingSample(true);
      onClearValidation();
      const response = await fetch(SAMPLE_RECEIPT_IMAGE_PATH);
      const blob = await response.blob();
      const file = new File([blob], 'sample_receipt.jpg', { type: blob.type || 'image/jpeg' });
      const compressed = await compressReceiptImage(file);
      setImageLoadFailed(false);
      onChangeImage(compressed);
      setLoadingSample(false);
    } catch {
      setLoadingSample(false);
      onSetValidationError('Gagal memuat contoh gambar struk.');
    }
  };

  const handleLoadSampleNote = () => {
    onClearValidation();
    onChangeNoteText(SAMPLE_NOTE_TEXT);
  };

  const handleRemoveImage = () => {
    onChangeImage('');
    setImageLoadFailed(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h1 className="text-3xl sm:text-[42px] font-bold tracking-tight leading-[1.08] text-[#111216] text-balance">
          <span className="bg-gradient-to-r from-[#7C4DFF] via-[#D96B84] to-[#F58549] bg-clip-text text-transparent">
            Analisis cerdas
          </span>{' '}
          untuk keuangan kos harianmu
        </h1>
        <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed max-w-md">
          SnapKos membaca foto struk belanja maupun catatan harianmu, mengelompokkan item otomatis, dan memberi saran hemat konkret.
        </p>
      </div>

      <section
        aria-label="Form input struk dan catatan pengeluaran"
        className="bg-white border border-[#EFE2DD] rounded-2xl p-5 shadow-xs space-y-4"
      >
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-700">
              Foto Struk Belanja
            </span>
            <button
              type="button"
              onClick={handleLoadSampleReceipt}
              disabled={isAnalyzing || loadingSample}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C4DFF] hover:text-[#6636E8] disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF] rounded"
            >
              <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{loadingSample ? 'Memuat...' : 'Coba Contoh Struk'}</span>
            </button>
          </div>

          {imagePreviewUrl ? (
            <div className="relative rounded-xl border border-[#EFE2DD] bg-[#FFF9F7] overflow-hidden">
              {!imageLoadFailed ? (
                <img
                  src={imagePreviewUrl}
                  alt="Pratinjau foto struk belanja yang akan dianalisis"
                  referrerPolicy="no-referrer"
                  onError={() => setImageLoadFailed(true)}
                  className="w-full max-h-56 object-contain bg-slate-100"
                />
              ) : (
                <div className="h-40 flex flex-col items-center justify-center gap-2 text-slate-500 p-4">
                  <Camera className="w-6 h-6" aria-hidden="true" />
                  <span className="text-xs">Pratinjau gambar tidak dapat dimuat</span>
                </div>
              )}
              <div className="flex items-center justify-between px-3 py-2 bg-white border-t border-[#EFE2DD]">
                <span className="text-xs text-slate-600">Foto struk siap dianalisis</span>
                <button
                  type="button"
                  onClick={handleRemoveImage}
                  disabled={isAnalyzing}
                  aria-label="Hapus foto struk"
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Hapus Foto</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-xl border border-dashed p-4 text-center transition-colors ${
                isDragging
                  ? 'border-[#7C4DFF] bg-[#F5F0FF]'
                  : 'border-[#E5D7D2] bg-[#FFF9F7] hover:border-[#D5C3BC]'
              }`}
            >
              <input
                ref={fileInputRef}
                id="receipt-upload-input"
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                disabled={isAnalyzing}
                className="sr-only"
              />
              <Upload
                className="w-5 h-5 text-slate-400 mx-auto mb-1.5"
                aria-hidden="true"
              />
              <p className="text-xs sm:text-sm text-slate-700 font-medium">
                Tarik foto struk ke sini atau{' '}
                <label
                  htmlFor="receipt-upload-input"
                  className="text-[#7C4DFF] hover:text-[#6636E8] underline cursor-pointer font-semibold"
                >
                  pilih file
                </label>
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                JPG, PNG, atau WebP · Otomatis dikompresi agar cepat
              </p>
            </div>
          )}
        </div>

        <div className="border-t border-slate-100 pt-3.5">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="expense-note-input"
              className="text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              Catatan Harian
            </label>
            <button
              type="button"
              onClick={handleLoadSampleNote}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C4DFF] hover:text-[#6636E8] disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF] rounded"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Coba Contoh Catatan</span>
            </button>
          </div>

          <textarea
            id="expense-note-input"
            rows={3}
            value={noteText}
            disabled={isAnalyzing}
            onChange={(e) => {
              onChangeNoteText(e.target.value);
              if (validationError) onClearValidation();
            }}
            placeholder="Contoh: Kopi susu 22rb, nasi padang 24rb, galon aqua 21rb, ojek online 18rb..."
            className="w-full rounded-xl border border-[#E5D7D2] bg-white px-3.5 py-2.5 text-sm text-[#111216] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#7C4DFF]/20 focus:border-[#7C4DFF] disabled:bg-slate-50"
          />
        </div>

        {validationError && (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs sm:text-sm text-amber-900"
          >
            {validationError}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onSubmitAnalyze}
            disabled={isAnalyzing}
            className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#7C4DFF] via-[#D66B85] to-[#F58549] hover:opacity-95 disabled:opacity-60 rounded-xl shadow-md shadow-orange-500/15 transition-opacity whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF]"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Menganalisis...</span>
              </>
            ) : (
              <>
                <span className="w-5 h-5 rounded-full border border-white/50 inline-flex items-center justify-center shrink-0">
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </span>
                <span>Analisis Sekarang</span>
              </>
            )}
          </button>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
        <span>Data terisolasi per akun</span>
        <span aria-hidden="true">·</span>
        <span>5 kategori otomatis</span>
        <span aria-hidden="true">·</span>
        <span>Tersimpan aman di akunmu</span>
      </div>
    </div>
  );
}
