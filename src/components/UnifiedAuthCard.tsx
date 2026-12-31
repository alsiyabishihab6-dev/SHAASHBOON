import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, Lock, LogIn, User, UserCheck, UserPlus } from 'lucide-react';

export type UnifiedAuthAccent = 'sky' | 'amber' | 'red' | 'emerald';

interface UnifiedAuthCardProps {
  authBusy: boolean;
  authError?: string | null;
  onGoogleLogin?: () => Promise<void> | void;
  onGuestLogin?: (username: string) => Promise<void> | void;
  onLogin: (username: string, password: string) => Promise<void> | void;
  onRegister: (username: string, password: string) => Promise<void> | void;
  accentColor?: UnifiedAuthAccent;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

const ACCENT_CLASSES: Record<
  UnifiedAuthAccent,
  {
    wrapper: string;
    badge: string;
    primaryBtn: string;
    secondaryBtn: string;
    focusRing: string;
  }
> = {
  sky: {
    wrapper: 'border-sky-500/30 bg-sky-950/20',
    badge: 'text-sky-300',
    primaryBtn:
      'bg-gradient-to-l from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white shadow-lg shadow-sky-900/30',
    secondaryBtn:
      'border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-100',
    focusRing: 'focus:border-sky-400',
  },
  amber: {
    wrapper: 'border-amber-500/30 bg-amber-950/20',
    badge: 'text-amber-300',
    primaryBtn:
      'bg-gradient-to-l from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 shadow-lg shadow-amber-900/30',
    secondaryBtn:
      'border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100',
    focusRing: 'focus:border-amber-400',
  },
  red: {
    wrapper: 'border-red-500/30 bg-red-950/20',
    badge: 'text-red-300',
    primaryBtn:
      'bg-gradient-to-l from-red-600 to-rose-700 hover:from-red-500 hover:to-rose-600 text-white shadow-lg shadow-red-900/30',
    secondaryBtn:
      'border-red-400/40 bg-red-500/15 hover:bg-red-500/25 text-red-100',
    focusRing: 'focus:border-red-400',
  },
  emerald: {
    wrapper: 'border-emerald-500/30 bg-emerald-950/20',
    badge: 'text-emerald-300',
    primaryBtn:
      'bg-gradient-to-l from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 shadow-lg shadow-emerald-900/30',
    secondaryBtn:
      'border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100',
    focusRing: 'focus:border-emerald-400',
  },
};

export const UnifiedAuthCard: React.FC<UnifiedAuthCardProps> = ({
  authBusy,
  authError,
  onGoogleLogin,
  onGuestLogin,
  onLogin,
  onRegister,
  accentColor = 'sky',
  title = 'تسجيل الدخول للّعب أونلاين',
  subtitle = 'سجّل دخولك مرة واحدة بحساب جوجل أو ادخل كضيف باسم مستخدم للّعب فوراً.',
  compact = false,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [guestName, setGuestName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showUsernameForm, setShowUsernameForm] = useState(!onGoogleLogin);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<'google' | 'guest' | 'login' | 'register' | null>(null);

  const theme = ACCENT_CLASSES[accentColor];

  const validateInputs = (): { cleanUsername: string; validPassword: string } | null => {
    const cleanUsername = username.replace(/\s+/g, ' ').trim();
    if (cleanUsername.length < 2) {
      setLocalError('اسم المستخدم يجب أن يكون حرفين على الأقل.');
      return null;
    }
    if (cleanUsername.length > 24) {
      setLocalError('اسم المستخدم يجب ألا يتجاوز 24 حرفاً.');
      return null;
    }
    if (password.length < 6) {
      setLocalError('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
      return null;
    }
    setLocalError(null);
    return { cleanUsername, validPassword: password };
  };

  const handleGoogle = async () => {
    if (!onGoogleLogin || authBusy) return;
    setLocalError(null);
    setPendingAction('google');
    try {
      await onGoogleLogin();
    } finally {
      setPendingAction(null);
    }
  };

  const handleGuest = async () => {
    if (!onGuestLogin || authBusy) return;
    const cleanGuest = guestName.replace(/\s+/g, ' ').trim();
    if (cleanGuest.length < 2) {
      setLocalError('اكتب اسم مستخدم للضيف (حرفان على الأقل).');
      return;
    }
    if (cleanGuest.length > 24) {
      setLocalError('اسم الضيف يجب ألا يتجاوز 24 حرفاً.');
      return;
    }
    setLocalError(null);
    setPendingAction('guest');
    try {
      await onGuestLogin(cleanGuest);
    } finally {
      setPendingAction(null);
    }
  };

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (authBusy) return;
    const validated = validateInputs();
    if (!validated) return;
    setPendingAction('login');
    try {
      await onLogin(validated.cleanUsername, validated.validPassword);
    } finally {
      setPendingAction(null);
    }
  };

  const handleRegister = async () => {
    if (authBusy) return;
    const validated = validateInputs();
    if (!validated) return;
    setPendingAction('register');
    try {
      await onRegister(validated.cleanUsername, validated.validPassword);
    } finally {
      setPendingAction(null);
    }
  };

  const displayedError = localError || authError || null;

  return (
    <div
      dir="rtl"
      className={`rounded-2xl border ${theme.wrapper} ${
        compact ? 'p-3.5' : 'p-4 sm:p-5'
      } space-y-3 text-right`}
    >
      <div className="space-y-1">
        <div className={`text-sm font-black ${theme.badge}`}>{title}</div>
        {subtitle && (
          <p className="text-xs leading-relaxed text-slate-300">{subtitle}</p>
        )}
      </div>

      {onGuestLogin && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/35 p-3 space-y-2">
          <div className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
            <UserCheck className="w-4 h-4" />
            <span>دخول كضيف باسم مستخدم (سريع — مناسب للـ APK والبلوتوث)</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              dir="auto"
              maxLength={24}
              value={guestName}
              disabled={authBusy}
              onChange={(e) => {
                setGuestName(e.target.value);
                if (localError) setLocalError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleGuest();
                }
              }}
              placeholder="اكتب اسمك للعب كضيف..."
              className="flex-1 rounded-xl border border-emerald-500/40 bg-slate-950/90 px-3 py-2 text-sm font-bold text-white placeholder-slate-500 outline-none focus:border-emerald-400"
            />
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleGuest()}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm cursor-pointer disabled:opacity-60 shrink-0"
            >
              {authBusy && pendingAction === 'guest' ? 'جاري الدخول...' : 'دخول كضيف'}
            </button>
          </div>
        </div>
      )}

      {onGoogleLogin && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => void handleGoogle()}
            disabled={authBusy}
            className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-black text-sm px-4 py-3 shadow-lg transition active:scale-[0.98] disabled:opacity-60 cursor-pointer"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>
              {authBusy && pendingAction === 'google'
                ? 'جاري تسجيل الدخول بجوجل...'
                : 'تسجيل الدخول بحساب جوجل'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowUsernameForm((prev) => !prev)}
            className="w-full flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-400 hover:text-slate-200 py-1 cursor-pointer"
          >
            <span>أو الدخول باسم المستخدم وكلمة المرور</span>
            {showUsernameForm ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      )}

      {displayedError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs font-bold text-rose-200">
          {displayedError}
        </div>
      )}

      {showUsernameForm && (
        <form onSubmit={handleLogin} className="space-y-2.5 pt-1 border-t border-slate-800/80">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-300">
              اسم المستخدم
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                dir="auto"
                value={username}
                maxLength={24}
                autoComplete="username"
                disabled={authBusy}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="مثال: بطل_شعشابون"
                className={`w-full rounded-xl border border-slate-700 bg-slate-950/90 py-2.5 pr-9 pl-3 text-sm font-bold text-white placeholder-slate-500 outline-none transition ${theme.focusRing} disabled:opacity-60`}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-300">
              كلمة المرور (6 أحرف على الأقل)
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                minLength={6}
                autoComplete="current-password"
                disabled={authBusy}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="••••••"
                className={`w-full rounded-xl border border-slate-700 bg-slate-950/90 py-2.5 pr-9 pl-10 text-sm font-bold text-white placeholder-slate-500 outline-none transition ${theme.focusRing} disabled:opacity-60`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-0.5">
            <button
              type="submit"
              disabled={authBusy}
              className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black transition active:scale-[0.98] disabled:opacity-60 cursor-pointer ${theme.primaryBtn}`}
            >
              <LogIn className="h-4 w-4" />
              <span>
                {authBusy && pendingAction === 'login' ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleRegister}
              disabled={authBusy}
              className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-black transition active:scale-[0.98] disabled:opacity-60 cursor-pointer ${theme.secondaryBtn}`}
            >
              <UserPlus className="h-4 w-4" />
              <span>
                {authBusy && pendingAction === 'register'
                  ? 'جاري إنشاء الحساب...'
                  : 'إنشاء حساب جديد'}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
