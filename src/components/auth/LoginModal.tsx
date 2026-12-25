import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api, UnclaimedAccountDTO } from '../../services/api';
import { SONAR_BRAND, SonarLogo } from '../common/SonarBrand';
import {
  X,
  Lock,
  Mail,
  ShieldAlert,
  ArrowRight,
  KeyRound,
  CheckCircle2,
  ShieldCheck,
  Building2,
} from 'lucide-react';

type LoginTab = 'signin' | 'claim' | 'forgot' | 'reset';

export const LoginModal: React.FC = () => {
  const {
    isLoginModalOpen,
    setIsLoginModalOpen,
    setIsOnboardingModalOpen,
    login,
    loginWithGoogle,
    claimInitialAccess,
    completeMfa,
    mfaPending,
    authError,
    clearAuthError,
  } = useAuth();

  const [tab, setTab] = useState<LoginTab>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [unclaimedAccounts, setUnclaimedAccounts] = useState<UnclaimedAccountDTO[]>([]);
  const [bootstrapKeyRequired, setBootstrapKeyRequired] = useState(false);
  const [claimEmail, setClaimEmail] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimPasswordConfirm, setClaimPasswordConfirm] = useState('');
  const [bootstrapKey, setBootstrapKey] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isLoginModalOpen) return;
    setStatusMessage(null);
    api
      .getSetupStatus()
      .then((res) => {
        setUnclaimedAccounts(res.unclaimedAccounts || []);
        setBootstrapKeyRequired(Boolean(res.bootstrapKeyRequired));
        if ((res.unclaimedAccounts || []).length > 0 && !claimEmail) {
          setClaimEmail(res.unclaimedAccounts[0].email);
        }
      })
      .catch(() => {
        setUnclaimedAccounts([]);
        setBootstrapKeyRequired(false);
      });
  }, [isLoginModalOpen]);

  if (!isLoginModalOpen) return null;

  const handleClose = () => {
    clearAuthError();
    setStatusMessage(null);
    setIsLoginModalOpen(false);
  };

  const handleSubmitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setLoading(true);
    setStatusMessage(null);
    try {
      await login(email, password);
    } catch (err: any) {
      if (err?.payload?.needsClaim) {
        setClaimEmail(email);
        setTab('claim');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setStatusMessage(null);
    try {
      await loginWithGoogle();
    } catch {
      // Handled in context
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaCode.trim()) return;
    setLoading(true);
    try {
      await completeMfa(mfaCode.trim());
    } catch {
      // Handled in context
    } finally {
      setLoading(false);
    }
  };

  const handleClaimAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimEmail || !claimPassword) return;
    if (claimPassword !== claimPasswordConfirm) {
      setStatusMessage(null);
      clearAuthError();
      setStatusMessage('Passwords do not match. Please re-enter the same password.');
      return;
    }
    setLoading(true);
    setStatusMessage(null);
    try {
      await claimInitialAccess(claimEmail, claimPassword, bootstrapKey || undefined);
      setClaimPassword('');
      setClaimPasswordConfirm('');
      setBootstrapKey('');
    } catch {
      // Handled in context
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setLoading(true);
    clearAuthError();
    try {
      const res = await api.forgotPassword(email);
      setStatusMessage(res.message);
    } catch (err: any) {
      setStatusMessage(err.message || 'Unable to process recovery request.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetToken || !newPassword) return;
    setLoading(true);
    clearAuthError();
    try {
      const res = await api.resetPassword(resetToken, newPassword);
      setStatusMessage(res.message);
      setTab('signin');
      setResetToken('');
      setNewPassword('');
    } catch (err: any) {
      setStatusMessage(err.message || 'Invalid or expired reset token.');
    } finally {
      setLoading(false);
    }
  };

  const selectedUnclaimed = unclaimedAccounts.find((a) => a.email === claimEmail);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#050506]/85 backdrop-blur-sm">
      <div className="bg-[#0D0D10] border border-[#282830] text-[#FAF7F0] rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 max-h-[92vh]">
        {/* Left Official Brand Showcase Panel (Desktop) / Compact Brand Banner (Mobile) */}
        <div className="md:col-span-5 bg-[#000000] border-b md:border-b-0 md:border-r border-[#282830] p-5 sm:p-7 flex flex-col justify-between relative">
          <div className="flex items-center justify-between md:hidden mb-2">
            <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#D4AF37]">
              {SONAR_BRAND.positioning}
            </span>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close sign-in window"
              className="text-[#C8C2B8] hover:text-[#FAF7F0] p-2 rounded-lg hover:bg-[#17171C] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-col items-center md:items-start justify-center my-auto space-y-5">
            <div className="w-full flex justify-center md:justify-start">
              <SonarLogo variant="full" size="md" className="w-56 sm:w-64 md:w-full" />
            </div>

            <div className="hidden md:block w-full space-y-3 pt-2">
              <div className="sonar-gold-divider" />
              <p className="text-xs leading-relaxed text-[#C8C2B8]">
                Simple, secure jewellery shop operations built for Indian showrooms — billing, gold stock, karigars, CA reports, and online bookings in one workspace.
              </p>
              <div className="space-y-1.5 text-[11px] text-[#C8C2B8] pt-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>Shop-isolated data &amp; role permissions</span>
                </div>
                <div className="flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>2-step security &amp; encrypted sessions</span>
                </div>
              </div>
            </div>
          </div>

          <div className="hidden md:block pt-4 border-t border-[#1C1C22] text-[11px] text-[#9A7B3E] tracking-wide">
            {SONAR_BRAND.tagline}
          </div>
        </div>

        {/* Right Authentication & Recovery Workspace */}
        <div className="md:col-span-7 flex flex-col max-h-[92vh] overflow-y-auto">
          <div className="hidden md:flex items-center justify-between px-6 pt-5 pb-3 border-b border-[#1E1E24]">
            <div>
              <h2 className="text-base font-bold font-display text-[#FAF7F0] tracking-wide">
                {mfaPending
                  ? 'Two-Step Security Check'
                  : tab === 'claim'
                  ? 'Initial Administrator Setup'
                  : tab === 'forgot' || tab === 'reset'
                  ? 'Password Recovery'
                  : 'Sign In to Your Shop'}
              </h2>
              <p className="text-xs text-[#C8C2B8]">
                {tab === 'claim'
                  ? 'Set your personal password for first-time access'
                  : tab === 'forgot' || tab === 'reset'
                  ? 'Recover access using a single-use recovery code'
                  : 'Authorized Owner, Manager, Sales, CA & Platform access'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close sign-in window"
              className="text-[#C8C2B8] hover:text-[#FAF7F0] p-2 rounded-lg hover:bg-[#17171C] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 sm:p-6 space-y-5 flex-1">
            {authError && (
              <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{authError}</span>
              </div>
            )}

            {statusMessage && (
              <div className="p-3 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{statusMessage}</span>
              </div>
            )}

            {/* 2FA / TOTP Verification Challenge */}
            {mfaPending ? (
              <form onSubmit={handleMfaSubmit} className="space-y-4">
                <div className="p-4 rounded-xl bg-[#17171C] border border-[#D4AF37]/35 space-y-1.5">
                  <div className="flex items-center gap-2 text-[#E6C667] font-semibold text-xs">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Two-Factor Authentication Required</span>
                  </div>
                  <p className="text-xs text-[#C8C2B8]">
                    Enter the 6-digit code from your authenticator app to complete sign-in.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#FAF7F0] mb-1.5">
                    6-Digit Authenticator Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    placeholder="123456"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                    className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg px-4 py-3 text-center tracking-[0.4em] font-mono text-base text-[#FAF7F0] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading || mfaCode.length !== 6}
                  className="w-full py-2.5 px-4 rounded-xl sonar-btn-gold text-sm cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Verifying...' : 'Verify & Open Workspace'}
                </button>
              </form>
            ) : (
              <>
                {/* Mode Navigation Tabs */}
                <div className="flex items-center gap-1 bg-[#050506] p-1 rounded-xl border border-[#282830] text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      clearAuthError();
                      setTab('signin');
                    }}
                    className={`flex-1 py-2 px-2 rounded-lg font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      tab === 'signin'
                        ? 'bg-[#D4AF37] text-[#050506]'
                        : 'text-[#C8C2B8] hover:text-[#FAF7F0]'
                    }`}
                  >
                    Sign In
                  </button>
                  {unclaimedAccounts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        clearAuthError();
                        setTab('claim');
                      }}
                      className={`flex-1 py-2 px-2 rounded-lg font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        tab === 'claim'
                          ? 'bg-[#D4AF37] text-[#050506]'
                          : 'text-[#E6C667] hover:bg-[#17171C]'
                      }`}
                    >
                      Initial Setup ({unclaimedAccounts.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      clearAuthError();
                      setTab(tab === 'forgot' ? 'reset' : 'forgot');
                    }}
                    className={`flex-1 py-2 px-2 rounded-lg font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      tab === 'forgot' || tab === 'reset'
                        ? 'bg-[#D4AF37] text-[#050506]'
                        : 'text-[#C8C2B8] hover:text-[#FAF7F0]'
                    }`}
                  >
                    Recovery
                  </button>
                </div>

                {tab === 'signin' && (
                  <div className="space-y-4">
                    {unclaimedAccounts.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/40 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="font-semibold text-[#E6C667] flex items-center gap-1.5">
                            <KeyRound className="w-3.5 h-3.5 text-[#D4AF37]" />
                            <span>First-time password setup required</span>
                          </div>
                          <p className="text-[11px] text-[#C8C2B8]">
                            Existing SONAR Platform Admin and New Tehare Jewellers accounts do not have a password yet. Claim access in Initial Setup to sign in.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            clearAuthError();
                            setStatusMessage(null);
                            setTab('claim');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#E6C667] text-[#050506] font-bold text-[11px] shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          Open Initial Setup
                        </button>
                      </div>
                    )}

                    {/* Google Sign-In */}
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={loading}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#FAF7F0] hover:bg-white text-stone-900 font-semibold text-sm transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                        />
                      </svg>
                      <span>Continue with Google</span>
                    </button>

                    <div className="flex items-center gap-3 text-[11px] text-[#9A7B3E]">
                      <div className="h-px flex-1 bg-[#282830]" />
                      <span>Or sign in with email</span>
                      <div className="h-px flex-1 bg-[#282830]" />
                    </div>

                    <form onSubmit={handleSubmitLogin} className="space-y-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-[#FAF7F0] mb-1.5">
                          Email Address
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 absolute left-3 top-3 text-[#9A7B3E]" />
                          <input
                            type="email"
                            required
                            placeholder="name@jewellers.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg pl-9 pr-3 py-2.5 text-sm text-[#FAF7F0] placeholder-[#7C776E] focus:outline-none focus:border-[#D4AF37]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#FAF7F0] mb-1.5">
                          Password
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 absolute left-3 top-3 text-[#9A7B3E]" />
                          <input
                            type="password"
                            required
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg pl-9 pr-3 py-2.5 text-sm text-[#FAF7F0] placeholder-[#7C776E] focus:outline-none focus:border-[#D4AF37]"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 px-4 rounded-xl sonar-btn-gold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </form>

                    <div className="pt-1 text-[11px] text-[#C8C2B8] flex items-center gap-2">
                      <ShieldAlert className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                      <span>Karigars do not have login access. Managed in Karigar Work.</span>
                    </div>
                  </div>
                )}

                {tab === 'claim' && unclaimedAccounts.length > 0 && (
                  <form onSubmit={handleClaimAccess} className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-[#17171C] border border-[#D4AF37]/35 text-xs space-y-1">
                      <div className="font-semibold text-[#E6C667] flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>Initial Setup (One-Time Password Claim)</span>
                      </div>
                      <p className="text-[11px] text-[#C8C2B8]">
                        Set a strong personal password (min 8 chars, upper, lower, number) for an unclaimed shop or admin account. Once claimed, initial setup locks permanently.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#FAF7F0] mb-1.5">
                        Select Unclaimed Account
                      </label>
                      <select
                        value={claimEmail}
                        onChange={(e) => setClaimEmail(e.target.value)}
                        className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg px-3 py-2.5 text-sm text-[#FAF7F0] focus:outline-none focus:border-[#D4AF37]"
                      >
                        {unclaimedAccounts.map((acc) => (
                          <option key={acc.id} value={acc.email}>
                            {acc.name} — {acc.role.replace('_', ' ')} ({acc.shopName || acc.shopId}) · {acc.email}
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedUnclaimed?.role === 'platform_admin' && bootstrapKeyRequired && (
                      <div>
                        <label className="block text-xs font-semibold text-[#FAF7F0] mb-1.5">
                          Platform Bootstrap Key (Required)
                        </label>
                        <input
                          type="password"
                          required
                          placeholder="Enter SONAR_ADMIN_BOOTSTRAP_KEY"
                          value={bootstrapKey}
                          onChange={(e) => setBootstrapKey(e.target.value)}
                          className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg px-3 py-2.5 text-sm text-[#FAF7F0] placeholder-[#7C776E] focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-[#FAF7F0] mb-1.5">
                        Create Strong Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        placeholder="At least 8 chars (A-Z, a-z, 0-9)"
                        value={claimPassword}
                        onChange={(e) => setClaimPassword(e.target.value)}
                        className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg px-3 py-2.5 text-sm text-[#FAF7F0] placeholder-[#7C776E] focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#FAF7F0] mb-1.5">
                        Confirm Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        placeholder="Re-enter your password"
                        value={claimPasswordConfirm}
                        onChange={(e) => setClaimPasswordConfirm(e.target.value)}
                        className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg px-3 py-2.5 text-sm text-[#FAF7F0] placeholder-[#7C776E] focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-4 rounded-xl sonar-btn-gold text-sm cursor-pointer disabled:opacity-50"
                    >
                      {loading ? 'Securing Account...' : 'Set Password & Sign In'}
                    </button>
                  </form>
                )}

                {(tab === 'forgot' || tab === 'reset') && (
                  <div className="space-y-4">
                    <div className="flex gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setTab('forgot')}
                        className={`px-3 py-2 rounded-lg border cursor-pointer whitespace-nowrap transition-colors ${
                          tab === 'forgot'
                            ? 'bg-[#17171C] border-[#D4AF37] text-[#E6C667] font-semibold'
                            : 'border-[#282830] text-[#C8C2B8] hover:text-[#FAF7F0]'
                        }`}
                      >
                        Request Recovery
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('reset')}
                        className={`px-3 py-2 rounded-lg border cursor-pointer whitespace-nowrap transition-colors ${
                          tab === 'reset'
                            ? 'bg-[#17171C] border-[#D4AF37] text-[#E6C667] font-semibold'
                            : 'border-[#282830] text-[#C8C2B8] hover:text-[#FAF7F0]'
                        }`}
                      >
                        Enter Recovery Code
                      </button>
                    </div>

                    {tab === 'forgot' ? (
                      <form onSubmit={handleForgotPassword} className="space-y-3.5">
                        <p className="text-xs text-[#C8C2B8] leading-relaxed">
                          Enter your registered email. Shop staff can also receive a 15-minute recovery token directly from their Shop Owner in Shop Settings.
                        </p>
                        <input
                          type="email"
                          required
                          placeholder="name@jewellers.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg px-3 py-2.5 text-sm text-[#FAF7F0] placeholder-[#7C776E] focus:outline-none focus:border-[#D4AF37]"
                        />
                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full py-2.5 rounded-xl sonar-btn-gold text-sm cursor-pointer disabled:opacity-50"
                        >
                          {loading ? 'Submitting...' : 'Request Password Recovery'}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleResetPassword} className="space-y-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-[#FAF7F0] mb-1">
                            Single-Use Recovery Code
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="Paste token issued by Owner"
                            value={resetToken}
                            onChange={(e) => setResetToken(e.target.value)}
                            className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg px-3 py-2.5 text-sm font-mono text-[#FAF7F0] focus:outline-none focus:border-[#D4AF37]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#FAF7F0] mb-1">
                            New Strong Password
                          </label>
                          <input
                            type="password"
                            required
                            minLength={8}
                            placeholder="At least 8 chars (A-Z, a-z, 0-9)"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg px-3 py-2.5 text-sm text-[#FAF7F0] focus:outline-none focus:border-[#D4AF37]"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full py-2.5 rounded-xl sonar-btn-gold text-sm cursor-pointer disabled:opacity-50"
                        >
                          {loading ? 'Updating...' : 'Reset Password'}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Shop Registration Trigger */}
            <div className="pt-4 border-t border-[#1E1E24] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs text-[#C8C2B8]">Opening a new jewellery showroom?</span>
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  setIsOnboardingModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 text-xs text-[#E6C667] hover:text-[#FAF7F0] font-semibold cursor-pointer whitespace-nowrap"
              >
                <Building2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Register New Shop on SONAR</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
