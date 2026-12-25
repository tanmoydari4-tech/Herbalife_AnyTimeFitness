import React, { useState } from 'react';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider, BOOTSTRAP_ADMIN_EMAIL } from '../firebase';
import { useApp } from '../context/AppContext';
import { getT } from '../i18n/translations';
import { getOrCreateProfile } from '../services/firestoreService';
import { apiCoachLogin, apiMemberLogin, apiMemberRegister } from '../services/portalApi';
import { LanguageSwitch } from './CommonUI';
import { ArrowLeft, AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';

export type AuthViewMode = 'login' | 'register' | 'coach' | 'forgot';

interface AuthViewProps {
  initialMode?: 'login' | 'register' | 'coach';
  onBack: () => void;
  onSuccess: (target?: 'member' | 'admin') => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  initialMode = 'login',
  onBack,
  onSuccess,
}) => {
  const { language, setLanguage, settings, refreshProfile, setLocalSession, showToast } = useApp();
  const t = getT(language);

  const [mode, setMode] = useState<AuthViewMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [coachUserId, setCoachUserId] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Kolkata');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await refreshProfile();
      const isMain =
        (cred.user.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
      showToast(language === 'bn' ? 'সফলভাবে সাইন ইন হয়েছে!' : 'Welcome to Herbalife Connect!');
      onSuccess(isMain ? 'admin' : 'member');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setLoading(true);

    try {
      // 1. COACH ADMIN LOGIN (USER ID + PASSWORD SET BY MAIN ADMIN)
      if (mode === 'coach') {
        if (!coachUserId.trim() || !password) {
          setErrorMsg(
            language === 'bn'
              ? 'অনুগ্রহ করে কোচ অ্যাডমিন ইউজার আইডি ও পাসওয়ার্ড লিখুন।'
              : 'Please enter your Coach Admin User ID and Password.',
          );
          setLoading(false);
          return;
        }
        const res = await apiCoachLogin({
          coachUserId: coachUserId.trim().toUpperCase(),
          password,
        });
        await setLocalSession({
          token: res.token,
          role: 'coach_admin',
          profile: res.profile,
          coachUserId: res.coach?.coachUserId || coachUserId.trim().toUpperCase(),
        });
        showToast(
          language === 'bn'
            ? `কোচ অ্যাডমিন (${res.coach?.coachUserId || coachUserId.trim().toUpperCase()}) লগইন সফল হয়েছে!`
            : `Signed in as Coach Admin (${res.coach?.coachUserId || coachUserId.trim().toUpperCase()}).`,
        );
        onSuccess('admin');
        return;
      }

      // 2. FORGOT PASSWORD
      if (mode === 'forgot') {
        if (!email.trim()) {
          setErrorMsg('Please enter your registered email address.');
          setLoading(false);
          return;
        }
        try {
          await sendPasswordResetEmail(auth, email.trim());
          setInfoMsg(
            language === 'bn'
              ? 'পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে।'
              : 'A password reset link has been sent to your email address.',
          );
        } catch (err) {
          const raw = err instanceof Error ? err.message : String(err);
          if (raw.includes('auth/operation-not-allowed')) {
            setInfoMsg(
              language === 'bn'
                ? 'পাসওয়ার্ড রিসেটের জন্য হেল্প ডেস্ক বা মেইন অ্যাডমিনের সাথে যোগাযোগ করুন, অথবা Google দিয়ে সাইন ইন করুন।'
                : 'For password-based portal accounts, please contact Main Admin or WhatsApp Support to reset your password, or sign in instantly with Google.',
            );
          } else {
            throw err;
          }
        }
        setLoading(false);
        return;
      }

      // 3. MEMBER REGISTRATION (EMAIL / PASSWORD)
      if (mode === 'register') {
        if (!fullName.trim() || !phone.trim() || !city.trim()) {
          setErrorMsg('Please complete Full Name, Phone Number, and City.');
          setLoading(false);
          return;
        }
        if (password.length < 6) {
          setErrorMsg('Password must be at least 6 characters.');
          setLoading(false);
          return;
        }

        try {
          const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
          await updateProfile(cred.user, { displayName: fullName.trim() });
          try {
            await sendEmailVerification(cred.user);
          } catch {
            // Ignore verification email errors
          }
          await getOrCreateProfile({
            uid: cred.user.uid,
            email: email.trim(),
            fullName: fullName.trim(),
            phone: phone.trim(),
            city: city.trim(),
            requireApproval: settings.requireMemberApproval,
          });
          await refreshProfile();
          showToast(
            language === 'bn'
              ? 'সদস্য নিবন্ধন সম্পন্ন হয়েছে!'
              : 'Member account registered successfully!',
          );
          onSuccess('member');
          return;
        } catch (fbErr) {
          const raw = fbErr instanceof Error ? fbErr.message : String(fbErr);
          if (raw.includes('auth/operation-not-allowed')) {
            // Seamless secure backend registration with scrypt password hashing
            const res = await apiMemberRegister({
              fullName: fullName.trim(),
              email: email.trim(),
              password,
              phone: phone.trim(),
              city: city.trim(),
            });
            await setLocalSession({
              token: res.token,
              role: 'member',
              profile: res.profile,
            });
            showToast(
              language === 'bn'
                ? 'সদস্য নিবন্ধন সম্পন্ন হয়েছে! স্বাগতম।'
                : 'Member account created and signed in!',
            );
            onSuccess('member');
            return;
          }
          throw fbErr;
        }
      }

      // 4. MEMBER LOGIN (EMAIL / PASSWORD)
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        await refreshProfile();
        showToast(language === 'bn' ? 'সাইন ইন সফল হয়েছে!' : 'Signed in successfully.');
        onSuccess('member');
      } catch (fbErr) {
        const raw = fbErr instanceof Error ? fbErr.message : String(fbErr);
        if (
          raw.includes('auth/operation-not-allowed') ||
          raw.includes('auth/invalid-credential') ||
          raw.includes('auth/user-not-found')
        ) {
          // Check portal backend credentials
          const res = await apiMemberLogin({
            email: email.trim(),
            password,
          });
          await setLocalSession({
            token: res.token,
            role: 'member',
            profile: res.profile,
          });
          showToast(language === 'bn' ? 'সাইন ইন সফল হয়েছে!' : 'Signed in successfully.');
          onSuccess('member');
          return;
        }
        throw fbErr;
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
        setErrorMsg('Invalid email or password. Please verify your credentials.');
      } else if (raw.includes('auth/email-already-in-use')) {
        setErrorMsg('An account with this email already exists. Please sign in instead.');
      } else {
        setErrorMsg(raw);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF8] flex flex-col">
      <div className="max-w-[1200px] w-full mx-auto px-6 py-5 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#3D5748] hover:text-[#0B3B24] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.auth.backToHome}</span>
        </button>
        <LanguageSwitch language={language} onChange={setLanguage} />
      </div>

      <div className="flex-1 flex items-center justify-center px-6 py-8">
        <div className="w-full max-w-[480px] bg-white border border-[#DCE6DF] rounded-2xl p-8">
          <div className="mb-6">
            <div className="text-xs font-semibold text-[#15803D] mb-1.5">
              {settings.platformName}
            </div>
            <h1 className="text-2xl font-bold text-[#0B3B24] tracking-tight">
              {mode === 'login'
                ? t.auth.signInTitle
                : mode === 'register'
                  ? t.auth.registerTitle
                  : mode === 'coach'
                    ? language === 'bn'
                      ? 'কোচ অ্যাডমিন লগইন'
                      : 'Coach Admin Sign In'
                    : t.auth.forgotTitle}
            </h1>
          </div>

          {/* 3-Tab Mode Selector */}
          {mode !== 'forgot' && (
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F2F7F4] border border-[#DCE6DF] rounded-xl mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className={`py-2 px-2 text-xs font-semibold rounded-lg transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-[#0B3B24] shadow-xs'
                    : 'text-[#4A6355] hover:text-[#0B3B24]'
                }`}
              >
                {language === 'bn' ? 'সদস্য লগইন' : 'Member Login'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className={`py-2 px-2 text-xs font-semibold rounded-lg transition-colors ${
                  mode === 'register'
                    ? 'bg-white text-[#0B3B24] shadow-xs'
                    : 'text-[#4A6355] hover:text-[#0B3B24]'
                }`}
              >
                {language === 'bn' ? 'নিবন্ধন' : 'Register'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('coach');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className={`py-2 px-2 text-xs font-semibold rounded-lg transition-colors ${
                  mode === 'coach'
                    ? 'bg-[#0B3B24] text-white'
                    : 'text-[#4A6355] hover:text-[#0B3B24]'
                }`}
              >
                {language === 'bn' ? 'কোচ অ্যাডমিন' : 'Coach Admin'}
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="mb-5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-2.5 text-xs text-[#991B1B] leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="mb-5 p-3.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] flex items-start gap-2.5 text-xs text-[#166534] leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {(mode === 'login' || mode === 'register') && (
            <>
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-[#0F2419] bg-white border border-[#CBD8CF] hover:bg-[#F4F8F5] rounded-lg transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                <span>{t.auth.googleBtn}</span>
              </button>

              <div className="my-5 flex items-center gap-3 text-xs text-[#6B8274]">
                <div className="flex-1 h-px bg-[#E2EAE4]" />
                <span>{t.auth.orDivider}</span>
                <div className="flex-1 h-px bg-[#E2EAE4]" />
              </div>
            </>
          )}

          {mode === 'coach' && (
            <div className="mb-5 p-3.5 rounded-lg bg-[#F4F8F5] border border-[#DCE6DF] flex items-start gap-2.5 text-xs text-[#2E4839] leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
              <span>
                {language === 'bn'
                  ? 'মেইন অ্যাডমিন কর্তৃক প্রদত্ত আপনার কোচ অ্যাডমিন ইউজার আইডি ও পাসওয়ার্ড দিয়ে লগইন করুন।'
                  : 'Sign in with the Coach User ID and Password assigned by the Main Admin.'}
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#2E4839] mb-1.5">
                    {t.auth.fullName}
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ananya Chatterjee"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#2E4839] mb-1.5">
                      {t.auth.phone}
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98300 00000"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#2E4839] mb-1.5">
                      {t.auth.city}
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Kolkata"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
                    />
                  </div>
                </div>
              </>
            )}

            {mode === 'coach' ? (
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1.5">
                  {language === 'bn' ? 'কোচ অ্যাডমিন ইউজার আইডি' : 'Coach Admin User ID'}
                </label>
                <input
                  type="text"
                  required
                  value={coachUserId}
                  onChange={(e) => setCoachUserId(e.target.value.toUpperCase())}
                  placeholder="e.g. COACH-KOL-01"
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-[#2E4839] mb-1.5">
                  {t.auth.email}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="member@example.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
                />
              </div>
            )}

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-[#2E4839]">
                    {t.auth.password}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setErrorMsg('');
                        setInfoMsg('');
                      }}
                      className="text-xs font-medium text-[#15803D] hover:underline"
                    >
                      {t.auth.forgotLink}
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D4E0D8] rounded-lg focus:outline-none focus:border-[#15803D]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#116630] rounded-lg transition-colors disabled:opacity-60"
            >
              {loading
                ? t.common.loading
                : mode === 'login'
                  ? t.auth.signInBtn
                  : mode === 'register'
                    ? t.auth.registerBtn
                    : mode === 'coach'
                      ? language === 'bn'
                        ? 'কোচ অ্যাডমিন লগইন করুন'
                        : 'Sign In to Coach Console'
                      : t.auth.resetBtn}
            </button>
          </form>

          {mode === 'register' && (
            <p className="mt-4 text-xs text-[#4A6355] leading-relaxed">{t.auth.approvalNote}</p>
          )}

          {mode === 'forgot' && (
            <div className="mt-6 pt-5 border-t border-[#EDF2EE] text-center text-xs text-[#4A6355]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className="font-semibold text-[#15803D] hover:underline"
              >
                {t.auth.backToLogin}
              </button>
            </div>
          )}

          <p className="mt-5 text-[11px] text-[#6B8274] text-center leading-relaxed">
            {t.independentNotice}
          </p>
        </div>
      </div>
    </div>
  );
};
