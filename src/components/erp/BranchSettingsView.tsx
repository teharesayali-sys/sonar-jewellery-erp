import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { StorefrontSettings, ShopTaxSettings } from '../../types';
import {
  Building2,
  Check,
  Plus,
  Save,
  UserPlus,
  ShieldAlert,
  ShieldCheck,
  KeyRound,
  Lock,
  LifeBuoy,
  CheckCircle2,
  AlertCircle,
  Copy,
  Trash2,
} from 'lucide-react';

type SettingsTab =
  | 'profile'
  | 'online_store'
  | 'tax_hsn'
  | 'branches'
  | 'staff'
  | 'security'
  | 'support_grants'
  | 'subscription';

export const BranchSettingsView: React.FC = () => {
  const {
    currentUser,
    currentOrg,
    currentShop,
    branches,
    currentBranch,
    switchBranch,
    canEditSettings,
    refreshSession,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<SettingsTab>(canEditSettings ? 'profile' : 'security');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Shop Profile state
  const [shopName, setShopName] = useState(currentShop?.name || 'New Tehare Jewellers');
  const [gstin, setGstin] = useState(currentShop?.gstin || '');
  const [pan, setPan] = useState(currentShop?.pan || '');
  const [phone, setPhone] = useState(currentShop?.phone || '');
  const [email, setEmail] = useState(currentShop?.email || '');
  const [address, setAddress] = useState(currentShop?.address || '');
  const [city, setCity] = useState(currentShop?.city || '');
  const [stateVal, setStateVal] = useState(currentShop?.state || '');
  const [pincode, setPincode] = useState(currentShop?.pincode || '');

  // Storefront Settings state
  const [storefrontSettings, setStorefrontSettings] = useState<StorefrontSettings>({
    storeName: 'New Tehare Jewellers',
    tagline: 'Pure 22K Hallmarked Gold & Fine Jewellery',
    phone: '',
    address: '',
    openingHours: 'Mon - Sun: 10:30 AM - 8:30 PM',
    isEnabled: true,
    allowOnlineBookings: true,
    reservationDurationHours: 48,
    bookingNotice: 'Reserve online, inspect in showroom, pay and collect in person.',
    showLivePrice: true,
    allowAppointments: true,
    showWeightBreakdown: true,
    enableBudgetOptimizer: true,
    pickupPolicyNotice: 'In-store verification and collection only. No home delivery.',
  });

  // Tax Settings state
  const [taxConfig, setTaxConfig] = useState<
    ShopTaxSettings & {
      invoicePrefix?: string;
      invoiceTerms?: string;
      billingFormulas?: Record<string, { makingChargeType?: string; makingChargeValue?: number; wastagePercent?: number; hsnCode?: string }>;
    }
  >({
    isGstRegistered: true,
    gstin: '',
    pan: '',
    defaultGstPercent: 3,
    categoryGstRules: {
      gold: 3,
      silver: 3,
      diamond: 3,
      platinum: 3,
      one_gram: 5,
      imitation: 5,
      coins: 3,
    },
    billingFormulas: {
      gold: { makingChargeType: 'per_gram', makingChargeValue: 0, wastagePercent: 0, hsnCode: '7113' },
      silver: { makingChargeType: 'per_gram', makingChargeValue: 0, wastagePercent: 0, hsnCode: '7114' },
      diamond: { makingChargeType: 'percentage', makingChargeValue: 0, wastagePercent: 0, hsnCode: '7113' },
      platinum: { makingChargeType: 'per_gram', makingChargeValue: 0, wastagePercent: 0, hsnCode: '7113' },
      one_gram: { makingChargeType: 'fixed', makingChargeValue: 0, wastagePercent: 0, hsnCode: '7117' },
      imitation: { makingChargeType: 'fixed', makingChargeValue: 0, wastagePercent: 0, hsnCode: '7117' },
      coins: { makingChargeType: 'fixed', makingChargeValue: 0, wastagePercent: 0, hsnCode: '7118' },
    },
    invoicePrefix: 'INV',
    invoiceTerms: '',
    pricingType: 'tax_inclusive',
    allowNonGstSales: true,
    interStateIgst: false,
    taxNotes: '',
  });

  // Branches state
  const [showAddBranch, setShowAddBranch] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchPhone, setBranchPhone] = useState('');

  // Staff state (never pre-seeded with fake/hardcoded rows)
  const [staffList, setStaffList] = useState<any[]>([]);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffPhone, setNewStaffPhone] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<'manager' | 'salesperson' | 'ca'>('salesperson');
  const [newStaffPass, setNewStaffPass] = useState('');
  const [issuedResetInfo, setIssuedResetInfo] = useState<{
    email: string;
    resetToken: string;
    expiresAt: string;
  } | null>(null);

  // Personal Security & 2FA state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaUri, setMfaUri] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [disableMfaCode, setDisableMfaCode] = useState('');

  // Support Grants state
  const [supportGrants, setSupportGrants] = useState<any[]>([]);
  const [grantReason, setGrantReason] = useState('');
  const [grantTicketRef, setGrantTicketRef] = useState('');
  const [grantHours, setGrantHours] = useState(24);

  const loadSettingsData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const settingsRes = await api.getShopSettings(currentOrg.id);
      if (settingsRes.shop) {
        setShopName(settingsRes.shop.name || '');
        setGstin(settingsRes.shop.gstin || '');
        setPan(settingsRes.shop.pan || '');
        setPhone(settingsRes.shop.phone || '');
        setEmail(settingsRes.shop.email || '');
        setAddress(settingsRes.shop.address || '');
        setCity(settingsRes.shop.city || '');
        setStateVal(settingsRes.shop.state || '');
        setPincode(settingsRes.shop.pincode || '');
      }
      if (settingsRes.storeSettings) {
        setStorefrontSettings((prev) => ({ ...prev, ...settingsRes.storeSettings }));
      }
      if (settingsRes.taxSettings) {
        setTaxConfig((prev) => ({
          ...prev,
          ...settingsRes.taxSettings,
          categoryGstRules: {
            ...(prev.categoryGstRules || {}),
            ...(settingsRes.taxSettings.categoryGstRules || {}),
          },
          billingFormulas: {
            ...(prev.billingFormulas || {}),
            ...(settingsRes.taxSettings.billingFormulas || {}),
          },
          invoicePrefix: settingsRes.taxSettings.invoicePrefix || prev.invoicePrefix || 'INV',
          invoiceTerms: settingsRes.taxSettings.invoiceTerms || prev.invoiceTerms || '',
        }));
      }

      if (canEditSettings) {
        const [staffRes, grantsRes] = await Promise.all([
          api.getShopStaff(currentOrg.id).catch(() => ({ staff: [] })),
          api.getSupportGrants(currentOrg.id).catch(() => ({ grants: [] })),
        ]);
        setStaffList(staffRes.staff || []);
        setSupportGrants(grantsRes.grants || []);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load shop settings.');
    } finally {
      setLoading(false);
    }
  }, [currentOrg.id, canEditSettings]);

  useEffect(() => {
    loadSettingsData();
  }, [loadSettingsData]);

  const showToast = (msg: string) => {
    setErrorMsg(null);
    setSuccessMsg(msg);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await api.updateShopSettings(currentOrg.id, {
        shopUpdates: {
          name: shopName,
          gstin,
          pan,
          phone,
          email,
          address,
          city,
          state: stateVal,
          pincode,
        },
      });
      await refreshSession();
      showToast('Shop profile updated in PostgreSQL.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save shop profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStorefrontConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await api.updateShopSettings(currentOrg.id, {
        storeSettings: storefrontSettings,
      });
      showToast('Online Store settings saved successfully.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update Online Store settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTaxRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await api.updateShopSettings(currentOrg.id, {
        taxSettings: taxConfig,
      });
      showToast('Tax & GST rules updated successfully.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save tax settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchName.trim() || !branchCode.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await api.createShopBranch(currentOrg.id, {
        name: branchName.trim(),
        code: branchCode.toUpperCase().trim(),
        address: branchAddress.trim(),
        city: branchCity.trim(),
        state: stateVal || 'Maharashtra',
        pincode: pincode || '400002',
        phone: branchPhone.trim(),
      });
      setShowAddBranch(false);
      setBranchName('');
      setBranchCode('');
      setBranchAddress('');
      setBranchCity('');
      setBranchPhone('');
      await refreshSession();
      await loadSettingsData();
      showToast(`Branch "${branchName}" created successfully.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create branch.');
    } finally {
      setSaving(false);
    }
  };

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      await api.inviteShopStaff(currentOrg.id, {
        name: newStaffName.trim(),
        email: newStaffEmail.trim(),
        phone: newStaffPhone.trim(),
        role: newStaffRole,
        password: newStaffPass,
      });
      setShowInviteModal(false);
      setNewStaffName('');
      setNewStaffEmail('');
      setNewStaffPhone('');
      setNewStaffPass('');
      await loadSettingsData();
      showToast('Staff member added with PBKDF2-SHA512 credentials.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to add staff member.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStaffStatus = async (userId: string, currentStatus: string) => {
    setErrorMsg(null);
    try {
      const nextStatus = currentStatus === 'active' ? 'inactive' : 'active';
      await api.updateStaffStatus(currentOrg.id, userId, nextStatus);
      await loadSettingsData();
      showToast(`Staff account marked ${nextStatus}.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update staff status.');
    }
  };

  const handleIssueStaffReset = async (userId: string, staffEmail: string) => {
    setErrorMsg(null);
    try {
      const res = await api.issueStaffReset(currentOrg.id, userId);
      setIssuedResetInfo({
        email: staffEmail,
        resetToken: res.resetToken,
        expiresAt: res.expiresAt,
      });
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to generate recovery code.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      await refreshSession();
      showToast('Password changed successfully. Previous sessions have been revoked.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to change password.');
    } finally {
      setSaving(false);
    }
  };

  const handleStartMfaSetup = async () => {
    setErrorMsg(null);
    try {
      const res = await api.setupMfa();
      setMfaSecret(res.secret);
      setMfaUri(res.otpauthUri);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to initialize 2FA setup.');
    }
  };

  const handleEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaSecret || !mfaCode.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await api.enableMfa(mfaSecret, mfaCode.trim());
      setMfaSecret(null);
      setMfaUri(null);
      setMfaCode('');
      await refreshSession();
      showToast('Two-Factor Authentication (2FA) enabled.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Invalid 2FA verification code.');
    } finally {
      setSaving(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disableMfaCode.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await api.disableMfa(disableMfaCode.trim());
      setDisableMfaCode('');
      await refreshSession();
      showToast('Two-Factor Authentication disabled.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Invalid 2FA code.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSupportGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantReason.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await api.createSupportGrant(currentOrg.id, {
        reason: grantReason.trim(),
        ticketRef: grantTicketRef.trim(),
        durationHours: grantHours,
      });
      setGrantReason('');
      setGrantTicketRef('');
      await loadSettingsData();
      showToast('Temporary Platform Support access authorized.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create support grant.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeGrant = async (grantId: string) => {
    setErrorMsg(null);
    try {
      await api.revokeSupportGrant(currentOrg.id, grantId);
      await loadSettingsData();
      showToast('Support access grant revoked immediately.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to revoke support grant.');
    }
  };

  const PLANS = [
    {
      id: 'starter',
      name: 'Starter Edition',
      price: '₹2,999/mo',
      desc: 'For independent jewellery shops.',
      features: ['Single Store Sales & Billing', 'Daily Metal Rate Board', 'Customer Register', 'GST Invoices'],
    },
    {
      id: 'growth',
      name: 'Growth Edition',
      price: '₹7,999/mo',
      desc: 'For showrooms with karigar & exchange operations.',
      features: ['Up to 2 Branches', 'Karigar Work & Metal Issue', 'Old Gold Exchange', 'Stock Reports'],
    },
    {
      id: 'pro',
      name: 'SONAR Pro',
      price: '₹14,999/mo',
      desc: 'Complete Shop OS + Online Storefront + AI Helper.',
      features: [
        'All Jewellery Categories',
        'Online Storefront (Book Online, Pay & Collect In-Shop)',
        'Karigar WhatsApp Slips',
        'GSTR-1 / 3B & Tally CSV',
        'AI Helper Insights',
      ],
    },
    {
      id: 'enterprise',
      name: 'Enterprise Multi-Store',
      price: '₹29,999/mo',
      desc: 'For regional jewellery chains.',
      features: ['Unlimited Branches', 'Multi-Staff RBAC + 2FA', 'Automated Backups', 'Priority Support'],
    },
  ];

  const activePlan = currentShop?.plan || currentOrg.plan || 'pro';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-stone-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-display text-stone-900 tracking-tight">
            Shop Settings &amp; Security
          </h1>
          <p className="text-xs text-stone-500">
            Manage {shopName || 'New Tehare Jewellers'} profile, Online Store, GST rules, staff access, and account security.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-stone-200 pb-2 text-xs font-semibold overflow-x-auto">
        {canEditSettings && (
          <>
            <button
              onClick={() => setActiveTab('profile')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'profile' ? 'bg-amber-600 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              Shop Profile
            </button>
            <button
              onClick={() => setActiveTab('online_store')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'online_store' ? 'bg-amber-600 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              Online Store
            </button>
            <button
              onClick={() => setActiveTab('tax_hsn')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'tax_hsn' ? 'bg-amber-600 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              Tax &amp; GST Rules
            </button>
            <button
              onClick={() => setActiveTab('branches')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'branches' ? 'bg-amber-600 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              Branches ({branches.length})
            </button>
            <button
              onClick={() => setActiveTab('staff')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'staff' ? 'bg-amber-600 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              Staff Access ({staffList.length})
            </button>
            <button
              onClick={() => setActiveTab('support_grants')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'support_grants' ? 'bg-amber-600 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              Support Grants
            </button>
          </>
        )}
        <button
          onClick={() => setActiveTab('security')}
          className={`px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap ${
            activeTab === 'security' ? 'bg-amber-600 text-white' : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          Password &amp; 2FA
        </button>
        {canEditSettings && (
          <button
            onClick={() => setActiveTab('subscription')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap ${
              activeTab === 'subscription' ? 'bg-amber-600 text-white' : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            Plan ({activePlan.toUpperCase()})
          </button>
        )}
      </div>

      {loading && activeTab !== 'security' ? (
        <div className="bg-white rounded-xl border border-stone-200 p-8 text-center text-xs text-stone-400">
          Loading settings...
        </div>
      ) : (
        <>
          {/* 1. SHOP PROFILE */}
          {activeTab === 'profile' && canEditSettings && (
            <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-xs space-y-4">
              <div className="border-b pb-3">
                <h3 className="text-sm font-bold text-stone-900 uppercase font-mono">
                  {shopName || 'New Tehare Jewellers'} — Shop Profile
                </h3>
                <p className="text-xs text-stone-500">
                  Displayed on GST invoices, estimates, and your Online Storefront.
                </p>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">Shop Name *</label>
                    <input
                      type="text"
                      required
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900 font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">Storefront URL Slug</label>
                    <input
                      type="text"
                      readOnly
                      value={currentShop?.slug || currentOrg.slug}
                      className="w-full bg-stone-100 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-700 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">GSTIN</label>
                    <input
                      type="text"
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value.toUpperCase())}
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">PAN Number</label>
                    <input
                      type="text"
                      value={pan}
                      onChange={(e) => setPan(e.target.value.toUpperCase())}
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">Shop Phone / WhatsApp *</label>
                    <input
                      type="text"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">Shop Email *</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-stone-700 font-semibold mb-1">Showroom Address *</label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">City *</label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-stone-700 font-semibold mb-1">State</label>
                      <input
                        type="text"
                        value={stateVal}
                        onChange={(e) => setStateVal(e.target.value)}
                        className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-700 font-semibold mb-1">Pincode</label>
                      <input
                        type="text"
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value)}
                        className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900 font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-amber-600 hover:bg-amber-700 disabled:bg-stone-300 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving...' : 'Save Shop Details'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 2. ONLINE STORE SETTINGS */}
          {activeTab === 'online_store' && canEditSettings && (
            <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-xs space-y-4">
              <div className="border-b pb-3">
                <h3 className="text-sm font-bold text-stone-900 uppercase font-mono">
                  Online Storefront Configuration
                </h3>
                <p className="text-xs text-stone-500">
                  Control public catalogue display, live pricing visibility, and showroom visit bookings.
                </p>
              </div>

              <form onSubmit={handleSaveStorefrontConfig} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">Public Store Title</label>
                    <input
                      type="text"
                      value={storefrontSettings.storeName}
                      onChange={(e) =>
                        setStorefrontSettings({ ...storefrontSettings, storeName: e.target.value })
                      }
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">Opening Hours</label>
                    <input
                      type="text"
                      value={storefrontSettings.openingHours}
                      onChange={(e) =>
                        setStorefrontSettings({ ...storefrontSettings, openingHours: e.target.value })
                      }
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    {
                      key: 'isEnabled',
                      title: 'Enable Public Online Storefront',
                      desc: 'Allow customers to browse your available jewellery catalogue online',
                    },
                    {
                      key: 'allowOnlineBookings',
                      title: 'Allow Showroom Visit Bookings',
                      desc: 'Customers can reserve an item online and visit your shop to pay & collect',
                    },
                    {
                      key: 'showLivePrice',
                      title: 'Show Live Prices Online',
                      desc: 'Display live price estimates based on daily metal rates',
                    },
                    {
                      key: 'showWeightBreakdown',
                      title: 'Show Net & Gross Weight',
                      desc: 'Display exact gram weights on product cards',
                    },
                    {
                      key: 'enableBudgetOptimizer',
                      title: 'Enable Budget Planner',
                      desc: 'Help customers match jewellery sets within their budget',
                    },
                    {
                      key: 'allowAppointments',
                      title: 'Enable Appointment Requests',
                      desc: 'Allow customers to book bridal or exchange consultation slots',
                    },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="p-3 bg-stone-50 rounded-lg border border-stone-200 flex items-center justify-between cursor-pointer"
                    >
                      <div className="pr-3">
                        <span className="font-semibold text-stone-900 block">{item.title}</span>
                        <span className="text-[11px] text-stone-500">{item.desc}</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean((storefrontSettings as any)[item.key])}
                        onChange={(e) =>
                          setStorefrontSettings({
                            ...storefrontSettings,
                            [item.key]: e.target.checked,
                          })
                        }
                        className="w-4 h-4 text-amber-600 rounded"
                      />
                    </label>
                  ))}
                </div>

                <div>
                  <label className="block text-stone-700 font-semibold mb-1">
                    In-Shop Collection Policy Notice
                  </label>
                  <textarea
                    rows={2}
                    value={storefrontSettings.pickupPolicyNotice || ''}
                    onChange={(e) =>
                      setStorefrontSettings({ ...storefrontSettings, pickupPolicyNotice: e.target.value })
                    }
                    className="w-full bg-stone-50 border border-stone-300 rounded-lg p-2 text-stone-900"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-amber-600 hover:bg-amber-700 disabled:bg-stone-300 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving...' : 'Save Online Store Settings'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 3. TAX & GST RULES */}
          {activeTab === 'tax_hsn' && canEditSettings && (
            <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-xs space-y-4">
              <div className="border-b pb-3">
                <h3 className="text-sm font-bold text-stone-900 uppercase font-mono">
                  Configurable Tax &amp; Category GST Rules
                </h3>
                <p className="text-xs text-stone-500">
                  Set shop-wide default GST % and per-category overrides (e.g. 3% Gold/Silver, 5% Imitation/1-Gram).
                </p>
              </div>

              <form onSubmit={handleSaveTaxRules} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="p-3 bg-stone-50 rounded-lg border border-stone-200 flex items-center justify-between cursor-pointer">
                    <span className="font-semibold text-stone-900">GST Registered Shop</span>
                    <input
                      type="checkbox"
                      checked={taxConfig.isGstRegistered}
                      onChange={(e) => setTaxConfig({ ...taxConfig, isGstRegistered: e.target.checked })}
                      className="w-4 h-4 text-amber-600 rounded"
                    />
                  </label>
                  <label className="p-3 bg-stone-50 rounded-lg border border-stone-200 flex items-center justify-between cursor-pointer">
                    <span className="font-semibold text-stone-900">Allow Estimate / Non-GST Memos</span>
                    <input
                      type="checkbox"
                      checked={taxConfig.allowNonGstSales}
                      onChange={(e) => setTaxConfig({ ...taxConfig, allowNonGstSales: e.target.checked })}
                      className="w-4 h-4 text-amber-600 rounded"
                    />
                  </label>
                  <label className="p-3 bg-stone-50 rounded-lg border border-stone-200 flex items-center justify-between cursor-pointer">
                    <span className="font-semibold text-stone-900">Inter-State IGST Mode</span>
                    <input
                      type="checkbox"
                      checked={Boolean(taxConfig.interStateIgst)}
                      onChange={(e) => setTaxConfig({ ...taxConfig, interStateIgst: e.target.checked })}
                      className="w-4 h-4 text-amber-600 rounded"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">Default Jewellery GST (%)</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={28}
                      value={taxConfig.defaultGstPercent}
                      onChange={(e) =>
                        setTaxConfig({ ...taxConfig, defaultGstPercent: Number(e.target.value) || 0 })
                      }
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 font-mono text-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">Pricing Mode</label>
                    <select
                      value={taxConfig.pricingType}
                      onChange={(e) =>
                        setTaxConfig({
                          ...taxConfig,
                          pricingType: e.target.value === 'tax_exclusive' ? 'tax_exclusive' : 'tax_inclusive',
                        })
                      }
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900"
                    >
                      <option value="tax_inclusive">Tax Inclusive (Rate + Making includes GST)</option>
                      <option value="tax_exclusive">Tax Exclusive (Add GST on top of Metal + Making)</option>
                    </select>
                  </div>
                </div>

                <div className="bg-stone-50 p-4 rounded-xl border border-stone-200 space-y-3">
                  <span className="text-[11px] font-bold uppercase font-mono text-stone-700 block">
                    Category-Level GST % Overrides
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {Object.entries(taxConfig.categoryGstRules || {}).map(([cat, pct]) => (
                      <div key={cat}>
                        <label className="block text-stone-600 capitalize mb-1">{cat.replace('_', ' ')}</label>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          max={28}
                          value={pct}
                          onChange={(e) =>
                            setTaxConfig({
                              ...taxConfig,
                              categoryGstRules: {
                                ...(taxConfig.categoryGstRules || {}),
                                [cat]: Number(e.target.value) || 0,
                              },
                            })
                          }
                          className="w-full bg-white border border-stone-300 rounded px-2 py-1 font-mono text-stone-900"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Invoice Prefix & Terms */}
                <div className="bg-stone-50 p-4 rounded-xl border border-stone-200 space-y-3">
                  <span className="text-[11px] font-bold uppercase font-mono text-stone-700 block">
                    Invoice Numbering &amp; Terms
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-stone-600 mb-1">Invoice Prefix (max 8)</label>
                      <input
                        type="text"
                        maxLength={8}
                        value={taxConfig.invoicePrefix || 'INV'}
                        onChange={(e) =>
                          setTaxConfig({
                            ...taxConfig,
                            invoicePrefix: e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8),
                          })
                        }
                        placeholder="INV"
                        className="w-full bg-white border border-stone-300 rounded px-2.5 py-1.5 font-mono uppercase text-stone-900"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-stone-600 mb-1">Printed Terms &amp; Conditions</label>
                      <textarea
                        rows={2}
                        value={taxConfig.invoiceTerms || ''}
                        onChange={(e) => setTaxConfig({ ...taxConfig, invoiceTerms: e.target.value })}
                        placeholder="Goods once sold can be exchanged per showroom policy with original invoice..."
                        className="w-full bg-white border border-stone-300 rounded px-2.5 py-1.5 text-stone-900"
                      />
                    </div>
                  </div>
                </div>

                {/* Per-Category Billing Formulas */}
                <div className="bg-stone-50 p-4 rounded-xl border border-stone-200 space-y-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase font-mono text-stone-700 block">
                      Category Billing Formulas (Defaults)
                    </span>
                    <p className="text-[11px] text-stone-500">
                      Applied automatically during POS billing when an individual product has 0 making charge or 0% wastage.
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px] border-collapse">
                      <thead>
                        <tr className="border-b border-stone-200 text-stone-600 font-mono uppercase">
                          <th className="py-1.5 pr-2">Category</th>
                          <th className="py-1.5 px-2">Making Type</th>
                          <th className="py-1.5 px-2">Default Making</th>
                          <th className="py-1.5 px-2">Default Wastage %</th>
                          <th className="py-1.5 pl-2">HSN Code</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {Object.entries(taxConfig.billingFormulas || {}).map(([cat, f]) => (
                          <tr key={cat}>
                            <td className="py-2 pr-2 font-semibold capitalize text-stone-800">
                              {cat.replace('_', ' ')}
                            </td>
                            <td className="py-2 px-2">
                              <select
                                value={f.makingChargeType || 'per_gram'}
                                onChange={(e) =>
                                  setTaxConfig({
                                    ...taxConfig,
                                    billingFormulas: {
                                      ...(taxConfig.billingFormulas || {}),
                                      [cat]: { ...f, makingChargeType: e.target.value },
                                    },
                                  })
                                }
                                className="bg-white border border-stone-300 rounded px-2 py-1 text-stone-900"
                              >
                                <option value="per_gram">Per Gram (₹/g)</option>
                                <option value="percentage">Percentage (%)</option>
                                <option value="fixed">Fixed (₹)</option>
                              </select>
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                min={0}
                                value={f.makingChargeValue ?? 0}
                                onChange={(e) =>
                                  setTaxConfig({
                                    ...taxConfig,
                                    billingFormulas: {
                                      ...(taxConfig.billingFormulas || {}),
                                      [cat]: { ...f, makingChargeValue: Number(e.target.value) || 0 },
                                    },
                                  })
                                }
                                className="w-24 bg-white border border-stone-300 rounded px-2 py-1 font-mono text-stone-900"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                max={50}
                                value={f.wastagePercent ?? 0}
                                onChange={(e) =>
                                  setTaxConfig({
                                    ...taxConfig,
                                    billingFormulas: {
                                      ...(taxConfig.billingFormulas || {}),
                                      [cat]: { ...f, wastagePercent: Number(e.target.value) || 0 },
                                    },
                                  })
                                }
                                className="w-20 bg-white border border-stone-300 rounded px-2 py-1 font-mono text-stone-900"
                              />
                            </td>
                            <td className="py-2 pl-2">
                              <input
                                type="text"
                                maxLength={8}
                                value={f.hsnCode || ''}
                                onChange={(e) =>
                                  setTaxConfig({
                                    ...taxConfig,
                                    billingFormulas: {
                                      ...(taxConfig.billingFormulas || {}),
                                      [cat]: { ...f, hsnCode: e.target.value.replace(/[^0-9]/g, '').slice(0, 8) },
                                    },
                                  })
                                }
                                className="w-20 bg-white border border-stone-300 rounded px-2 py-1 font-mono text-stone-900"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-amber-600 hover:bg-amber-700 disabled:bg-stone-300 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving...' : 'Save Tax Settings'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 4. BRANCHES */}
          {activeTab === 'branches' && canEditSettings && (
            <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-amber-600" />
                  <h3 className="text-xs font-bold text-stone-900 uppercase font-mono tracking-wider">
                    Showroom Branches ({branches.length})
                  </h3>
                </div>
                <button
                  onClick={() => setShowAddBranch(true)}
                  className="px-3 py-1.5 bg-stone-900 text-stone-100 rounded text-xs font-semibold hover:bg-stone-800 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Branch</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {branches.map((b) => {
                  const isActive = currentBranch.id === b.id;
                  return (
                    <div
                      key={b.id}
                      className={`p-4 rounded-xl border transition-all ${
                        isActive
                          ? 'border-amber-400 bg-amber-50/40 shadow-xs ring-1 ring-amber-400'
                          : 'border-stone-200 bg-white hover:border-stone-300'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-bold text-stone-900">{b.name}</h4>
                            {b.isMain && (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold uppercase">
                                Main
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-stone-600 mt-1">
                            {b.address}, {b.city}
                          </div>
                          <div className="text-[11px] text-stone-500 font-mono mt-0.5">
                            Code: {b.code} · {b.phone}
                          </div>
                        </div>

                        {isActive ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-600 text-white uppercase">
                            Active
                          </span>
                        ) : (
                          <button
                            onClick={() => switchBranch(b.id)}
                            className="px-2.5 py-1 text-[11px] bg-stone-100 hover:bg-stone-200 text-stone-800 rounded font-semibold cursor-pointer"
                          >
                            Switch Here
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. STAFF & USER ACCESS CONTROL */}
          {activeTab === 'staff' && canEditSettings && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-stone-200">
                <div>
                  <h3 className="text-xs font-bold text-stone-900 uppercase font-mono tracking-wider">
                    Staff &amp; Role-Based Access Control
                  </h3>
                  <p className="text-xs text-stone-500">
                    Add showroom managers, sales persons, and your CA/accountant. Permissions are enforced server-side.
                  </p>
                </div>

                <button
                  onClick={() => setShowInviteModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs cursor-pointer shadow-xs self-start sm:self-auto"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add Team Member</span>
                </button>
              </div>

              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs flex items-center gap-2 text-amber-900">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>Karigar Security Policy:</strong> Karigars never have SONAR login accounts. Manage their job slips in Karigar Work.
                </span>
              </div>

              {issuedResetInfo && (
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-blue-950">
                      One-Time Password Recovery Code for {issuedResetInfo.email}
                    </span>
                    <button
                      onClick={() => setIssuedResetInfo(null)}
                      className="text-blue-700 hover:text-blue-900 cursor-pointer font-semibold"
                    >
                      Dismiss
                    </button>
                  </div>
                  <p className="text-[11px] text-blue-800">
                    Share this single-use code securely with the staff member (expires in 15 minutes):
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="px-3 py-1.5 bg-white border border-blue-300 rounded font-mono font-bold text-stone-900 select-all">
                      {issuedResetInfo.resetToken}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(issuedResetInfo.resetToken);
                        showToast('Recovery code copied.');
                      }}
                      className="px-2.5 py-1.5 bg-blue-700 text-white rounded font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-xl border border-stone-200 overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 text-stone-500 uppercase font-mono text-[10px] border-b border-stone-200">
                      <tr>
                        <th className="p-3">Team Member</th>
                        <th className="p-3">Email &amp; Phone</th>
                        <th className="p-3">Role</th>
                        <th className="p-3">2FA</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {staffList.map((member) => (
                        <tr key={member.id} className="hover:bg-stone-50/60">
                          <td className="p-3 font-semibold text-stone-900">{member.name}</td>
                          <td className="p-3 font-mono text-stone-600">
                            <div>{member.email}</div>
                            <div className="text-[11px] text-stone-400">{member.phone || '—'}</div>
                          </td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase border bg-stone-100 text-stone-800 border-stone-200">
                              {member.role}
                            </span>
                          </td>
                          <td className="p-3 font-mono text-[11px]">
                            {member.mfaEnabled ? (
                              <span className="text-emerald-700 font-semibold">Enabled</span>
                            ) : (
                              <span className="text-stone-400">Off</span>
                            )}
                          </td>
                          <td className="p-3 font-mono text-[11px]">
                            <span
                              className={
                                member.status === 'active'
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-rose-700 font-semibold'
                              }
                            >
                              {member.status === 'active' ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="p-3 text-right space-x-2">
                            {member.id !== currentUser.id && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleIssueStaffReset(member.id, member.email)}
                                  className="px-2 py-1 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded text-[11px] font-semibold cursor-pointer"
                                >
                                  Reset Code
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleStaffStatus(member.id, member.status)}
                                  className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                    member.status === 'active'
                                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                                  }`}
                                >
                                  {member.status === 'active' ? 'Deactivate' : 'Activate'}
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                      {staffList.length === 0 && (
                        <tr>
                          <td colSpan={6} className="p-6 text-center text-stone-400">
                            No staff records found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 6. PASSWORD & 2FA */}
          {activeTab === 'security' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-xs space-y-4">
                <div className="flex items-center gap-2 border-b pb-3">
                  <KeyRound className="w-4 h-4 text-amber-600" />
                  <h3 className="text-sm font-bold text-stone-900 uppercase font-mono">Change Password</h3>
                </div>
                <form onSubmit={handleChangePassword} className="space-y-3 text-xs">
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">Current Password *</label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">
                      New Strong Password (10+ chars, upper/lower/number/symbol) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={10}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-lg font-semibold cursor-pointer"
                  >
                    Update Password &amp; Rotate Sessions
                  </button>
                </form>
              </div>

              <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-xs space-y-4 text-xs">
                <div className="flex items-center justify-between border-b pb-3">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-amber-600" />
                    <h3 className="text-sm font-bold text-stone-900 uppercase font-mono">
                      Two-Factor Authentication (TOTP)
                    </h3>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                      currentUser.mfaEnabled
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {currentUser.mfaEnabled ? 'Enabled' : 'Not Configured'}
                  </span>
                </div>

                {currentUser.mfaEnabled ? (
                  <form onSubmit={handleDisableMfa} className="space-y-3">
                    <p className="text-stone-600">
                      Authenticator 2FA is protecting your account. Enter your 6-digit authenticator code to disable it.
                    </p>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      placeholder="6-digit code"
                      value={disableMfaCode}
                      onChange={(e) => setDisableMfaCode(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 font-mono text-stone-900"
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold cursor-pointer"
                    >
                      Disable 2FA
                    </button>
                  </form>
                ) : mfaSecret ? (
                  <form onSubmit={handleEnableMfa} className="space-y-3">
                    <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-1.5">
                      <span className="font-semibold text-stone-800 block">
                        1. Add this key to Google Authenticator / Authy:
                      </span>
                      <code className="block p-2 bg-white border border-stone-300 rounded font-mono text-xs select-all break-all">
                        {mfaSecret}
                      </code>
                      {mfaUri && (
                        <div className="text-[10px] text-stone-500 font-mono break-all">
                          URI: {mfaUri}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-stone-700 font-semibold mb-1">
                        2. Enter 6-digit verification code:
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        placeholder="000000"
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value)}
                        className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 font-mono text-stone-900"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold cursor-pointer"
                      >
                        Verify &amp; Activate 2FA
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMfaSecret(null);
                          setMfaUri(null);
                        }}
                        className="px-3 py-2 bg-stone-100 text-stone-700 rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-3">
                    <p className="text-stone-600 leading-relaxed">
                      Protect your jewellery shop account with a 6-digit authenticator code during sign-in.
                    </p>
                    <button
                      type="button"
                      onClick={handleStartMfaSetup}
                      className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Set Up 2FA Authenticator</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 7. SUPPORT GRANTS */}
          {activeTab === 'support_grants' && canEditSettings && (
            <div className="space-y-4 text-xs">
              <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-xs space-y-4">
                <div className="flex items-center gap-2 border-b pb-3">
                  <LifeBuoy className="w-4 h-4 text-amber-600" />
                  <div>
                    <h3 className="text-sm font-bold text-stone-900 uppercase font-mono">
                      Authorized Platform Support Grants
                    </h3>
                    <p className="text-xs text-stone-500">
                      SONAR Platform Admins are strictly blocked from viewing your shop records unless you grant temporary support access here.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleCreateSupportGrant} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div className="sm:col-span-2">
                    <label className="block text-stone-700 font-semibold mb-1">Support Reason *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Assist with GST ledger reconciliation"
                      value={grantReason}
                      onChange={(e) => setGrantReason(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-700 font-semibold mb-1">Duration (Hours)</label>
                    <select
                      value={grantHours}
                      onChange={(e) => setGrantHours(Number(e.target.value))}
                      className="w-full bg-stone-50 border border-stone-300 rounded-lg px-2.5 py-1.5 text-stone-900"
                    >
                      <option value={4}>4 Hours</option>
                      <option value={12}>12 Hours</option>
                      <option value={24}>24 Hours</option>
                      <option value={72}>72 Hours</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-lg font-semibold cursor-pointer"
                  >
                    Grant Support Access
                  </button>
                </form>

                <div className="divide-y divide-stone-100 border border-stone-200 rounded-lg">
                  {supportGrants.length === 0 ? (
                    <div className="p-6 text-center text-stone-400">
                      No active or past support grants. Platform Admin access to your shop is blocked.
                    </div>
                  ) : (
                    supportGrants.map((g) => {
                      const isRevoked = Boolean(g.revokedAt);
                      const isExpired = new Date(g.expiresAt).getTime() <= Date.now();
                      const isActive = !isRevoked && !isExpired;
                      return (
                        <div key={g.id} className="p-3 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-semibold text-stone-900">{g.reason}</div>
                            <div className="text-[11px] font-mono text-stone-500">
                              Expires: {new Date(g.expiresAt).toLocaleString('en-IN')}
                              {g.ticketRef ? ` · Ticket: ${g.ticketRef}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                                isActive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-stone-100 text-stone-500'
                              }`}
                            >
                              {isRevoked ? 'Revoked' : isExpired ? 'Expired' : 'Active'}
                            </span>
                            {isActive && (
                              <button
                                type="button"
                                onClick={() => handleRevokeGrant(g.id)}
                                className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Revoke</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 8. SUBSCRIPTION */}
          {activeTab === 'subscription' && canEditSettings && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {PLANS.map((plan) => {
                const isCurrent = activePlan === plan.id;
                return (
                  <div
                    key={plan.id}
                    className={`bg-white rounded-xl border p-4 shadow-xs flex flex-col justify-between ${
                      isCurrent ? 'border-amber-400 ring-1 ring-amber-400' : 'border-stone-200'
                    }`}
                  >
                    <div>
                      <h4 className="text-sm font-bold text-stone-900">{plan.name}</h4>
                      <div className="text-lg font-bold font-mono text-stone-900 my-1">{plan.price}</div>
                      <p className="text-[11px] text-stone-500 mb-3 leading-relaxed">{plan.desc}</p>
                      <div className="space-y-1.5 border-t border-stone-100 pt-3">
                        {plan.features.map((f, i) => (
                          <div key={i} className="flex items-start gap-1.5 text-[11px] text-stone-700">
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{f}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div
                      className={`mt-4 w-full py-1.5 rounded-lg text-center text-xs font-semibold ${
                        isCurrent ? 'bg-amber-600 text-white' : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {isCurrent ? 'Active Plan' : 'Managed by Platform Admin'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Invite Staff Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-stone-200 p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h4 className="text-sm font-bold text-stone-900">Add Shop Team Member</h4>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleInviteStaff} className="space-y-3 text-xs">
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded-lg p-2 text-stone-900"
                />
              </div>
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Role *</label>
                <select
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value as any)}
                  className="w-full bg-stone-50 border border-stone-300 rounded-lg p-2 text-stone-900"
                >
                  <option value="salesperson">Sales Person (Sales, Stock &amp; Customers)</option>
                  <option value="manager">Manager (Operations without Owner Settings)</option>
                  <option value="ca">CA / Accountant (Tax, Ledgers &amp; Audit Logs)</option>
                </select>
              </div>
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  value={newStaffEmail}
                  onChange={(e) => setNewStaffEmail(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded-lg p-2 text-stone-900"
                />
              </div>
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Mobile Phone</label>
                <input
                  type="tel"
                  value={newStaffPhone}
                  onChange={(e) => setNewStaffPhone(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded-lg p-2 text-stone-900"
                />
              </div>
              <div>
                <label className="block text-stone-700 font-semibold mb-1">
                  Initial Password (10+ chars, upper/lower/number/symbol) *
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={newStaffPass}
                  onChange={(e) => setNewStaffPass(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded-lg p-2 text-stone-900"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 text-stone-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Team Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Branch Modal */}
      {showAddBranch && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 border border-stone-200 text-xs">
            <h3 className="text-sm font-bold text-stone-900 uppercase font-mono tracking-wider">
              Add Showroom Branch
            </h3>
            <form onSubmit={handleAddBranch} className="space-y-3">
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Branch Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Bandra Boutique"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Branch Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="NTJ-02"
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono text-stone-900 uppercase"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={branchCity}
                    onChange={(e) => setBranchCity(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900"
                  />
                </div>
              </div>
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Address</label>
                <input
                  type="text"
                  value={branchAddress}
                  onChange={(e) => setBranchAddress(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900"
                />
              </div>
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Phone</label>
                <input
                  type="text"
                  value={branchPhone}
                  onChange={(e) => setBranchPhone(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono text-stone-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowAddBranch(false)}
                  className="px-3 py-1.5 bg-stone-100 text-stone-700 rounded hover:bg-stone-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 bg-amber-600 text-white rounded font-semibold hover:bg-amber-700 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
