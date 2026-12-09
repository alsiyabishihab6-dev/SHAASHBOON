import React, { useState } from 'react';
import {
  Calendar,
  Check,
  Coins,
  Copy,
  KeyRound,
  Link2,
  Share2,
  ShieldCheck,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { CHARACTERS, getCharacterById } from '../../game/characters/characterRegistry';
import {
  checkPlayerIdAvailability,
  signInWithGooglePopup,
} from '../../game/firebase/firebaseClient';
import {
  ShaashboonAccountState,
  shareShaashboonIdText,
} from '../../game/platform/accountService';
import { loadChainsSave, loadJafaritoSave } from '../../game/systems/saveSystem';
import { SaveData } from '../../game/types';
import { CharacterAvatar } from '../CharacterAvatar';

interface ProfileViewProps {
  save: SaveData;
  account: ShaashboonAccountState | null;
  friendsCount: number;
  onUpdateProfile: (displayName: string, playerId: string, avatarId: string) => Promise<void>;
  onCreateRecoveryVault: (pin: string) => Promise<{ recoveryKey: string }>;
  onRestoreRecoveryVault: (recoveryKey: string, pin: string) => Promise<void>;
  onGoogleLinked?: () => Promise<void>;
  onClose: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  save,
  account,
  friendsCount,
  onUpdateProfile,
  onCreateRecoveryVault,
  onRestoreRecoveryVault,
  onGoogleLinked,
  onClose,
}) => {
  const [displayName, setDisplayName] = useState(
    account?.displayName || save.shaashboonAccount?.displayName || 'بطل شعشبون'
  );
  const [playerId, setPlayerId] = useState(
    account?.playerId || save.shaashboonAccount?.playerId || 'SHA-NEW001'
  );
  const [avatarId, setAvatarId] = useState(
    account?.avatarId || save.accountAvatarId || save.selectedCharacterId || 'mc_flame_hood'
  );
  const [pidStatus, setPidStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pinForBackup, setPinForBackup] = useState('');
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [restoreKey, setRestoreKey] = useState('');
  const [restorePin, setRestorePin] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);

  const jafSave = loadJafaritoSave();
  const chainsSave = loadChainsSave();
  const completedStages = Object.values(save.completedLevels).filter((l) => l.completed).length;
  const activeChar = getCharacterById(avatarId);

  const createdDateStr = (() => {
    const iso = account?.createdAtIso || save.shaashboonAccount?.createdAtIso;
    if (!iso) return 'اليوم';
    try {
      return new Date(iso).toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return 'اليوم';
    }
  })();

  const handleCheckPid = async () => {
    setErrorMsg(null);
    const res = await checkPlayerIdAvailability(playerId, account?.uid);
    setPlayerId(res.normalized);
    setPidStatus({
      ok: res.valid && res.available,
      msg:
        res.valid && res.available
          ? `المعرّف ${res.normalized} متاح للتبديل الفوري بدون فقدان الأصدقاء أو التقدم.`
          : res.reasonAr || 'المعرّف غير متاح.',
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await onUpdateProfile(displayName.trim(), playerId.trim().toUpperCase(), avatarId);
      setFeedback('تم تحديث SHAASHBOON ID وملفك الشخصي وحفظ جميع إحصائياتك بنجاح.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث الملف الشخصي.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateVault = async () => {
    setRecoveryBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await onCreateRecoveryVault(pinForBackup);
      setGeneratedKey(res.recoveryKey);
      setPinForBackup('');
      setFeedback('تم إنشاء مفتاح الاسترداد المشفّر! احفظه مع رمز PIN في مكان آمن.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إنشاء نسخة الاسترداد.');
    } finally {
      setRecoveryBusy(false);
    }
  };

  const handleRestoreVault = async () => {
    setRecoveryBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onRestoreRecoveryVault(restoreKey, restorePin);
      setRestoreKey('');
      setRestorePin('');
      setFeedback('تم استرداد الحساب وجميع الإنجازات والأصدقاء بنجاح!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر استرداد الحساب.');
    } finally {
      setRecoveryBusy(false);
    }
  };

  const handleOptionalGoogleLink = async () => {
    setRecoveryBusy(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await signInWithGooglePopup('profile');
      if (onGoogleLinked) await onGoogleLinked();
      setFeedback('تم ربط حساب Google الاختياري كنسخة أمان إضافية لحسابك.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر ربط Google الاختياري.');
    } finally {
      setRecoveryBusy(false);
    }
  };

  const copyText = async (txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard issue
    }
  };

  return (
    <div className="absolute inset-0 bg-slate-950/92 z-40 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-slate-900 border-2 border-amber-400/60 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <CharacterAvatar character={activeChar} size={46} className="rounded-2xl border-2 border-amber-400" />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-amber-300">الملف الشخصي — SHAASHBOON ID</h2>
              <div className="text-xs text-slate-400 flex items-center gap-3 flex-wrap">
                <span className="font-mono text-amber-200 font-black">{account?.playerId || playerId}</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-sky-400" />
                  انضم: {createdDateStr}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-emerald-400" />
                  الأصدقاء: {friendsCount}
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 game-scroll">
          {/* Unified 4-Game Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-slate-950/85 border border-slate-800 rounded-2xl p-3">
              <div className="text-[11px] text-slate-400 font-bold flex items-center gap-1">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                العملات الموحّدة
              </div>
              <div className="text-lg font-black text-amber-300 tabular-nums mt-0.5">{save.coins}</div>
            </div>
            <div className="bg-slate-950/85 border border-slate-800 rounded-2xl p-3">
              <div className="text-[11px] text-slate-400 font-bold flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5 text-lime-400" />
                SHAASHBOON
              </div>
              <div className="text-lg font-black text-lime-300 tabular-nums mt-0.5">
                {completedStages}/100 مرحلة
              </div>
            </div>
            <div className="bg-slate-950/85 border border-slate-800 rounded-2xl p-3">
              <div className="text-[11px] text-slate-400 font-bold">HARB & CHAINS</div>
              <div className="text-sm font-black text-sky-300 tabular-nums mt-1">
                انتصارات {save.fpsProfile?.wins ?? 0} · سلاسل {chainsSave.completions}
              </div>
            </div>
            <div className="bg-slate-950/85 border border-slate-800 rounded-2xl p-3">
              <div className="text-[11px] text-slate-400 font-bold">JAAFARITO</div>
              <div className="text-sm font-black text-rose-300 tabular-nums mt-1">
                نجاة: {jafSave.totalEscapes} · مطاردات: {jafSave.totalCaptures}
              </div>
            </div>
          </div>

          {feedback && (
            <div className="bg-emerald-950/75 border border-emerald-500/60 text-emerald-200 rounded-2xl p-3 text-xs font-bold">
              {feedback}
            </div>
          )}
          {errorMsg && (
            <div className="bg-rose-950/75 border border-rose-500/60 text-rose-200 rounded-2xl p-3 text-xs font-bold">
              {errorMsg}
            </div>
          )}

          {/* Edit Display Name, Avatar & Changeable Public Player ID */}
          <form onSubmit={handleSaveProfile} className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-black text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-amber-400" />
                <span>تعديل الهوية والاسم ومعرّف اللاعب العام</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(account?.playerId || playerId)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'تم النسخ' : 'نسخ ID'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void shareShaashboonIdText(displayName, account?.playerId || playerId)
                  }
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>مشاركة ID</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">الاسم الظاهر</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  minLength={2}
                  maxLength={24}
                  required
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold text-sm focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  معرّف اللاعب العام (قابل للتغيير بأمان)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={playerId}
                    onChange={(e) => {
                      setPlayerId(e.target.value.toUpperCase());
                      setPidStatus(null);
                    }}
                    maxLength={10}
                    className="flex-1 bg-slate-900 border border-amber-400/50 rounded-xl px-3 py-2 text-amber-300 font-mono font-black text-sm focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCheckPid()}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-black text-white cursor-pointer"
                  >
                    تحقق
                  </button>
                </div>
                {pidStatus && (
                  <p className={`mt-1 text-[11px] font-bold ${pidStatus.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {pidStatus.msg}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-2">الصورة الشخصية (Avatar)</label>
              <div className="grid grid-cols-6 sm:grid-cols-10 gap-2">
                {CHARACTERS.slice(0, 10).map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setAvatarId(ch.id)}
                    className={`p-1 rounded-xl border-2 flex items-center justify-center cursor-pointer ${
                      avatarId === ch.id
                        ? 'border-amber-400 bg-amber-400/20'
                        : 'border-slate-800 bg-slate-900'
                    }`}
                  >
                    <CharacterAvatar character={ch} size={36} className="rounded-lg" />
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm cursor-pointer disabled:opacity-60"
            >
              {saving ? 'جاري التحديث...' : 'حفظ التغييرات على SHAASHBOON ID'}
            </button>
          </form>

          {/* Optional Account Recovery Section (Recovery Key + PIN + Optional Google Backup) */}
          <div className="bg-slate-950/80 border border-sky-500/35 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-sm font-black text-sky-300 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                <span>استرداد الحساب وحماية التقدم (اختياري)</span>
              </div>
              {account?.recoveryLinked && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[11px] font-black border border-emerald-500/40">
                  مفعّل ومؤمّن
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  إنشاء مفتاح استرداد مشفّر + PIN
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  احمِ معرّفك {account?.playerId || playerId} وجميع ألعابك بمفتاح سري لاسترجاع الحساب عند حذف التطبيق أو تبديل الهاتف.
                </p>
                <div className="flex gap-2">
                  <input
                    type="password"
                    dir="ltr"
                    value={pinForBackup}
                    onChange={(e) => setPinForBackup(e.target.value)}
                    placeholder="أدخل رمز PIN (4-24 خانة)"
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={recoveryBusy || pinForBackup.trim().length < 4}
                    onClick={() => void handleCreateVault()}
                    className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs cursor-pointer disabled:opacity-50"
                  >
                    توليد وحفظ
                  </button>
                </div>
                {generatedKey && (
                  <div className="bg-amber-950/60 border border-amber-400/60 rounded-xl p-2.5 space-y-1.5">
                    <div className="text-[11px] font-bold text-amber-200">مفتاح الاسترداد الخاص بك (احتفظ به الآن):</div>
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono text-xs text-amber-300 font-black select-all">{generatedKey}</code>
                      <button
                        type="button"
                        onClick={() => void copyText(generatedKey)}
                        className="px-2 py-1 rounded-lg bg-slate-900 text-amber-300 text-[11px] font-bold cursor-pointer"
                      >
                        نسخ
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                <div className="text-xs font-black text-emerald-300">استعادة حساب بمفتاح الاسترداد</div>
                <input
                  type="text"
                  dir="ltr"
                  value={restoreKey}
                  onChange={(e) => setRestoreKey(e.target.value.toUpperCase())}
                  placeholder="REC-XXXX-XXXX-XXXX-XXXX"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-amber-300 focus:outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="password"
                    dir="ltr"
                    value={restorePin}
                    onChange={(e) => setRestorePin(e.target.value)}
                    placeholder="PIN"
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={recoveryBusy || restoreKey.length < 10 || restorePin.length < 4}
                    onClick={() => void handleRestoreVault()}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer disabled:opacity-50"
                  >
                    استعادة
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <div className="text-xs text-slate-400">
                {account?.googleLinked
                  ? 'الحساب مرتبط اختيارياً بـ Google للنسخ الاحتياطي الإضافي.'
                  : 'اختياري تماماً: يمكنك ربط حساب Google لحفظ نسخة سحابية إضافية دون التأثير على لعبك الحالي.'}
              </div>
              {!account?.googleLinked && (
                <button
                  type="button"
                  disabled={recoveryBusy}
                  onClick={() => void handleOptionalGoogleLink()}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>ربط Google (اختياري)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
