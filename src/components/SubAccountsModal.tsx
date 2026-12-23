import { FormEvent, useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  PERMISSION_DEFINITIONS,
  ROLE_PERMISSION_PRESETS,
} from '../data/pharmacyDefaults';
import {
  PharmacistAccount,
  PharmacistPermissionKey,
  PharmacistPermissions,
} from '../types/pharmacy';

interface SubAccountsModalProps {
  isOpen: boolean;
  accounts: PharmacistAccount[];
  currentSessionAccountId?: string;
  onSaveAccounts: (nextAccounts: PharmacistAccount[]) => void;
  onClose: () => void;
}

function createEmptyPermissions(): PharmacistPermissions {
  return { ...ROLE_PERMISSION_PRESETS[0].permissions };
}

export function SubAccountsModal({
  isOpen,
  accounts,
  currentSessionAccountId,
  onSaveAccounts,
  onClose,
}: SubAccountsModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('صيدلي مناوب');
  const [pin, setPin] = useState('');
  const [active, setActive] = useState(true);
  const [permissions, setPermissions] = useState<PharmacistPermissions>(() =>
    createEmptyPermissions()
  );
  const [formError, setFormError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setRoleTitle('صيدلي مناوب');
    setPin('');
    setActive(true);
    setPermissions(createEmptyPermissions());
    setFormError('');
  };

  useEffect(() => {
    if (!isOpen) return;
    resetForm();
    setFeedback('');
    setConfirmDeleteId(null);
  }, [isOpen]);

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

  const handleTogglePermission = (key: PharmacistPermissionKey) => {
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = ROLE_PERMISSION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setPermissions({ ...preset.permissions });
    if (!editingId) {
      setRoleTitle(preset.title.replace(/\s*\(.*?\)\s*/g, '').trim());
    }
  };

  const handleEditAccount = (acc: PharmacistAccount) => {
    setEditingId(acc.id);
    setName(acc.name);
    setRoleTitle(acc.roleTitle);
    setPin(acc.pin);
    setActive(acc.active);
    setPermissions({ ...acc.permissions });
    setFormError('');
    setFeedback('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFeedback('');

    const cleanName = name.trim();
    const cleanRole = roleTitle.trim() || 'صيدلي مناوب';
    const cleanPin = pin.trim();

    if (!cleanName) {
      setFormError('يرجى إدخال اسم الصيدلي.');
      return;
    }

    if (cleanPin.length < 4) {
      setFormError('يجب أن يتكون رمز الدخول (PIN) من 4 أحرف أو أرقام على الأقل.');
      return;
    }

    const hasAnyPermission = Object.values(permissions).some(Boolean);
    if (!hasAnyPermission) {
      setFormError('اختر صلاحية واحدة على الأقل لهذا الحساب الفرعي.');
      return;
    }

    if (editingId) {
      const updated = accounts.map((acc) =>
        acc.id === editingId
          ? {
              ...acc,
              name: cleanName,
              roleTitle: cleanRole,
              pin: cleanPin,
              active,
              permissions: { ...permissions },
            }
          : acc
      );
      onSaveAccounts(updated);
      setFeedback(`تم تحديث بيانات وصلاحيات «${cleanName}» بنجاح.`);
      resetForm();
    } else {
      const newAccount: PharmacistAccount = {
        id: `pharm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        roleTitle: cleanRole,
        pin: cleanPin,
        active,
        permissions: { ...permissions },
        createdAt: Date.now(),
        attendanceLog: [],
      };
      onSaveAccounts([newAccount, ...accounts]);
      setFeedback(`تم إنشاء حساب الصيدلي الفرعي «${cleanName}» بنجاح.`);
      resetForm();
    }
  };

  const handleToggleAccountActive = (accId: string) => {
    const updated = accounts.map((acc) =>
      acc.id === accId ? { ...acc, active: !acc.active } : acc
    );
    onSaveAccounts(updated);
  };

  const handleDeleteAccount = (accId: string) => {
    const updated = accounts.filter((acc) => acc.id !== accId);
    onSaveAccounts(updated);
    setConfirmDeleteId(null);
    if (editingId === accId) {
      resetForm();
    }
    setFeedback('تم حذف الحساب الفرعي.');
  };

  const countGranted = (perms: PharmacistPermissions) =>
    Object.values(perms).filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sub-accounts-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-teal-700" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="sub-accounts-modal-title"
                className="font-display text-lg sm:text-xl font-bold text-slate-900"
              >
                حسابات الصيادلة والصلاحيات المتقدمة (RBAC)
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                إنشاء حسابات فرعية للصيادلة وتقييد وصولهم لأدوات مثل تصدير البيانات أو إدارة الأسعار
              </p>
            </div>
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

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {feedback && (
            <div
              role="status"
              className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs sm:text-sm text-teal-900 font-medium flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>{feedback}</span>
            </div>
          )}

          {/* Create / Edit Form */}
          <form
            onSubmit={handleSubmit}
            className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span>{editingId ? 'تعديل حساب الصيدلي الفرعي' : 'إنشاء حساب صيدلي فرعي جديد'}</span>
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  إلغاء التعديل والرجوع للإضافة
                </button>
              )}
            </div>

            {formError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800 font-medium"
              >
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="sub-acc-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  اسم الصيدلي <span className="text-rose-600">*</span>
                </label>
                <input
                  id="sub-acc-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: د. سارة القحطاني"
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label htmlFor="sub-acc-role" className="block text-xs font-semibold text-slate-700 mb-1">
                  المسمى الوظيفي
                </label>
                <input
                  id="sub-acc-role"
                  type="text"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder="صيدلي مناوب / مشرف مخزون"
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label htmlFor="sub-acc-pin" className="block text-xs font-semibold text-slate-700 mb-1">
                  رمز الدخول الخاص (PIN) <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <KeyRound
                    className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="sub-acc-pin"
                    type="text"
                    dir="ltr"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="مثال: 4580"
                    className="w-full min-h-[40px] pr-9 pl-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>
            </div>

            {/* Role Presets */}
            <div className="space-y-2 pt-1">
              <span className="block text-xs font-semibold text-slate-700">
                قوالب صلاحيات جاهزة (اختياري):
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {ROLE_PERMISSION_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset.id)}
                    className="p-2.5 text-right bg-white hover:bg-teal-50/70 border border-slate-200 hover:border-teal-300 rounded-lg transition-colors cursor-pointer"
                  >
                    <span className="block text-xs font-bold text-slate-900">{preset.title}</span>
                    <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">
                      {preset.summary}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Granular Permissions Toggles */}
            <div className="space-y-2 pt-1">
              <span className="block text-xs font-semibold text-slate-700">
                تخصيص الصلاحيات والأدوات المسموح بها:
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {PERMISSION_DEFINITIONS.map((perm) => {
                  const granted = permissions[perm.key];
                  return (
                    <label
                      key={perm.key}
                      className={`p-3 rounded-lg border flex items-start gap-2.5 cursor-pointer transition-colors ${
                        granted
                          ? 'bg-white border-teal-300 ring-1 ring-teal-500/20'
                          : 'bg-slate-100/70 border-slate-200 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={granted}
                        onChange={() => handleTogglePermission(perm.key)}
                        className="mt-0.5 w-4 h-4 accent-teal-700 rounded shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">{perm.label}</span>
                          <span
                            className={`text-[10px] font-semibold ${
                              granted ? 'text-teal-700' : 'text-rose-700'
                            }`}
                          >
                            {granted ? 'مسموح' : 'مقيد'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                          {perm.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 rounded"
                />
                <span>الحساب مفعّل ويمكنه تسجيل الدخول</span>
              </label>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{editingId ? 'حفظ تعديلات الصلاحيات' : 'إنشاء الحساب الفرعي'}</span>
              </button>
            </div>
          </form>

          {/* Existing Sub-Accounts List */}
          <div className="space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900">
              الحسابات الفرعية المسجلة ({accounts.length})
            </h3>

            {accounts.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl text-xs sm:text-sm text-slate-500">
                لا توجد حسابات فرعية للصيادلة حتى الآن. يمكنك إنشاء أول حساب من النموذج أعلاه وتحديد أدواته المسموحة.
              </div>
            ) : (
              <div className="space-y-3">
                {accounts.map((acc) => {
                  const grantedCount = countGranted(acc.permissions);
                  const restrictedList = PERMISSION_DEFINITIONS.filter(
                    (p) => !acc.permissions[p.key]
                  ).map((p) => p.label);

                  return (
                    <div
                      key={acc.id}
                      className={`p-4 border rounded-xl transition-colors ${
                        acc.active
                          ? 'bg-white border-slate-200'
                          : 'bg-slate-50 border-slate-200 opacity-75'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <UserCheck className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                            <span className="font-bold text-sm text-slate-900">{acc.name}</span>
                            <span className="text-xs text-slate-500">· {acc.roleTitle}</span>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                                acc.active
                                  ? 'bg-teal-50 text-teal-800 border border-teal-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {acc.active ? 'نشط' : 'موقوف'}
                            </span>
                            {currentSessionAccountId === acc.id && (
                              <span className="text-[11px] font-semibold text-teal-700">
                                (الجلسة الحالية)
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <KeyRound className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                              رمز الدخول: <strong dir="ltr" className="font-mono">{acc.pin}</strong>
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Shield className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                              الصلاحيات الممنوحة: {grantedCount} من {PERMISSION_DEFINITIONS.length}
                            </span>
                            <span className="tabular-nums text-slate-500">
                              سجلات البصمة: <strong className="text-slate-700">{acc.attendanceLog?.length || 0}</strong>
                            </span>
                          </div>

                          {restrictedList.length > 0 && (
                            <p className="text-[11px] text-rose-700 flex items-start gap-1 pt-0.5">
                              <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                              <span>مقيد عن: {restrictedList.join(' · ')}</span>
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleAccountActive(acc.id)}
                            className="min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                          >
                            {acc.active ? 'إيقاف مؤقت' : 'تفعيل'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleEditAccount(acc)}
                            className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>تعديل الصلاحيات</span>
                          </button>

                          {confirmDeleteId !== acc.id ? (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(acc.id)}
                              aria-label={`حذف ${acc.name}`}
                              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                            </button>
                          ) : (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteAccount(acc.id)}
                                className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                              >
                                تأكيد
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                              >
                                تراجع
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
