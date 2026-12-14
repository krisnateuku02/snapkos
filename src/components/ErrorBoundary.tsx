import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Terjadi kendala tak terduga saat memuat data.';
    if (error?.message) {
      try {
        const parsed = JSON.parse(error.message) as { error?: string };
        if (typeof parsed?.error === 'string' && parsed.error.includes('permission')) {
          friendly =
            'Akses data ditolak karena sesi atau izin akun berubah. Muat ulang halaman atau login ulang dengan Google.';
        }
      } catch {
        if (error.message.toLowerCase().includes('quota')) {
          friendly =
            'Batas kuota harian database tercapai sementara. Coba lagi nanti.';
        }
      }
    }
    return { hasError: true, message: friendly };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gradient-to-br from-[#7B4AE2] via-[#C86D8D] to-[#F38654] p-4 flex items-center justify-center">
          <div className="max-w-md w-full rounded-[24px] bg-[#FFF6F3] p-6 sm:p-8 shadow-2xl border border-[#EFE2DD] text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-bold text-[#111216]">
              Ups, Ada Gangguan Sesi
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#111216] hover:bg-slate-800 rounded-xl transition-colors"
            >
              <RotateCw className="w-4 h-4" aria-hidden="true" />
              <span>Muat Ulang Aplikasi</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
