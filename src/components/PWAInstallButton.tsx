import React, { useState } from 'react';
import { Download, FileArchive, Loader2, Smartphone, X } from 'lucide-react';
import { getApiUrl } from '../game/network/serverUrl';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isNativeApp, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (isInstalled || isNativeApp) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleDownloadProjectZip = async () => {
    if (downloadingZip) return;
    setDownloadingZip(true);
    setDownloadProgress(0);
    setDownloadError(null);
    try {
      const res = await fetch(getApiUrl('/api/download/project.zip'), {
        credentials: 'include',
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const total = Number(res.headers.get('content-length') || 0);
      let blob: Blob;
      if (res.body && total > 0) {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            setDownloadProgress(Math.min(100, Math.round((received / total) * 100)));
          }
        }
        blob = new Blob(chunks as BlobPart[], { type: 'application/zip' });
      } else {
        blob = await res.blob();
        setDownloadProgress(100);
      }

      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = 'shaashboon-android-project.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
    } catch {
      setDownloadError(
        'تعذر تنزيل الملف من المتصفح، استخدم زر التنزيل المدمج في شريط AI Studio العلوي أو انشر التطبيق أولاً.'
      );
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <>
      <button
        onClick={handleClick}
        className="h-10 px-3.5 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:brightness-110 border-2 border-emerald-200/80 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-lg transition-transform active:scale-95 cursor-pointer"
        title="ثبّت اللعبة كتطبيق أندرويد"
      >
        <Download className="w-4 h-4" />
        <span>ثبّت</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-slate-900 border-2 border-emerald-400/70 p-5 text-right shadow-2xl text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2 text-emerald-300 font-black text-base">
                <Smartphone className="w-5 h-5" />
                <span>تثبيت شعشبون كتطبيق أندرويد</span>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-3 space-y-2 text-sm text-slate-200 leading-relaxed">
                <p className="font-bold text-amber-300">لتثبيت التطبيق على iPhone / iPad:</p>
                <p>1. افتح اللعبة في متصفح Safari مباشرة (خارج نافذة المعاينة).</p>
                <p>2. اضغط على زر <strong>المشاركة (Share)</strong> في شريط Safari.</p>
                <p>3. اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong> ثم <strong>إضافة</strong>.</p>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5 text-sm text-slate-200 leading-relaxed">
                <p className="font-bold text-emerald-300">لتثبيت اللعبة كتطبيق على Android:</p>
                <p>1. افتح رابط التطبيق المنشور في متصفح Chrome على هاتفك.</p>
                <p>2. اضغط زر <strong>ثبّت</strong> هنا أو افتح قائمة المتصفح (<strong>⋮</strong>) واختر <strong>تثبيت التطبيق</strong>.</p>
                <p className="text-xs text-slate-400 pt-1 border-t border-slate-800">
                  لتصدير ملف <strong>APK</strong> جاهز للتوزيع، نزّل ملف المشروع أدناه وافتح مجلد <strong>android/</strong> في Android Studio أو ارفعه إلى GitHub لتشغيل <strong>Build Android APK</strong>.
                </p>
              </div>
            )}

            {downloadError && (
              <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs font-bold text-rose-200">
                {downloadError}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                disabled={downloadingZip}
                onClick={() => void handleDownloadProjectZip()}
                className="w-full py-2.5 rounded-2xl bg-sky-600 hover:bg-sky-500 disabled:opacity-70 text-white font-black text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {downloadingZip ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileArchive className="w-4 h-4" />
                )}
                <span>
                  {downloadingZip
                    ? `جاري تنزيل ملف المشروع... ${downloadProgress ?? 0}%`
                    : 'تحميل ملف المشروع + الأندرويد (ZIP)'}
                </span>
              </button>
              <button
                onClick={() => setShowGuide(false)}
                className="w-full py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer transition-colors"
              >
                حسناً
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-black text-slate-950 shadow-lg pointer-events-none">
      <span className="h-2 w-2 rounded-full bg-slate-950 animate-pulse" />
      <span>وضع أوفلاين — يتم استخدام البيانات المحفوظة</span>
    </div>
  );
};
