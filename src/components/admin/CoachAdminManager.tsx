import React, { useState, useEffect, useCallback } from 'react';
import { CoachAdminItem } from '../../types';
import { useApp } from '../../context/AppContext';
import {
  apiListCoachAdmins,
  apiCreateCoachAdmin,
  apiUpdateCoachAdmin,
  apiDeleteCoachAdmin,
} from '../../services/portalApi';
import { StatusLabel } from '../CommonUI';
import {
  KeyRound,
  UserPlus,
  Trash2,
  Copy,
  Check,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';

function generateSecurePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#';
  let result = '';
  const randomVals = new Uint32Array(10);
  window.crypto.getRandomValues(randomVals);
  for (let i = 0; i < randomVals.length; i++) {
    result += chars[randomVals[i] % chars.length];
  }
  return result;
}

export const CoachAdminManager: React.FC = () => {
  const { isMainAdmin, getBearerToken, language, showToast } = useApp();

  const [coaches, setCoaches] = useState<CoachAdminItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Create form
  const [coachUserId, setCoachUserId] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Kolkata');
  const [email, setEmail] = useState('');

  // Last created / reset credentials banner (shown once so Main Admin can share it)
  const [issuedCreds, setIssuedCreds] = useState<{
    coachUserId: string;
    password: string;
    fullName: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<CoachAdminItem | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadCoaches = useCallback(async () => {
    if (!isMainAdmin) return;
    setLoading(true);
    try {
      const token = await getBearerToken();
      if (!token) return;
      const list = await apiListCoachAdmins(token);
      setCoaches(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed loading Coach Admins.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isMainAdmin, getBearerToken, showToast]);

  useEffect(() => {
    loadCoaches();
  }, [loadCoaches]);

  const handleCreateCoach = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = coachUserId.trim().toUpperCase();
    if (cleanId.length < 3) {
      showToast('Coach User ID must be at least 3 characters.', 'error');
      return;
    }
    if (password.length < 6) {
      showToast('Password must be at least 6 characters.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const token = await getBearerToken();
      if (!token) throw new Error('Main Admin authentication token unavailable.');
      const created = await apiCreateCoachAdmin(token, {
        coachUserId: cleanId,
        password,
        fullName: fullName.trim(),
        phone: phone.trim(),
        city: city.trim() || 'Kolkata',
        email: email.trim(),
      });
      setIssuedCreds({
        coachUserId: created.coachUserId,
        password,
        fullName: created.fullName,
      });
      setCoachUserId('');
      setFullName('');
      setPassword('');
      setPhone('');
      setEmail('');
      showToast(
        language === 'bn'
          ? `কোচ অ্যাডমিন ${created.coachUserId} সফলভাবে তৈরি হয়েছে!`
          : `Coach Admin ${created.coachUserId} created successfully!`,
        'success',
      );
      await loadCoaches();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create Coach Admin.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (c: CoachAdminItem) => {
    setBusyId(c.id);
    try {
      const token = await getBearerToken();
      if (!token) return;
      const nextStatus = c.status === 'active' ? 'suspended' : 'active';
      await apiUpdateCoachAdmin(token, c.id, { status: nextStatus });
      showToast(`Coach ${c.coachUserId} marked ${nextStatus}.`, 'info');
      await loadCoaches();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || newPassword.trim().length < 6) {
      showToast('New password must be at least 6 characters.', 'error');
      return;
    }
    setBusyId(resetTarget.id);
    try {
      const token = await getBearerToken();
      if (!token) return;
      await apiUpdateCoachAdmin(token, resetTarget.id, { newPassword: newPassword.trim() });
      setIssuedCreds({
        coachUserId: resetTarget.coachUserId,
        password: newPassword.trim(),
        fullName: resetTarget.fullName,
      });
      setResetTarget(null);
      setNewPassword('');
      showToast(`Password updated for Coach ${resetTarget.coachUserId}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Password reset failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCoach = async (c: CoachAdminItem) => {
    setBusyId(c.id);
    try {
      const token = await getBearerToken();
      if (!token) return;
      await apiDeleteCoachAdmin(token, c.id);
      showToast(`Coach Admin ${c.coachUserId} deleted.`, 'info');
      await loadCoaches();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyCreds = () => {
    if (!issuedCreds) return;
    const text = `Herbalife Connect - Coach Admin Login\nName: ${issuedCreds.fullName}\nCoach User ID: ${issuedCreds.coachUserId}\nPassword: ${issuedCreds.password}`;
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    });
  };

  if (!isMainAdmin) {
    return (
      <div className="bg-white border border-[#E2EAE4] rounded-xl p-8 text-center text-sm text-[#4A6355]">
        Only the Main Admin can create or manage Coach Admin credentials.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Issued Credentials Banner */}
      {issuedCreds && (
        <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#15803D]">
              <ShieldCheck className="w-4 h-4" />
              <span>
                {language === 'bn'
                  ? 'কোচ অ্যাডমিন লগইন তথ্য প্রস্তুত (নিরাপদে শেয়ার করুন)'
                  : 'Coach Admin Credentials Ready (Share Securely)'}
              </span>
            </div>
            <div className="text-xs text-[#0B3B24] space-x-4 font-mono">
              <span>
                ID: <strong>{issuedCreds.coachUserId}</strong>
              </span>
              <span>
                Password: <strong>{issuedCreds.password}</strong>
              </span>
            </div>
            <p className="text-[11px] text-[#3D5748]">
              {language === 'bn'
                ? 'পাসওয়ার্ড নিরাপদে হ্যাশ করে সংরক্ষণ করা হয়েছে। কোচ অ্যাডমিন এখন "Coach Admin" ট্যাব থেকে এই ইউজার আইডি ও পাসওয়ার্ড দিয়ে লগইন করতে পারবেন।'
                : 'Passwords are stored hashed on the server and cannot be viewed again. The Coach Admin can sign in immediately from the "Coach Admin" login tab.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCreds}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Credentials'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIssuedCreds(null)}
              className="p-2 text-[#4A6355] hover:text-[#0B3B24]"
              aria-label="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Create Coach Admin Form */}
        <form
          onSubmit={handleCreateCoach}
          className="lg:col-span-5 bg-white border border-[#E2EAE4] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-[#EDF2EE]">
            <UserPlus className="w-4 h-4 text-[#15803D]" />
            <div>
              <h3 className="text-sm font-bold text-[#0B3B24]">
                {language === 'bn' ? 'নতুন কোচ অ্যাডমিন তৈরি করুন' : 'Create Coach Admin Account'}
              </h3>
              <p className="text-[11px] text-[#4A6355]">
                {language === 'bn'
                  ? 'মেইন অ্যাডমিন থেকে কোচ অ্যাডমিনের ইউজার আইডি ও পাসওয়ার্ড সেট করুন'
                  : 'Assign a unique Coach User ID and Password from Main Admin'}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#2E4839] mb-1">
              {language === 'bn' ? 'কোচের পূর্ণ নাম *' : 'Coach Full Name *'}
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Subhas Panji"
              className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#2E4839] mb-1">
              {language === 'bn' ? 'কোচ অ্যাডমিন ইউজার আইডি *' : 'Coach Admin User ID *'}
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={32}
              value={coachUserId}
              onChange={(e) =>
                setCoachUserId(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
              }
              placeholder="e.g. COACH-KOL-01"
              className="w-full px-3 py-2 text-sm font-mono uppercase border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
            />
            <p className="text-[11px] text-[#6B8274] mt-1">
              Letters, numbers, hyphens (-), or underscores (_) only.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-[#2E4839]">
                {language === 'bn' ? 'পাসওয়ার্ড সেট করুন *' : 'Set Password *'}
              </label>
              <button
                type="button"
                onClick={() => {
                  setPassword(generateSecurePassword());
                  setShowPass(true);
                }}
                className="text-[11px] font-semibold text-[#15803D] hover:underline"
              >
                Auto-generate
              </button>
            </div>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full pl-3 pr-10 py-2 text-sm font-mono border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5F7A6A] hover:text-[#0B3B24]"
                aria-label="Toggle password visibility"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#2E4839] mb-1">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98300 00000"
                className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#2E4839] mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Kolkata"
                className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#2E4839] mb-1">
              Optional Email (Reference)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="coach@example.com"
              className="w-full px-3 py-2 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg disabled:opacity-60"
          >
            {submitting
              ? 'Creating Coach Admin...'
              : language === 'bn'
                ? 'কোচ অ্যাডমিন তৈরি করুন'
                : 'Create Coach Admin'}
          </button>
        </form>

        {/* Coach Admin Directory */}
        <div className="lg:col-span-7 bg-white border border-[#E2EAE4] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2EAE4] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0B3B24]">
                {language === 'bn'
                  ? `কোচ অ্যাডমিন তালিকা (${coaches.length})`
                  : `Active Coach Admins (${coaches.length})`}
              </h3>
              <p className="text-[11px] text-[#4A6355]">
                Reset passwords, suspend access, or remove Coach Admin accounts anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={loadCoaches}
              className="p-2 text-[#4A6355] hover:text-[#0B3B24] border border-[#E2EAE4] rounded-lg"
              title="Refresh list"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F8F5] border-b border-[#E2EAE4] text-xs font-semibold text-[#3D5748]">
                  <th className="py-3 px-4">Coach User ID</th>
                  <th className="py-3 px-4">Name & City</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EE] text-sm">
                {coaches.map((c) => (
                  <tr key={c.id} className="hover:bg-[#FAFDFB]">
                    <td className="py-3.5 px-4 font-mono text-xs font-bold text-[#0B3B24] whitespace-nowrap">
                      {c.coachUserId}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <div className="font-semibold text-[#0B3B24]">{c.fullName}</div>
                      <div className="text-[#4A6355]">
                        {c.city} {c.phone ? `· ${c.phone}` : ''}
                      </div>
                      {c.email && <div className="text-[#5F7A6A] font-mono">{c.email}</div>}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusLabel status={c.status.toUpperCase()} />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => {
                          setResetTarget(c);
                          setNewPassword('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0B3B24] border border-[#D4E0D8] hover:border-[#0B3B24] rounded-md"
                      >
                        <KeyRound className="w-3 h-3" /> Reset Pass
                      </button>
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleToggleStatus(c)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md border ${
                          c.status === 'active'
                            ? 'text-[#B45309] border-[#FDE68A] hover:bg-[#FFFBEB]'
                            : 'text-[#15803D] border-[#BBF7D0] hover:bg-[#F0FDF4]'
                        }`}
                      >
                        {c.status === 'active' ? 'Suspend' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleDeleteCoach(c)}
                        className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md align-middle"
                        title="Delete Coach Admin"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {!loading && coaches.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-xs text-[#4A6355]">
                      {language === 'bn'
                        ? 'এখনো কোনো কোচ অ্যাডমিন তৈরি করা হয়নি। বাম পাশের ফর্ম ব্যবহার করে প্রথম কোচ অ্যাডমিন তৈরি করুন।'
                        : 'No Coach Admins created yet. Use the form on the left to set a Coach User ID and Password.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleResetPassword}
            className="bg-white border border-[#DCE6DF] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B3B24]">
                Reset Password · {resetTarget.coachUserId}
              </h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="text-[#4A6355] hover:text-[#0B3B24]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#4A6355]">
              Set a new login password for <strong>{resetTarget.fullName}</strong>.
            </p>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#2E4839]">New Password *</label>
                <button
                  type="button"
                  onClick={() => setNewPassword(generateSecurePassword())}
                  className="text-[11px] font-semibold text-[#15803D] hover:underline"
                >
                  Generate
                </button>
              </div>
              <input
                type="text"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3 py-2 text-sm font-mono border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 text-xs text-[#4A6355]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === resetTarget.id}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg"
              >
                Update Password
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
