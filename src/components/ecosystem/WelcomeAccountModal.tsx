import React, { useState } from 'react';
import { Check, Copy, KeyRound, Share2, ShieldCheck, Sparkles, X } from 'lucide-react';
import { CHARACTERS } from '../../game/characters/characterRegistry';
import { checkPlayerIdAvailability } from '../../game/firebase/firebaseClient';
import { ShaashboonAccountState, shareShaashboonIdText } from '../../game/platform/accountService';
import { CharacterAvatar } from '../CharacterAvatar';

interface WelcomeAccountModalProps {
  account: ShaashboonAccountState | null;
  onCompleteSetup: (displayName: string, playerId: string, avatarId: string) => Promise<void>;
  onRestoreVault: (recoveryKey: string, pin: string) => Promise<void>;
  onDismiss: () => void;
}

export const WelcomeAccountModal: React.FC<WelcomeAccountModalProps> = ({
  account,
  onCompleteSetup,
  onRestoreVault,
  onDismiss,
}) => {
  const [tab, setTab] = useState<'new' | 'restore'>('new');
  const [displayName, setDisplayName] = useState(account?.displayName || 'بطل شعشبون');
  const [customPid, setCustomPid] = useState(account?.playerId || '');
  const [avatarId, setAvatarId] = useState(account?.avatarId || 'mc_flame_hood');
  const [pidCheckMsg, setPidCheckMsg] = useState<string | null>(null);
  const [pidAvailable, setPidAvailable] = useState<boolean | null>(null);
  const [checkingPid, setCheckingPid] = useState(false);

  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [pinInput, setPinInput] = useState('');

  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const activePid = customPid.trim().toUpperCase() || account?.playerId || 'SHA-XXXXXX';
  const featuredAvatars = CHARACTERS.slice(0, 8);

  const handleCheckPid = async () => {
    setCheckingPid(true);
    setErrMsg(null);
    const res = await checkPlayerIdAvailability(activePid, account?.uid);
    setCustomPid(res.normalized);
    setPidAvailable(res.available && res.valid);
    setPidCheckMsg(
      res.valid && res.available ? `المعرّف ${res.normalized} متاح ويمكن اعتماده!` : res.reasonAr || 'غير متاح.'
    );
    setCheckingPid(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    try {
      await onCompleteSetup(displayName.trim() || 'بطل شعشبون', activePid, avatarId);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'تعذر حفظ الحساب.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrMsg(null);
    try {
      await onRestoreVault(recoveryKeyInput, pinInput);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'تعذر استرداد الحساب.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!account?.playerId && !customPid) return;
    try {
      await navigator.clipboard.writeText(activePid);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="absolute inset-0 bg-slate-950/92 z-50 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-slate-900 border-2 border-amber-400/70 rounded-3xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-2xl p-5 sm:p-6 game-scroll">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-amber-300">مرحباً بك في SHAASHBOON ID</h2>
              <p className="text-xs text-slate-400">
                حساب موحّد تلقائي لجميع الألعاب — بدون إجبار على Google أو بريد إلكتروني
              </p>
            </div>
          </div>
          <button
            onClick={onDismiss}
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
            title="متابعة الآن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 mb-4 bg-slate-950 p-1 rounded-2xl border border-slate-800">
          <button
            onClick={() => {
              setTab('new');
              setErrMsg(null);
            }}
            className={`py-2 rounded-xl text-xs font-black cursor-pointer ${
              tab === 'new' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
            }`}
          >
            تخصيص حسابي الجديد
          </button>
          <button
            onClick={() => {
              setTab('restore');
              setErrMsg(null);
            }}
            className={`py-2 rounded-xl text-xs font-black cursor-pointer flex items-center justify-center gap-1.5 ${
              tab === 'restore' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>استرداد حساب سابق</span>
          </button>
        </div>

        {tab === 'new' ? (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-3.5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold text-slate-400">معرّف اللاعب العام (قابل للتعديل)</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void shareShaashboonIdText(displayName, activePid)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>مشاركة</span>
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={customPid}
                  onChange={(e) => {
                    setCustomPid(e.target.value.toUpperCase());
                    setPidCheckMsg(null);
                    setPidAvailable(null);
                  }}
                  placeholder="SHA-XXXXXX"
                  maxLength={10}
                  className="flex-1 bg-slate-900 border border-amber-400/50 rounded-xl px-3 py-2 text-amber-300 font-mono font-black text-base tracking-wider focus:outline-none"
                />
                <button
                  type="button"
                  disabled={checkingPid}
                  onClick={() => void handleCheckPid()}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-black cursor-pointer shrink-0"
                >
                  {checkingPid ? 'فحص...' : 'فحص التوفر'}
                </button>
              </div>
              {pidCheckMsg && (
                <div
                  className={`mt-1.5 text-xs font-bold ${
                    pidAvailable ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {pidCheckMsg}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">الاسم الظاهر للاعبين</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                minLength={2}
                maxLength={24}
                required
                className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-white font-bold text-sm focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">اختر صورتك الشخصية (Avatar)</label>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {featuredAvatars.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setAvatarId(ch.id)}
                    className={`p-1 rounded-2xl border-2 flex items-center justify-center cursor-pointer transition-transform active:scale-95 ${
                      avatarId === ch.id
                        ? 'border-amber-400 bg-amber-400/20'
                        : 'border-slate-800 bg-slate-950'
                    }`}
                  >
                    <CharacterAvatar character={ch} size={42} className="rounded-xl" />
                  </button>
                ))}
              </div>
            </div>

            {errMsg && (
              <div className="bg-rose-950/70 border border-rose-500/60 text-rose-200 text-xs font-bold rounded-xl p-3">
                {errMsg}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 py-3 rounded-2xl bg-gradient-to-l from-lime-400 to-amber-400 hover:brightness-110 text-slate-950 font-black text-sm cursor-pointer disabled:opacity-60"
              >
                {busy ? 'جاري الحفظ والتوثيق...' : 'اعتماد SHAASHBOON ID وابدأ اللعب'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRestore} className="space-y-4">
            <div className="bg-sky-950/40 border border-sky-500/40 rounded-2xl p-3.5 text-xs text-sky-200 leading-relaxed flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <span>
                إذا قمت بإنشاء مفتاح استرداد (Recovery Key + PIN) في جهازك السابق، أدخله هنا لاستعادة معرّفك SHA-XXXXXX وجميع أرصدة وتقدم الألعاب الأربع فوراً.
              </span>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">مفتاح الاسترداد (Recovery Key)</label>
              <input
                type="text"
                dir="ltr"
                value={recoveryKeyInput}
                onChange={(e) => setRecoveryKeyInput(e.target.value.toUpperCase())}
                placeholder="REC-XXXX-XXXX-XXXX-XXXX"
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-amber-300 font-mono text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">الرمز السري (PIN)</label>
              <input
                type="password"
                dir="ltr"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="****"
                required
                minLength={4}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white font-mono text-sm focus:outline-none"
              />
            </div>
            {errMsg && (
              <div className="bg-rose-950/70 border border-rose-500/60 text-rose-200 text-xs font-bold rounded-xl p-3">
                {errMsg}
              </div>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-sm cursor-pointer disabled:opacity-60"
            >
              {busy ? 'جاري فك التشفير والاستعادة...' : 'استعادة الحساب والتقدم'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
