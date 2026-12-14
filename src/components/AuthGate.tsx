import React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Loader2,
  ReceiptText,
  ShieldCheck,
  Wallet,
} from 'lucide-react';

interface AuthGateProps {
  authReady: boolean;
  isSigningIn: boolean;
  errorMessage: string;
  onSignIn: () => void;
}

export function AuthGate({
  authReady,
  isSigningIn,
  errorMessage,
  onSignIn,
}: AuthGateProps) {
  return (
    <div className="min-h-screen overflow-x-hidden bg-gradient-to-br from-[#7B4AE2] via-[#C86D8D] to-[#F38654] p-3 sm:p-6 flex items-center justify-center">
      <div className="max-w-[980px] w-full rounded-[24px] sm:rounded-[28px] bg-[#FFF6F3] shadow-2xl shadow-purple-950/20 overflow-hidden border border-white/40">
        {!authReady ? (
          <div className="p-12 sm:p-16 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-[#111216] text-white flex items-center justify-center">
              <ReceiptText className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <Loader2 className="w-4 h-4 animate-spin text-[#7C4DFF]" aria-hidden="true" />
              <span>Menyiapkan ruang keuangan pribadimu...</span>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-7 p-6 sm:p-10 space-y-6">
              <div className="inline-flex items-center gap-2.5">
                <span className="inline-flex w-9 h-9 rounded-xl bg-[#111216] text-white items-center justify-center">
                  <ReceiptText className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-xl font-bold tracking-tight text-[#111216]">
                  SnapKos
                </span>
              </div>

              <div className="space-y-3">
                <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-[1.1] text-[#111216] text-balance">
                  Dompet &amp; catatan kosmu,{' '}
                  <span className="bg-gradient-to-r from-[#7C4DFF] via-[#D96B84] to-[#F58549] bg-clip-text text-transparent">
                    aman terpisah per akun
                  </span>
                </h1>
                <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed max-w-lg">
                  Scan struk belanja, catat pemasukan dari Rp 0, pantau tagihan prioritas sebelum jatuh tempo, dan ngobrol bareng partner AI SnapKos tanpa data tercampur orang lain.
                </p>
              </div>

              <div className="space-y-3 pt-1">
                <div className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-xl bg-white border border-[#EFE2DD] text-[#7C4DFF] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#111216]">
                      Ruang Data Pribadi Terisolasi
                    </p>
                    <p className="text-xs text-slate-600">
                      Setiap pengguna punya database dan riwayat chat sendiri yang terkunci ke akun Google masing-masing.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-xl bg-white border border-[#EFE2DD] text-emerald-700 flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#111216]">
                      Saldo Mulai dari Rp 0 &amp; Bisa Diedit
                    </p>
                    <p className="text-xs text-slate-600">
                      Catat uang masuk sesuai nominal nyata dan revisi kapan saja kalau ada salah ketik.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-xl bg-white border border-[#EFE2DD] text-[#D96B84] flex items-center justify-center shrink-0">
                    <CalendarClock className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#111216]">
                      Tagihan Prioritas &amp; Google Calendar
                    </p>
                    <p className="text-xs text-slate-600">
                      Jadwalkan bayar kos, listrik, atau WiFi dengan pengingat otomatis ke Google Calendar dan notifikasi browser.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border-t lg:border-t-0 lg:border-l border-[#EFE2DD] p-6 sm:p-10 flex flex-col justify-center space-y-5">
              <div className="space-y-1.5">
                <h2 className="text-xl font-bold text-[#111216]">
                  Masuk ke SnapKos
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Gunakan akun Google untuk membuka ruang catatan pribadimu. Izin Google Calendar baru diminta saat kamu menyinkronkan pengingat tagihan.
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-900"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                data-testid="google-signin-button"
                className="w-full h-11 px-4 rounded-xl bg-white hover:bg-slate-50 active:bg-slate-100 border border-[#747775]/60 text-[#1F1F1F] font-medium text-sm flex items-center justify-center gap-3 shadow-xs transition-colors disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C4DFF]"
              >
                {isSigningIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#7C4DFF]" aria-hidden="true" />
                    <span>Menghubungkan ke Google...</span>
                  </>
                ) : (
                  <>
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      className="w-5 h-5 shrink-0"
                      aria-hidden="true"
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                    <span>Masuk dengan Google</span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                SnapKos hanya memakai izin Google Calendar untuk membuat, memperbarui, atau menghapus pengingat tagihan atas permintaanmu.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
