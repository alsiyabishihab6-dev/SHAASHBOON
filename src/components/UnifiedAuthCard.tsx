import React, { useState } from 'react';
import { Eye, EyeOff, Lock, LogIn, User, UserPlus } from 'lucide-react';

export type UnifiedAuthAccent = 'sky' | 'amber' | 'red' | 'emerald';

interface UnifiedAuthCardProps {
  authBusy: boolean;
  authError?: string | null;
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
  onLogin,
  onRegister,
  accentColor = 'sky',
  title = 'الحساب الموحّد لجميع ألعاب شعشابون',
  subtitle = 'سجّل دخولك مرة واحدة باسم المستخدم وكلمة المرور للّعب وإضافة الأصدقاء في جميع الألعاب.',
  compact = false,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<'login' | 'register' | null>(null);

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
    <form
      onSubmit={handleLogin}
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

      <div className="space-y-2.5">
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
              className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {displayedError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs font-bold text-rose-200">
          {displayedError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-0.5">
        <button
          type="submit"
          disabled={authBusy}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black transition active:scale-[0.98] disabled:opacity-60 ${theme.primaryBtn}`}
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
          className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-black transition active:scale-[0.98] disabled:opacity-60 ${theme.secondaryBtn}`}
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
  );
};
