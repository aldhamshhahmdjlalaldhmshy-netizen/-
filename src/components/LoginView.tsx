import { FormEvent, useState } from 'react';
import { ArrowLeft, Fingerprint, Mail, Moon, Shield, Sun, User as UserIcon } from 'lucide-react';
import { User } from '../types/attendance';
import { getShiftLabel } from '../utils/attendanceLogic';

interface LoginViewProps {
  users: User[];
  isDark: boolean;
  onToggleTheme: () => void;
  onLogin: (email: string) => { ok: boolean; error?: string };
}

export function LoginView({ users, isDark, onToggleTheme, onLogin }: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setError('يرجى إدخال البريد الإلكتروني المسجل.');
      return;
    }
    const result = onLogin(trimmed);
    if (!result.ok) {
      setError(result.error || 'تعذر تسجيل الدخول بهذا البريد.');
    }
  };

  const quickLogin = (targetEmail: string) => {
    setError(null);
    setEmail(targetEmail);
    onLogin(targetEmail);
  };

  const adminUser = users.find((u) => u.role === 'admin');
  const sampleEmployees = users.filter((u) => u.role === 'employee' && u.active).slice(0, 4);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Right Column (RTL first): Brand Context & Email Sign-In Form */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-emerald-600 flex items-center justify-center text-white shrink-0">
                  <Fingerprint className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">نظام بصمة</h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400">الحضور والانصراف وإدارة الورديات</p>
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {isDark ? (
                  <>
                    <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
                    <span>فاتح</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4 text-slate-600" aria-hidden="true" />
                    <span>داكن</span>
                  </>
                )}
              </button>
            </div>

            <div className="mb-6">
              <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">تسجيل الدخول بالبريد الإلكتروني</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                أدخل بريدك الإلكتروني المرتبط بحسابك للوصول إلى بوابة تسجيل البصمة أو لوحة تحكم الإدارة.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  البريد الإلكتروني الوظيفي
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-email"
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.sa"
                    className="w-full h-11 pr-10 pl-4 text-left font-mono text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-slate-900 dark:focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10 dark:focus:ring-slate-100/10"
                  />
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="text-sm text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl px-4 py-2.5"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="w-full h-11 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>دخول إلى النظام</span>
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </div>

          <div className="mt-8 pt-5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>يدعم التحقق عبر بصمة الجهاز (WebAuthn) و GPS</span>
            <span className="font-mono tabular-nums">RTL · AR</span>
          </div>
        </div>

        {/* Left Column (RTL second): Instant Demo Accounts for Testing */}
        <div className="lg:col-span-6 bg-slate-900 text-white rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-bold text-white">حسابات تجريبية سريعة للمعاينة</h3>
            <p className="text-sm text-slate-300 mt-1 leading-relaxed">
              يمكنك الدخول فوراً بنقرة واحدة لاختبار صلاحيات المدير أو تجربة تسجيل البصمة للموظفين في الورديتين.
            </p>

            <div className="mt-6 space-y-3">
              {adminUser && (
                <button
                  type="button"
                  onClick={() => quickLogin(adminUser.email)}
                  className="w-full text-right p-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                      <Shield className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">{adminUser.name}</div>
                      <div className="text-xs text-slate-300 truncate mt-0.5">
                        المدير · <span className="font-mono" dir="ltr">{adminUser.email}</span>
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-emerald-300 whitespace-nowrap shrink-0">
                    دخول المدير
                  </span>
                </button>
              )}

              <div className="pt-2">
                <div className="text-xs font-semibold text-slate-400 mb-2.5">
                  حسابات الموظفين (الوردية الصباحية والمسائية)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {sampleEmployees.map((emp) => (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => quickLogin(emp.email)}
                      className="text-right p-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors flex flex-col gap-1.5 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <UserIcon className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
                        <span className="text-sm font-semibold text-white truncate">{emp.name}</span>
                      </div>
                      <div className="text-xs text-slate-300 truncate">
                        {getShiftLabel(emp.shift)}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate" dir="ltr">
                        {emp.email}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-white/10 text-xs text-slate-400">
            يتم حفظ جميع التعديلات وسجلات البصمة تلقائياً في المتصفح (localStorage).
          </div>
        </div>
      </div>
    </div>
  );
}
