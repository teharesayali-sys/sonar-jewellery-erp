import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { SONAR_BRAND, SonarLogo } from '../common/SonarBrand';
import {
  X,
  Building2,
  User,
  ShieldCheck,
  Gem,
  Users,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  AlertCircle,
} from 'lucide-react';

export const ShopOnboardingModal: React.FC = () => {
  const {
    isOnboardingModalOpen,
    setIsOnboardingModalOpen,
    registerShop,
    googleOnboardingProfile,
    clearGoogleOnboardingProfile,
    authError,
    clearAuthError,
  } = useAuth();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Form State
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [password, setPassword] = useState('');

  const [shopName, setShopName] = useState('');
  const [shopSlug, setShopSlug] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [state, setState] = useState('Maharashtra');
  const [pincode, setPincode] = useState('400001');

  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [defaultGstPercent, setDefaultGstPercent] = useState<number>(3);
  const [selectedPlan] = useState<'starter' | 'growth' | 'pro'>('pro');

  const [selectedCategories, setSelectedCategories] = useState<string[]>([
    'gold',
    'silver',
    'diamond',
    'bridal',
  ]);

  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState<'salesperson' | 'ca' | 'manager'>('salesperson');
  const [staffPassword, setStaffPassword] = useState('');

  useEffect(() => {
    if (googleOnboardingProfile) {
      setOwnerName(googleOnboardingProfile.name || '');
      setOwnerEmail(googleOnboardingProfile.email || '');
    }
  }, [googleOnboardingProfile]);

  if (!isOnboardingModalOpen) return null;

  const handleClose = () => {
    clearAuthError();
    clearGoogleOnboardingProfile();
    setLocalError(null);
    setIsOnboardingModalOpen(false);
  };

  const handleShopNameChange = (name: string) => {
    setShopName(name);
    const autoSlug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    setShopSlug(autoSlug);
  };

  const toggleCategory = (cat: string) => {
    if (selectedCategories.includes(cat)) {
      setSelectedCategories(selectedCategories.filter((c) => c !== cat));
    } else {
      setSelectedCategories([...selectedCategories, cat]);
    }
  };

  const handleFinish = async () => {
    clearAuthError();
    setLocalError(null);
    setLoading(true);
    try {
      const staffInvites =
        staffName.trim() && staffEmail.trim() && staffPassword.trim()
          ? [
              {
                name: staffName.trim(),
                email: staffEmail.trim(),
                role: staffRole,
                password: staffPassword.trim(),
              },
            ]
          : undefined;

      await registerShop({
        shopName,
        shopSlug,
        ownerName,
        ownerEmail,
        ownerPhone,
        password,
        address,
        city,
        state,
        pincode,
        gstin,
        pan,
        defaultGstPercent,
        plan: selectedPlan,
        staffInvites,
      });
    } catch {
      // Handled in context
    } finally {
      setLoading(false);
    }
  };

  const handleNext = () => {
    setLocalError(null);
    if (step === 1) {
      if (!ownerName.trim() || !ownerEmail.trim() || !password) {
        setLocalError('Please provide owner name, email, and a strong password.');
        return;
      }
      if (password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
        setLocalError('Password must be at least 8 characters and include uppercase, lowercase, and a number.');
        return;
      }
    }
    if (step === 2 && (!shopName.trim() || !shopSlug.trim())) {
      setLocalError('Please enter shop name and choose a website slug.');
      return;
    }
    setStep(step + 1);
  };

  const displayedError = localError || authError;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#050506]/85 backdrop-blur-sm">
      <div className="bg-[#0D0D10] border border-[#282830] text-[#FAF7F0] rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden">
        {/* Wizard Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#282830] bg-[#050506]">
          <div className="flex items-center gap-3">
            <SonarLogo variant="mark" size="md" />
            <div>
              <h2 className="text-base font-bold font-display text-[#FAF7F0] flex flex-wrap items-center gap-2">
                <span>Register Your Shop on {SONAR_BRAND.name}</span>
                <span className="text-[11px] font-mono text-[#D4AF37]">
                  Step {step} of 6
                </span>
              </h2>
              <p className="text-xs text-[#C8C2B8]">
                {SONAR_BRAND.tagline}
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            aria-label="Close registration wizard"
            className="text-[#C8C2B8] hover:text-[#FAF7F0] p-1.5 rounded-lg hover:bg-[#17171C] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Indicators */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#0A0A0D] border-b border-[#22222A] flex items-center justify-between text-[11px] font-mono text-[#8A857C] overflow-x-auto gap-2">
          <span className={`whitespace-nowrap ${step >= 1 ? 'text-[#D4AF37] font-bold' : ''}`}>1. Owner</span>
          <span>·</span>
          <span className={`whitespace-nowrap ${step >= 2 ? 'text-[#D4AF37] font-bold' : ''}`}>2. Shop &amp; URL</span>
          <span>·</span>
          <span className={`whitespace-nowrap ${step >= 3 ? 'text-[#D4AF37] font-bold' : ''}`}>3. GST / Tax</span>
          <span>·</span>
          <span className={`whitespace-nowrap ${step >= 4 ? 'text-[#D4AF37] font-bold' : ''}`}>4. Stock Types</span>
          <span>·</span>
          <span className={`whitespace-nowrap ${step >= 5 ? 'text-[#D4AF37] font-bold' : ''}`}>5. Team</span>
          <span>·</span>
          <span className={`whitespace-nowrap ${step >= 6 ? 'text-[#D4AF37] font-bold' : ''}`}>6. Launch</span>
        </div>

        {displayedError && (
          <div className="mx-6 mt-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{displayedError}</span>
          </div>
        )}

        {/* Wizard Content Body */}
        <div className="p-6 max-h-[65vh] overflow-y-auto space-y-4">
          {step === 1 && (
            <div className="space-y-4">
              <div className="border-b border-stone-800 pb-2">
                <h3 className="text-sm font-semibold text-stone-200 flex items-center gap-2">
                  <User className="w-4 h-4 text-amber-400" />
                  <span>Shop Owner / Primary Admin Credentials</span>
                </h3>
                <p className="text-xs text-stone-400">
                  This person holds full administrative rights over the shop workspace.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">Owner Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Meenakshi Deshmukh"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100 placeholder-stone-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">Mobile Phone Number *</label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98200 11223"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100 placeholder-stone-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">Login Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="owner@yourjewellers.com"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100 placeholder-stone-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">Create Strong Password *</label>
                  <input
                    type="password"
                    required
                    placeholder="Min 8 chars (A-Z, a-z, 0-9)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100 placeholder-stone-500 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="border-b border-stone-800 pb-2">
                <h3 className="text-sm font-semibold text-stone-200 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-amber-400" />
                  <span>Jewellery Shop Name &amp; Public Showroom URL</span>
                </h3>
                <p className="text-xs text-stone-400">
                  Your customer storefront website will be live at this permanent web address.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-300 mb-1">
                  Shop Name (as printed on bills) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Deshmukh Heritage Jewellers"
                  value={shopName}
                  onChange={(e) => handleShopNameChange(e.target.value)}
                  className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100 placeholder-stone-500 focus:outline-none focus:border-amber-500 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-300 mb-1">
                  Public Storefront Web Address (Slug) *
                </label>
                <div className="flex items-center rounded-lg bg-stone-800 border border-stone-700 px-3 py-2 text-xs">
                  <span className="text-stone-500 font-mono">sonar.jewel/store/</span>
                  <input
                    type="text"
                    required
                    placeholder="deshmukh-jewellers"
                    value={shopSlug}
                    onChange={(e) => setShopSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                    className="flex-1 bg-transparent text-amber-400 font-mono font-bold focus:outline-none pl-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-stone-300 mb-1">Store Address</label>
                  <input
                    type="text"
                    placeholder="Shop No. 4, Jewellers Market Road"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">State</label>
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">Pincode</label>
                  <input
                    type="text"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="border-b border-stone-800 pb-2">
                <h3 className="text-sm font-semibold text-stone-200 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                  <span>GST, PAN &amp; Billing Configuration</span>
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">GSTIN (15 Digits)</label>
                  <input
                    type="text"
                    maxLength={15}
                    placeholder="27AAAAA0000A1Z5"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">PAN Number</label>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="ABCDE1234F"
                    value={pan}
                    onChange={(e) => setPan(e.target.value.toUpperCase())}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">Default GST %</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="28"
                    value={defaultGstPercent}
                    onChange={(e) => setDefaultGstPercent(Number(e.target.value) || 0)}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100 font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="border-b border-stone-800 pb-2">
                <h3 className="text-sm font-semibold text-stone-200 flex items-center gap-2">
                  <Gem className="w-4 h-4 text-amber-400" />
                  <span>Stock Categories Carried in Store</span>
                </h3>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                {[
                  { id: 'gold', label: 'Gold (24K / 22K / 18K / 14K)' },
                  { id: 'silver', label: 'Silver (925 & 999 Articles)' },
                  { id: 'diamond', label: 'Natural & Solitaire Diamonds' },
                  { id: 'platinum', label: 'Platinum 950' },
                  { id: 'bridal', label: 'Bridal Heritage Sets' },
                  { id: 'coins', label: 'Bullion Coins & Bars' },
                ].map((cat) => {
                  const active = selectedCategories.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCategory(cat.id)}
                      className={`p-3 rounded-xl text-left border transition-all cursor-pointer ${
                        active
                          ? 'bg-amber-500/10 border-amber-500 text-amber-300 font-semibold'
                          : 'bg-stone-800/80 border-stone-700 text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span>{cat.label}</span>
                        {active && <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="border-b border-stone-800 pb-2">
                <h3 className="text-sm font-semibold text-stone-200 flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-400" />
                  <span>Add Initial Team Member (Optional)</span>
                </h3>
              </div>

              <div className="p-3 bg-stone-800/60 border border-stone-700/60 rounded-xl space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-300 mb-1">Staff Member Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Rohan Kulkarni"
                      value={staffName}
                      onChange={(e) => setStaffName(e.target.value)}
                      className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-300 mb-1">Assigned Role</label>
                    <select
                      value={staffRole}
                      onChange={(e) => setStaffRole(e.target.value as any)}
                      className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100"
                    >
                      <option value="salesperson">Salesperson (POS &amp; Stock)</option>
                      <option value="manager">Manager</option>
                      <option value="ca">CA / Accountant (GST &amp; Reports)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-300 mb-1">Staff Email</label>
                    <input
                      type="email"
                      placeholder="staff@yourjewellers.com"
                      value={staffEmail}
                      onChange={(e) => setStaffEmail(e.target.value)}
                      className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-300 mb-1">Staff Initial Password</label>
                    <input
                      type="password"
                      placeholder="Min 8 chars (A-Z, a-z, 0-9)"
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      className="w-full bg-stone-800 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100"
                    />
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-stone-400 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Notice: Karigars do not log into the software. Manage them in Karigar Work.</span>
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              <div className="border-b border-stone-800 pb-2">
                <h3 className="text-sm font-semibold text-stone-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Review Shop Details &amp; Activate</span>
                </h3>
              </div>

              <div className="bg-stone-800/70 border border-stone-700 rounded-xl p-4 space-y-3 text-xs">
                <div className="flex justify-between border-b border-stone-700 pb-2">
                  <span className="text-stone-400">Jewellery Shop:</span>
                  <span className="font-bold text-amber-300">{shopName}</span>
                </div>
                <div className="flex justify-between border-b border-stone-700 pb-2">
                  <span className="text-stone-400">Online Store URL:</span>
                  <span className="font-mono text-emerald-400">sonar.jewel/store/{shopSlug}</span>
                </div>
                <div className="flex justify-between border-b border-stone-700 pb-2">
                  <span className="text-stone-400">Master Owner:</span>
                  <span className="font-medium text-stone-200">{ownerName} ({ownerEmail})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">Location:</span>
                  <span className="text-stone-300">{city}, {state}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Wizard Footer */}
        <div className="flex items-center justify-between p-5 border-t border-stone-800 bg-stone-900/80">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => {
                setLocalError(null);
                setStep(step - 1);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-semibold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          ) : (
            <div />
          )}

          {step < 6 ? (
            <button
              type="button"
              onClick={handleNext}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer"
            >
              <span>Next</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={loading}
              onClick={handleFinish}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{loading ? 'Provisioning Shop...' : 'Launch Shop Workspace'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
