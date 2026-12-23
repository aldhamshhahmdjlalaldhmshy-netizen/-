import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  Database,
  ExternalLink,
  Eye,
  Fingerprint,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  AdminFingerprintConfig,
  DEFAULT_ADMIN_PIN,
  OWNER_AUTH_SESSION,
} from '../data/pharmacyDefaults';
import { OWNER_ADMIN_EMAIL } from '../firebase';
import { ActiveAuthSession, EyePrintProfile, PharmacistAccount } from '../types/pharmacy';
import { EyePrintScannerPanel } from './EyePrintScannerPanel';
import { InScreenFingerprintPad } from './InScreenFingerprintPad';

export type AdminAuthModalMode = 'login' | 'change-pin' | 'fingerprint-setup' | 'eyeprint-setup';

interface AdminAuthModalProps {
  isOpen: boolean;
  mode: AdminAuthModalMode;
  currentPin: string;
  fingerprintConfig: AdminFingerprintConfig;
  subAccounts: PharmacistAccount[];
  eyePrints: EyePrintProfile[];
  isAuthenticatedSession?: boolean;
  firebaseUser?: User | null;
  isCloudAdmin?: boolean;
  onGoogleAdminSignIn?: () => Promise<{ ok: boolean; error?: string; openChromeHref?: string }>;
  onGoogleAdminRedirectSignIn?: () => Promise<void>;
  onClose: () => void;
  onLoginSuccess: (session: ActiveAuthSession) => void;
  onChangePin: (newPin: string) => void;
  onUpdateFingerprint: (config: AdminFingerprintConfig) => void;
  onSaveEyePrint: (profile: EyePrintProfile) => void;
  onDeleteEyePrint: (eyePrintId: string) => void;
  onOpenAttendanceSystem?: () => void;
  onOpenDatabaseConnection?: () => void;
}

export function AdminAuthModal({
  isOpen,
  mode,
  currentPin,
  fingerprintConfig,
  subAccounts,
  eyePrints,
  isAuthenticatedSession = false,
  firebaseUser = null,
  isCloudAdmin = false,
  onGoogleAdminSignIn,
  onGoogleAdminRedirectSignIn,
  onClose,
  onLoginSuccess,
  onChangePin,
  onUpdateFingerprint,
  onSaveEyePrint,
  onDeleteEyePrint,
  onOpenAttendanceSystem,
  onOpenDatabaseConnection,
}: AdminAuthModalProps) {
  const [activeMode, setActiveMode] = useState<AdminAuthModalMode>(mode);
  const [googleSigningIn, setGoogleSigningIn] = useState(false);
  const [googleChromeHref, setGoogleChromeHref] = useState('');
  const [accountScope, setAccountScope] = useState<'owner' | 'subaccount'>('owner');
  const [selectedSubAccountId, setSelectedSubAccountId] = useState('');
  const [loginMethod, setLoginMethod] = useState<'eyeprint' | 'fingerprint' | 'pin'>('eyeprint');
  const [subLoginMethod, setSubLoginMethod] = useState<'eyeprint' | 'pin'>('pin');
  const [pinInput, setPinInput] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [error, setError] = useState('');
  const [setupFeedback, setSetupFeedback] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setActiveMode(mode);
    setPinInput('');
    setNewPin('');
    setConfirmNewPin('');
    setError('');
    setGoogleChromeHref('');
    setSetupFeedback('');
    if (mode === 'login') {
      setAccountScope('owner');
      setSelectedSubAccountId(subAccounts.find((a) => a.active)?.id || subAccounts[0]?.id || '');
      setLoginMethod(eyePrints.length > 0 ? 'eyeprint' : 'fingerprint');
      setSubLoginMethod(eyePrints.some((ep) => ep.ownerType === 'pharmacist') ? 'eyeprint' : 'pin');
    }
  }, [isOpen, mode, subAccounts, eyePrints.length]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (activeMode === 'login') {
      if (accountScope === 'subaccount') {
        const targetAcc = subAccounts.find((acc) => acc.id === selectedSubAccountId);
        if (!targetAcc) {
          setError('يرجى اختيار حساب صيدلي فرعي من القائمة.');
          return;
        }
        if (!targetAcc.active) {
          setError('تم إيقاف هذا الحساب مؤقتًا من قبل المدير العام.');
          return;
        }
        if (pinInput.trim() !== targetAcc.pin) {
          setError('رمز الدخول الخاص بهذا الحساب غير صحيح.');
          return;
        }
        onLoginSuccess({
          role: 'pharmacist',
          accountId: targetAcc.id,
          displayName: targetAcc.name,
          roleTitle: targetAcc.roleTitle,
          permissions: { ...targetAcc.permissions },
        });
        onClose();
        return;
      }

      if (pinInput.trim() !== currentPin) {
        setError('رمز دخول المدير غير صحيح. يرجى المحاولة مرة أخرى.');
        return;
      }
      onLoginSuccess(OWNER_AUTH_SESSION);
      onClose();
      return;
    }

    if (activeMode === 'change-pin') {
      if (pinInput.trim() !== currentPin) {
        setError('الرمز الحالي غير صحيح.');
        return;
      }
      if (newPin.trim().length < 4) {
        setError('يجب أن يتكون رمز المدير الجديد من 4 أحرف أو أرقام على الأقل.');
        return;
      }
      if (newPin.trim() !== confirmNewPin.trim()) {
        setError('الرمز الجديد وتأكيده غير متطابقين.');
        return;
      }

      onChangePin(newPin.trim());
      onClose();
    }
  };

  const handleValidatePinForFingerprintEnroll = () => {
    setError('');
    if (pinInput.trim() !== currentPin) {
      setError('أدخل رمز دخول المدير الصحيح أعلاه أولًا لتفعيل بصمة الشاشة.');
      return false;
    }
    return true;
  };

  const handleValidatePinForEyePrintEnroll = () => {
    if (isAuthenticatedSession) return true;
    setError('');
    if (pinInput.trim() !== currentPin) {
      setError('أدخل رمز دخول المدير الصحيح أعلاه أولًا قبل تسجيل بصمة عين جديدة.');
      return false;
    }
    return true;
  };

  const handleFingerprintLoginVerified = () => {
    if (!fingerprintConfig.enabled) {
      onUpdateFingerprint({
        ...fingerprintConfig,
        enabled: true,
        enrolledAt: Date.now(),
      });
    }
    onLoginSuccess(OWNER_AUTH_SESSION);
    onClose();
  };

  const handleEyePrintVerified = (matchedProfile: EyePrintProfile) => {
    setError('');
    if (matchedProfile.ownerType === 'pharmacist' && matchedProfile.accountId) {
      const targetAcc = subAccounts.find((acc) => acc.id === matchedProfile.accountId);
      if (!targetAcc) {
        setError('الحساب الفرعي المرتبط بهذه العين لم يعد موجودًا.');
        return;
      }
      if (!targetAcc.active) {
        setError(`تم إيقاف حساب «${targetAcc.name}» مؤقتًا من قبل المدير العام.`);
        return;
      }
      onLoginSuccess({
        role: 'pharmacist',
        accountId: targetAcc.id,
        displayName: targetAcc.name,
        roleTitle: targetAcc.roleTitle,
        permissions: { ...targetAcc.permissions },
      });
      onClose();
      return;
    }

    onLoginSuccess(OWNER_AUTH_SESSION);
    onClose();
  };

  const modalTitle =
    activeMode === 'login'
      ? 'تسجيل دخول مدير التطبيق'
      : activeMode === 'eyeprint-setup'
        ? 'التسجيل وإدارة بصمة العين'
        : activeMode === 'fingerprint-setup'
          ? 'إدارة بصمة الشاشة للمدير'
          : 'تغيير رمز دخول المدير';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-auth-title"
      onClick={onClose}
    >
      <div
        className={`w-full ${
          activeMode === 'eyeprint-setup' ||
          (activeMode === 'login' &&
            ((accountScope === 'owner' && loginMethod === 'eyeprint') ||
              (accountScope === 'subaccount' && subLoginMethod === 'eyeprint')))
            ? 'max-w-lg'
            : 'max-w-md'
        } max-h-[92vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden animate-modal-enter`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2">
            {activeMode === 'eyeprint-setup' ? (
              <Eye className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
            ) : activeMode === 'fingerprint-setup' ? (
              <Fingerprint className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
            )}
            <h2 id="admin-auth-title" className="font-display text-lg font-bold text-slate-900">
              {modalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {activeMode === 'login' ? (
            <div className="p-6 space-y-4">
              {/* Switch between Owner and Pharmacist Sub-account */}
              {subAccounts.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountScope('owner');
                      setError('');
                      setPinInput('');
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      accountScope === 'owner'
                        ? 'bg-teal-700 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>المدير العام</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAccountScope('subaccount');
                      setError('');
                      setPinInput('');
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      accountScope === 'subaccount'
                        ? 'bg-teal-700 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>حساب صيدلي فرعي</span>
                  </button>
                </div>
              )}

              {accountScope === 'subaccount' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setSubLoginMethod('eyeprint');
                        setError('');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        subLoginMethod === 'eyeprint'
                          ? 'bg-white text-teal-800 shadow-sm border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>بصمة العين</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSubLoginMethod('pin');
                        setError('');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        subLoginMethod === 'pin'
                          ? 'bg-white text-teal-800 shadow-sm border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>رمز الدخول (PIN)</span>
                    </button>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800 font-medium"
                    >
                      {error}
                    </div>
                  )}

                  {subLoginMethod === 'eyeprint' ? (
                    <div className="space-y-3">
                      <EyePrintScannerPanel
                        mode="verify"
                        eyePrints={eyePrints}
                        subAccounts={subAccounts}
                        onVerifySuccess={handleEyePrintVerified}
                        onRequestEnroll={() => {
                          setError('');
                          setActiveMode('eyeprint-setup');
                        }}
                      />
                      <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setError('');
                            setActiveMode('eyeprint-setup');
                          }}
                          className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                        >
                          تسجيل بصمة عين جديدة
                        </button>
                        <button
                          type="button"
                          onClick={onClose}
                          className="min-h-[40px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmit} className="space-y-4">
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        اختر حساب الصيدلي الفرعي وأدخل رمز الدخول المخصص لك لتشغيل الأدوات المصرح بها فقط.
                      </p>

                      <div>
                        <label
                          htmlFor="subaccount-selector"
                          className="block text-sm font-semibold text-slate-800 mb-1.5"
                        >
                          حساب الصيدلي
                        </label>
                        <div className="relative">
                          <UserCheck
                            className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <select
                            id="subaccount-selector"
                            value={selectedSubAccountId}
                            onChange={(e) => {
                              setSelectedSubAccountId(e.target.value);
                              setError('');
                            }}
                            className="w-full min-h-[44px] pr-10 pl-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
                          >
                            {subAccounts.map((acc) => (
                              <option key={acc.id} value={acc.id}>
                                {acc.name} — {acc.roleTitle} {!acc.active ? '(موقوف)' : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="subaccount-pin-input"
                          className="block text-sm font-semibold text-slate-800 mb-1.5"
                        >
                          رمز دخول الصيدلي (PIN)
                        </label>
                        <div className="relative">
                          <KeyRound
                            className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            id="subaccount-pin-input"
                            type="password"
                            dir="ltr"
                            required
                            value={pinInput}
                            onChange={(e) => setPinInput(e.target.value)}
                            placeholder="••••"
                            className="w-full min-h-[44px] pr-10 pl-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                          />
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
                        <button
                          type="button"
                          onClick={onClose}
                          className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
                        >
                          دخول الصيدلي
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                <>
                  {onGoogleAdminSignIn && (
                    <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-teal-950 flex items-center gap-1.5">
                            <Cloud className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                            <span>دخول المدير والمزامنة السحابية (Google)</span>
                          </p>
                          <p className="text-[11px] text-teal-900 mt-0.5 leading-relaxed">
                            {isCloudAdmin && firebaseUser?.email
                              ? `المزامنة السحابية نشطة بحساب ${firebaseUser.email} — جميع تعديلاتك تظهر للجميع فورًا.`
                              : firebaseUser?.email && !isCloudAdmin
                                ? `الحساب الحالي (${firebaseUser.email}) غير مصرح له بالنشر السحابي. استخدم حساب المدير: ${OWNER_ADMIN_EMAIL}`
                                : 'سجّل الدخول بحساب جوجل لحفظ المنتجات وبصمات العين في قاعدة البيانات وتظهر للجميع.'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={googleSigningIn}
                        onClick={() => {
                          setError('');
                          setGoogleChromeHref('');
                          setGoogleSigningIn(true);
                          void onGoogleAdminSignIn().then((res) => {
                            setGoogleSigningIn(false);
                            if (res.ok) {
                              onLoginSuccess(OWNER_AUTH_SESSION);
                              onClose();
                            } else {
                              if (res.openChromeHref) setGoogleChromeHref(res.openChromeHref);
                              if (res.error) setError(res.error);
                            }
                          });
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                      >
                        {googleSigningIn ? (
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                        ) : (
                          <Cloud className="w-4 h-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {isCloudAdmin
                            ? 'الدخول الآن بحساب المدير السحابي'
                            : 'تسجيل الدخول بحساب Google للمزامنة'}
                        </span>
                      </button>

                      {googleChromeHref && (
                        <div className="space-y-2">
                          <a
                            href={googleChromeHref}
                            target={googleChromeHref.startsWith('intent:') ? undefined : '_blank'}
                            rel={
                              googleChromeHref.startsWith('intent:')
                                ? undefined
                                : 'noopener noreferrer'
                            }
                            className="w-full inline-flex items-center justify-center gap-2 min-h-[38px] px-4 py-2 rounded-lg bg-white border border-teal-300 hover:bg-teal-100 text-teal-900 text-xs font-semibold transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>فتح التطبيق في متصفح كروم للمزامنة</span>
                          </a>
                          {onGoogleAdminRedirectSignIn && (
                            <button
                              type="button"
                              onClick={() => void onGoogleAdminRedirectSignIn()}
                              className="w-full inline-flex items-center justify-center gap-2 min-h-[38px] px-4 py-2 rounded-lg bg-teal-900 hover:bg-teal-950 text-white text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <span>الدخول بالتحويل المباشر (بدون نافذة منبثقة)</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Switch between Eye Print, In-Screen Fingerprint, and PIN */}
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('eyeprint');
                        setError('');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        loginMethod === 'eyeprint'
                          ? 'bg-white text-teal-800 shadow-sm border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>بصمة العين</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('fingerprint');
                        setError('');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        loginMethod === 'fingerprint'
                          ? 'bg-white text-teal-800 shadow-sm border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Fingerprint className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>بصمة الشاشة</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('pin');
                        setError('');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        loginMethod === 'pin'
                          ? 'bg-white text-teal-800 shadow-sm border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>رمز الدخول</span>
                    </button>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800 font-medium"
                    >
                      {error}
                    </div>
                  )}

                  {loginMethod === 'eyeprint' ? (
                    <div className="space-y-3">
                      <EyePrintScannerPanel
                        mode="verify"
                        eyePrints={eyePrints}
                        subAccounts={subAccounts}
                        onVerifySuccess={handleEyePrintVerified}
                        onRequestEnroll={() => {
                          setError('');
                          setActiveMode('eyeprint-setup');
                        }}
                      />

                      <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setError('');
                            setActiveMode('eyeprint-setup');
                          }}
                          className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                        >
                          تسجيل أو إدارة بصمات العين ({eyePrints.length})
                        </button>
                        <button
                          type="button"
                          onClick={onClose}
                          className="min-h-[40px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  ) : loginMethod === 'fingerprint' ? (
                    <div className="space-y-4">
                      {!fingerprintConfig.enabled ? (
                        <div className="space-y-3">
                          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                            لتفعيل الدخول عبر <strong>بصمة الشاشة مباشرة</strong> (دون استخدام بصمة الجنب)، أدخل رمز المدير لمرة واحدة ثم اضغط مطولًا على مستشعر البصمة في الشاشة:
                          </p>
                          <div>
                            <label
                              htmlFor="enroll-pin-input"
                              className="block text-xs font-semibold text-slate-700 mb-1"
                            >
                              رمز المدير للتفعيل لمرة واحدة
                            </label>
                            <div className="relative">
                              <KeyRound
                                className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                                aria-hidden="true"
                              />
                              <input
                                id="enroll-pin-input"
                                type="password"
                                dir="ltr"
                                value={pinInput}
                                onChange={(e) => {
                                  setPinInput(e.target.value);
                                  if (error) setError('');
                                }}
                                placeholder="••••"
                                className="w-full min-h-[42px] pr-10 pl-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                              />
                            </div>
                            {currentPin === DEFAULT_ADMIN_PIN && (
                              <p className="mt-1 text-xs text-slate-500">
                                الرمز الافتراضي الأولي:{' '}
                                <span dir="ltr" className="font-mono font-semibold text-slate-700">
                                  {DEFAULT_ADMIN_PIN}
                                </span>
                              </p>
                            )}
                          </div>

                          <InScreenFingerprintPad
                            title="تفعيل والدخول ببصمة الشاشة"
                            subtitle="أدخل الرمز أعلاه ثم اضغط مطولًا على بصمة الشاشة هنا لحفظها والدخول"
                            onBeforeScan={handleValidatePinForFingerprintEnroll}
                            onVerified={handleFingerprintLoginVerified}
                          />
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900">
                            <span className="inline-flex items-center gap-1.5 font-semibold">
                              <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                              <span>بصمة الشاشة مفعّلة لهذا الجهاز</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setLoginMethod('pin')}
                              className="text-teal-800 hover:underline font-semibold cursor-pointer"
                            >
                              الدخول بالرمز
                            </button>
                          </div>

                          <InScreenFingerprintPad
                            title="تسجيل دخول المدير ببصمة الشاشة"
                            subtitle="ضع إصبعك واضغط مطولًا على المستشعر المدمج في الشاشة للدخول مباشرة"
                            onVerified={handleFingerprintLoginVerified}
                          />
                        </div>
                      )}

                      <div className="pt-2 border-t border-slate-200 flex justify-end">
                        <button
                          type="button"
                          onClick={onClose}
                          className="min-h-[40px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmit} className="space-y-4">
                      <p className="text-sm text-slate-600 leading-relaxed">
                        أدخل رمز المدير لفتح أدوات التحكم الكاملة في المنتجات والمخزون وطلبات الشراء وتعديل موقع الصيدلية.
                      </p>

                      <div>
                        <label
                          htmlFor="admin-current-pin"
                          className="block text-sm font-semibold text-slate-800 mb-1.5"
                        >
                          رمز دخول المدير
                        </label>
                        <div className="relative">
                          <KeyRound
                            className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            id="admin-current-pin"
                            type="password"
                            dir="ltr"
                            autoFocus
                            required
                            value={pinInput}
                            onChange={(e) => setPinInput(e.target.value)}
                            placeholder="••••"
                            className="w-full min-h-[44px] pr-10 pl-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                          />
                        </div>
                        {currentPin === DEFAULT_ADMIN_PIN && (
                          <p className="mt-1.5 text-xs text-slate-500">
                            الرمز الافتراضي الأولي:{' '}
                            <span dir="ltr" className="font-mono font-semibold text-slate-700">
                              {DEFAULT_ADMIN_PIN}
                            </span>{' '}
                            (يمكنك تغييره بعد الدخول)
                          </p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
                        <button
                          type="button"
                          onClick={onClose}
                          className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
                        >
                          دخول كمدير
                        </button>
                      </div>
                    </form>
                  )}
                </>
              )}

              {(onOpenAttendanceSystem || onOpenDatabaseConnection) && (
                <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  {onOpenDatabaseConnection && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDatabaseConnection();
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-900 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Database className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                      <span>ربط قاعدة البيانات</span>
                    </button>
                  )}
                  {onOpenAttendanceSystem && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAttendanceSystem();
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Fingerprint className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                      <span>نظام بصمة الحضور</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : activeMode === 'eyeprint-setup' ? (
            <div className="p-6 space-y-4">
              {mode === 'login' && (
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setActiveMode('login');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>العودة إلى تسجيل الدخول</span>
                  </button>
                  <span className="text-[11px] text-slate-500">تمييز دقيق بين كل عين</span>
                </div>
              )}

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                سجّل <strong>بصمة العين</strong> للمدير أو أي صيدلي (العين اليمنى أو اليسرى) ليتم التعرّف التلقائي على الحساب والتمييز بدقة بين كل عين وأخرى.
              </p>

              {!isAuthenticatedSession && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                  <label
                    htmlFor="eye-enroll-pin-gate"
                    className="block text-xs font-bold text-amber-950"
                  >
                    أدخل رمز دخول المدير أولًا للتصريح بتسجيل بصمة عين جديدة
                  </label>
                  <div className="relative">
                    <KeyRound
                      className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="eye-enroll-pin-gate"
                      type="password"
                      dir="ltr"
                      value={pinInput}
                      onChange={(e) => {
                        setPinInput(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="••••"
                      className="w-full min-h-[42px] pr-10 pl-3.5 py-2 text-sm font-mono bg-white border border-amber-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  {currentPin === DEFAULT_ADMIN_PIN && (
                    <p className="text-[11px] text-amber-900">
                      الرمز الافتراضي:{' '}
                      <span dir="ltr" className="font-mono font-semibold">
                        {DEFAULT_ADMIN_PIN}
                      </span>
                    </p>
                  )}
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800 font-medium"
                >
                  {error}
                </div>
              )}

              <EyePrintScannerPanel
                mode="enroll"
                eyePrints={eyePrints}
                subAccounts={subAccounts}
                onBeforeEnroll={isAuthenticatedSession ? undefined : handleValidatePinForEyePrintEnroll}
                onSaveEyePrint={(profile) => {
                  onSaveEyePrint(profile);
                }}
                onDeleteEyePrint={(id) => {
                  if (!isAuthenticatedSession && !handleValidatePinForEyePrintEnroll()) {
                    return;
                  }
                  onDeleteEyePrint(id);
                }}
              />

              <div className="pt-2 border-t border-slate-200 flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-5 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          ) : activeMode === 'fingerprint-setup' ? (
            <div className="p-6 space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                تتيح لك <strong>بصمة الشاشة</strong> تسجيل الدخول باللمس المطوّل على الشاشة مباشرة بدون الحاجة لمستشعر بصمة الجنب أو كتابة الرمز في كل مرة.
              </p>

              {setupFeedback && (
                <div
                  role="status"
                  className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs sm:text-sm text-teal-900 font-medium"
                >
                  {setupFeedback}
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs sm:text-sm">
                <div>
                  <p className="font-bold text-slate-900">حالة بصمة الشاشة</p>
                  <p className="text-slate-600 mt-0.5">
                    {fingerprintConfig.enabled
                      ? `مفعّلة منذ ${new Date(fingerprintConfig.enrolledAt || Date.now()).toLocaleDateString('ar-EG')}`
                      : 'غير مفعّلة حاليًا'}
                  </p>
                </div>
                {fingerprintConfig.enabled && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateFingerprint({
                        ...fingerprintConfig,
                        enabled: false,
                        enrolledAt: 0,
                      });
                      setSetupFeedback('تم إلغاء تفعيل الدخول ببصمة الشاشة.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>إلغاء التفعيل</span>
                  </button>
                )}
              </div>

              <InScreenFingerprintPad
                key={fingerprintConfig.enabled ? 'enrolled' : 'unenrolled'}
                title={
                  fingerprintConfig.enabled
                    ? 'اختبار أو إعادة ضبط بصمة الشاشة'
                    : 'اضغط مطولًا لتفعيل بصمة الشاشة'
                }
                subtitle="اضغط مطولًا على مستشعر البصمة داخل الشاشة لتأكيد التسجيل"
                onVerified={() => {
                  onUpdateFingerprint({
                    ...fingerprintConfig,
                    enabled: true,
                    enrolledAt: Date.now(),
                  });
                  setSetupFeedback('تم حفظ وتفعيل الدخول عبر بصمة الشاشة بنجاح.');
                }}
              />

              <div className="pt-2 border-t border-slate-200 flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-5 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                أدخل الرمز الحالي ثم اختر رمز دخول جديد لحماية أدوات إدارة الصيدلية.
              </p>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800 font-medium"
                >
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="admin-current-pin" className="block text-sm font-semibold text-slate-800 mb-1.5">
                  الرمز الحالي
                </label>
                <div className="relative">
                  <KeyRound
                    className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-current-pin"
                    type="password"
                    dir="ltr"
                    autoFocus
                    required
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="••••"
                    className="w-full min-h-[44px] pr-10 pl-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-new-pin" className="block text-sm font-semibold text-slate-800 mb-1.5">
                  الرمز الجديد
                </label>
                <input
                  id="admin-new-pin"
                  type="password"
                  dir="ltr"
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="4 أحرف أو أرقام على الأقل"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                />
              </div>

              <div>
                <label htmlFor="admin-confirm-pin" className="block text-sm font-semibold text-slate-800 mb-1.5">
                  تأكيد الرمز الجديد
                </label>
                <input
                  id="admin-confirm-pin"
                  type="password"
                  dir="ltr"
                  required
                  value={confirmNewPin}
                  onChange={(e) => setConfirmNewPin(e.target.value)}
                  placeholder="••••"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
                >
                  حفظ الرمز الجديد
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
