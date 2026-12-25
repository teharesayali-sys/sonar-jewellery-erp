import React, { useEffect, useState } from 'react';
import { api, AdminShopDetailsDTO, AdminUserDTO } from '../../services/api';
import {
  X,
  Building2,
  UserCheck,
  Users,
  ShieldCheck,
  Clock,
  Activity,
  ExternalLink,
  CheckCircle2,
  AlertOctagon,
  Hourglass,
  MapPin,
  Phone,
  Mail,
  KeyRound,
  Package,
  Receipt,
  CalendarClock,
  GitBranch,
  RefreshCw,
  Copy,
  Check,
} from 'lucide-react';

interface ShopDetailModalProps {
  shopId: string;
  onClose: () => void;
  onOpenStorefront: (slug: string) => void;
  onShopUpdated: () => void;
  onRequestStatusChange: (
    shopId: string,
    shopName: string,
    currentStatus: 'active' | 'suspended' | 'pending',
    nextStatus: 'active' | 'suspended' | 'pending'
  ) => void;
}

const formatDateTime = (val?: string | null) => {
  if (!val) return 'Never';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return 'Never';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatDate = (val?: string | null) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const ShopDetailModal: React.FC<ShopDetailModalProps> = ({
  shopId,
  onClose,
  onOpenStorefront,
  onShopUpdated,
  onRequestStatusChange,
}) => {
  const [details, setDetails] = useState<AdminShopDetailsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [ownerFormOpen, setOwnerFormOpen] = useState(false);
  const [ownerNameInput, setOwnerNameInput] = useState('');
  const [ownerEmailInput, setOwnerEmailInput] = useState('');
  const [ownerPhoneInput, setOwnerPhoneInput] = useState('');
  const [ownerBusy, setOwnerBusy] = useState(false);
  const [issuedSetupToken, setIssuedSetupToken] = useState<{ token: string; expiresAt: string | null } | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const loadDetails = async () => {
    setLoading(true);
    setErr(null);
    try {
      const data = await api.getAdminShopDetails(shopId);
      setDetails(data);
      setOwnerNameInput(data.owner?.name || '');
      setOwnerEmailInput(data.owner?.email || data.shop.email || '');
      setOwnerPhoneInput(data.owner?.phone || data.shop.phone || '');
    } catch (e: any) {
      setErr(e?.message || 'Failed to load shop profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetails();
  }, [shopId]);

  const handleInitializeOrUpdateOwner = async (e?: React.FormEvent, onlyIssueToken = false) => {
    if (e) e.preventDefault();
    if (!details) return;
    setOwnerBusy(true);
    setErr(null);
    setMsg(null);
    setIssuedSetupToken(null);
    try {
      const res = await api.initializeShopOwner(
        details.shop.id,
        onlyIssueToken
          ? { issueResetToken: true }
          : {
              name: ownerNameInput.trim() || undefined,
              email: ownerEmailInput.trim() || undefined,
              phone: ownerPhoneInput.trim() || undefined,
              issueResetToken: true,
            }
      );
      setMsg(res.message);
      if (res.setupToken) {
        setIssuedSetupToken({ token: res.setupToken, expiresAt: res.expiresAt });
      }
      setOwnerFormOpen(false);
      await loadDetails();
      onShopUpdated();
    } catch (error: any) {
      setErr(error?.message || 'Failed to initialize shop owner account.');
    } finally {
      setOwnerBusy(false);
    }
  };

  const handleCopyToken = async () => {
    if (!issuedSetupToken?.token) return;
    try {
      await navigator.clipboard.writeText(issuedSetupToken.token);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handlePlanChange = async (newPlan: string) => {
    if (!details) return;
    try {
      setErr(null);
      await api.updateShopPlan(details.shop.id, newPlan);
      setMsg(`Subscription plan updated to ${newPlan.toUpperCase()}.`);
      await loadDetails();
      onShopUpdated();
    } catch (e: any) {
      setErr(e?.message || 'Failed to update subscription plan.');
    }
  };

  const handleToggleUserStatus = async (user: AdminUserDTO) => {
    const nextStatus = user.status === 'active' ? 'inactive' : 'active';
    try {
      setBusyUserId(user.id);
      setErr(null);
      await api.updateAdminUserStatus(user.id, nextStatus);
      setMsg(`User ${user.name} marked ${nextStatus}.`);
      await loadDetails();
      onShopUpdated();
    } catch (e: any) {
      setErr(e?.message || 'Failed to update user status.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRoleChange = async (user: AdminUserDTO, nextRole: 'manager' | 'salesperson' | 'ca') => {
    try {
      setBusyUserId(user.id);
      setErr(null);
      await api.updateAdminUserRole(user.id, nextRole);
      setMsg(`Updated ${user.name}'s role to ${nextRole}.`);
      await loadDetails();
      onShopUpdated();
    } catch (e: any) {
      setErr(e?.message || 'Failed to update user role.');
    } finally {
      setBusyUserId(null);
    }
  };

  const renderStatusBadge = (status: string) => {
    if (status === 'active') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Active
        </span>
      );
    }
    if (status === 'pending') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold uppercase bg-amber-500/15 text-amber-300 border border-amber-500/35">
          <Hourglass className="w-3.5 h-3.5" />
          Pending Activation
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold uppercase bg-rose-500/15 text-rose-300 border border-rose-500/35">
        <AlertOctagon className="w-3.5 h-3.5" />
        Suspended
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="bg-[#0B0B0D] border border-[#D4AF37]/40 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#282830] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#101014]">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold font-display text-[#FAF7F0]">
                  {details?.shop.name || 'Loading Shop Profile...'}
                </h2>
                {details?.shop.status && renderStatusBadge(details.shop.status)}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#9A948A] mt-0.5">
                <span>Shop ID: {shopId}</span>
                {details?.shop.slug && (
                  <button
                    onClick={() => onOpenStorefront(details.shop.slug)}
                    className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  >
                    <span>/store/{details.shop.slug}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              onClick={loadDetails}
              title="Reload shop details"
              className="p-2 rounded-lg bg-[#17171C] hover:bg-[#22222A] text-[#C8C2B8] border border-[#2D2D36] cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#D4AF37]' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-[#17171C] hover:bg-[#22222A] text-[#FAF7F0] border border-[#2D2D36] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-6 flex-1">
          {msg && (
            <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/35 text-emerald-200 text-xs">
              {msg}
            </div>
          )}
          {err && (
            <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/35 text-rose-200 text-xs">
              {err}
            </div>
          )}

          {loading && !details ? (
            <div className="py-16 text-center text-xs text-[#C8C2B8]">Loading tenant details...</div>
          ) : details ? (
            <>
              {/* Account & Subscription Controls */}
              <div className="bg-[#121217] border border-[#282830] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#D4AF37]">
                    Account &amp; Subscription Governance
                  </div>
                  <p className="text-xs text-[#C8C2B8]">
                    Suspending a shop revokes active tenant logins and hides its public storefront while preserving all invoices, inventory, and customer records.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <label className="text-[11px] text-[#9A948A] font-mono uppercase">Plan:</label>
                  <select
                    value={details.shop.plan}
                    onChange={(e) => handlePlanChange(e.target.value)}
                    className="bg-[#17171C] border border-[#2D2D36] rounded-lg px-2.5 py-1.5 text-xs text-[#FAF7F0] font-mono uppercase focus:outline-none focus:border-[#D4AF37]"
                  >
                    <option value="starter">Starter</option>
                    <option value="growth">Growth</option>
                    <option value="pro">Pro</option>
                    <option value="enterprise">Enterprise</option>
                  </select>

                  {details.shop.status === 'pending' && (
                    <button
                      onClick={() =>
                        onRequestStatusChange(details.shop.id, details.shop.name, 'pending', 'active')
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-semibold cursor-pointer"
                    >
                      Activate Shop Account
                    </button>
                  )}

                  {details.shop.status === 'active' && (
                    <button
                      onClick={() =>
                        onRequestStatusChange(details.shop.id, details.shop.name, 'active', 'suspended')
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/35 text-xs font-semibold cursor-pointer"
                    >
                      Suspend Shop Account
                    </button>
                  )}

                  {details.shop.status === 'suspended' && (
                    <button
                      onClick={() =>
                        onRequestStatusChange(details.shop.id, details.shop.name, 'suspended', 'active')
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-semibold cursor-pointer"
                    >
                      Reactivate Shop Account
                    </button>
                  )}
                </div>
              </div>

              {/* Usage Statistics (Aggregate counts only — private tenant records remain isolated) */}
              <div>
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#D4AF37] mb-2.5 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5" />
                  <span>Tenant Usage Statistics (Aggregate Counts)</span>
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  <div className="bg-[#121217] border border-[#282830] rounded-xl p-3">
                    <div className="text-[10px] text-[#9A948A] flex items-center gap-1">
                      <Package className="w-3 h-3 text-[#D4AF37]" />
                      Products
                    </div>
                    <div className="text-lg font-bold text-[#FAF7F0] font-display tabular-nums mt-0.5">
                      {details.usageStats.productsCount}
                    </div>
                  </div>
                  <div className="bg-[#121217] border border-[#282830] rounded-xl p-3">
                    <div className="text-[10px] text-[#9A948A] flex items-center gap-1">
                      <Receipt className="w-3 h-3 text-emerald-400" />
                      Sales Bills
                    </div>
                    <div className="text-lg font-bold text-[#FAF7F0] font-display tabular-nums mt-0.5">
                      {details.usageStats.salesCount}
                    </div>
                  </div>
                  <div className="bg-[#121217] border border-[#282830] rounded-xl p-3">
                    <div className="text-[10px] text-[#9A948A] flex items-center gap-1">
                      <CalendarClock className="w-3 h-3 text-[#E6C667]" />
                      Bookings
                    </div>
                    <div className="text-lg font-bold text-[#FAF7F0] font-display tabular-nums mt-0.5">
                      {details.usageStats.bookingsCount}
                    </div>
                  </div>
                  <div className="bg-[#121217] border border-[#282830] rounded-xl p-3">
                    <div className="text-[10px] text-[#9A948A] flex items-center gap-1">
                      <Users className="w-3 h-3 text-sky-400" />
                      Customers
                    </div>
                    <div className="text-lg font-bold text-[#FAF7F0] font-display tabular-nums mt-0.5">
                      {details.usageStats.customersCount}
                    </div>
                  </div>
                  <div className="bg-[#121217] border border-[#282830] rounded-xl p-3">
                    <div className="text-[10px] text-[#9A948A] flex items-center gap-1">
                      <UserCheck className="w-3 h-3 text-emerald-400" />
                      Employees
                    </div>
                    <div className="text-lg font-bold text-[#FAF7F0] font-display tabular-nums mt-0.5">
                      {details.usageStats.activeEmployeesCount}/{details.usageStats.employeesCount}
                    </div>
                  </div>
                  <div className="bg-[#121217] border border-[#282830] rounded-xl p-3">
                    <div className="text-[10px] text-[#9A948A] flex items-center gap-1">
                      <GitBranch className="w-3 h-3 text-[#D4AF37]" />
                      Branches
                    </div>
                    <div className="text-lg font-bold text-[#FAF7F0] font-display tabular-nums mt-0.5">
                      {details.usageStats.branchesCount}
                    </div>
                  </div>
                  <div className="bg-[#121217] border border-[#282830] rounded-xl p-3 col-span-2 sm:col-span-2 lg:col-span-1">
                    <div className="text-[10px] text-[#9A948A] flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#9A948A]" />
                      Last Activity
                    </div>
                    <div className="text-[11px] font-mono text-[#FAF7F0] mt-1">
                      {formatDateTime(details.usageStats.lastActivityAt)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Shop Info & Owner Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#121217] border border-[#282830] rounded-xl p-4 space-y-3">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5 border-b border-[#22222A] pb-2">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Shop Information</span>
                  </h3>
                  <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
                    <div>
                      <div className="text-[10px] text-[#9A948A]">Shop Name</div>
                      <div className="text-[#FAF7F0] font-semibold">{details.shop.name}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#9A948A]">Registration Date</div>
                      <div className="text-[#FAF7F0] font-mono">{formatDate(details.shop.createdAt)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#9A948A]">GSTIN</div>
                      <div className="text-[#FAF7F0] font-mono">{details.shop.gstin || 'Unregistered'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#9A948A]">PAN</div>
                      <div className="text-[#FAF7F0] font-mono">{details.shop.pan || '—'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#9A948A] flex items-center gap-1">
                        <Phone className="w-3 h-3" /> Mobile / Phone
                      </div>
                      <div className="text-[#FAF7F0] font-mono">{details.shop.phone}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#9A948A] flex items-center gap-1">
                        <Mail className="w-3 h-3" /> Shop Email
                      </div>
                      <div className="text-[#FAF7F0] break-all">{details.shop.email}</div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-[10px] text-[#9A948A] flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> Address
                      </div>
                      <div className="text-[#FAF7F0]">
                        {details.shop.address}, {details.shop.city}, {details.shop.state} — {details.shop.pincode}
                      </div>
                    </div>
                  </div>
                  {details.branches.length > 0 && (
                    <div className="pt-2 border-t border-[#22222A]">
                      <div className="text-[10px] text-[#9A948A] uppercase font-mono mb-1.5">
                        Showroom Branches ({details.branches.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {details.branches.map((b) => (
                          <span
                            key={b.id}
                            className="text-[11px] px-2 py-0.5 rounded-md bg-[#1A1A22] border border-[#2D2D36] text-[#FAF7F0]"
                          >
                            {b.name} ({b.code}){b.isMain ? ' · Main' : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-[#121217] border border-[#282830] rounded-xl p-4 space-y-3">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5 border-b border-[#22222A] pb-2">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Primary Owner Information</span>
                  </h3>
                  {details.owner ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
                        <div>
                          <div className="text-[10px] text-[#9A948A]">Owner Name</div>
                          <div className="text-[#FAF7F0] font-semibold flex items-center gap-1.5 flex-wrap">
                            <span>{details.owner.name}</span>
                            {details.owner.needsInitialClaim && (
                              <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/35">
                                Setup Pending
                              </span>
                            )}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#9A948A]">Account Status</div>
                          <div className="font-mono uppercase text-emerald-300">{details.owner.status}</div>
                        </div>
                        <div className="col-span-2">
                          <div className="text-[10px] text-[#9A948A]">Owner Email</div>
                          <div className="text-[#FAF7F0] break-all">{details.owner.email}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#9A948A]">Mobile Number</div>
                          <div className="text-[#FAF7F0] font-mono">{details.owner.phone}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#9A948A] flex items-center gap-1">
                            <KeyRound className="w-3 h-3" /> MFA Protection
                          </div>
                          <div className="text-[#FAF7F0] font-mono">
                            {details.owner.mfaEnabled ? 'TOTP Enabled' : 'Not Enabled'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#9A948A]">Last Login</div>
                          <div className="text-[#FAF7F0] font-mono text-[11px]">
                            {formatDateTime(details.owner.lastLoginAt)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#9A948A]">Owner Since</div>
                          <div className="text-[#FAF7F0] font-mono text-[11px]">
                            {formatDate(details.owner.createdAt)}
                          </div>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#22222A] flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={ownerBusy}
                          onClick={() => handleInitializeOrUpdateOwner(undefined, true)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#E6C667] border border-[#D4AF37]/35 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {ownerBusy ? 'Generating...' : 'Issue 15-Min Setup / Reset Code'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setOwnerFormOpen((o) => !o)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#17171C] hover:bg-[#22222A] text-[#FAF7F0] border border-[#2D2D36] text-[11px] font-semibold cursor-pointer"
                        >
                          {ownerFormOpen ? 'Cancel Edit' : 'Update Owner Email / Info'}
                        </button>
                      </div>

                      {ownerFormOpen && (
                        <form
                          onSubmit={(e) => handleInitializeOrUpdateOwner(e, false)}
                          className="p-3 rounded-lg bg-[#0B0B0D] border border-[#282830] space-y-2 text-xs"
                        >
                          <div className="text-[10px] font-mono uppercase text-[#D4AF37]">
                            Update Owner Profile &amp; Issue Setup Code
                          </div>
                          <input
                            type="text"
                            required
                            placeholder="Owner Full Name"
                            value={ownerNameInput}
                            onChange={(e) => setOwnerNameInput(e.target.value)}
                            className="w-full bg-[#17171C] border border-[#2D2D36] rounded px-2.5 py-1.5 text-xs text-[#FAF7F0]"
                          />
                          <input
                            type="email"
                            required
                            placeholder="Owner Login / Google Email"
                            value={ownerEmailInput}
                            onChange={(e) => setOwnerEmailInput(e.target.value)}
                            className="w-full bg-[#17171C] border border-[#2D2D36] rounded px-2.5 py-1.5 text-xs text-[#FAF7F0]"
                          />
                          <input
                            type="text"
                            placeholder="Mobile Number"
                            value={ownerPhoneInput}
                            onChange={(e) => setOwnerPhoneInput(e.target.value)}
                            className="w-full bg-[#17171C] border border-[#2D2D36] rounded px-2.5 py-1.5 text-xs text-[#FAF7F0]"
                          />
                          <button
                            type="submit"
                            disabled={ownerBusy}
                            className="w-full py-1.5 rounded-lg sonar-btn-gold text-xs cursor-pointer disabled:opacity-50"
                          >
                            {ownerBusy ? 'Saving...' : 'Save Owner & Issue One-Time Code'}
                          </button>
                        </form>
                      )}
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => handleInitializeOrUpdateOwner(e, false)}
                      className="space-y-2.5 text-xs"
                    >
                      <p className="text-[#C8C2B8]">
                        No primary owner record is attached to this shop yet. Initialize one securely (no hardcoded passwords).
                      </p>
                      <input
                        type="text"
                        required
                        placeholder="Owner Full Name"
                        value={ownerNameInput}
                        onChange={(e) => setOwnerNameInput(e.target.value)}
                        className="w-full bg-[#17171C] border border-[#2D2D36] rounded px-2.5 py-1.5 text-xs text-[#FAF7F0]"
                      />
                      <input
                        type="email"
                        required
                        placeholder="Owner Email (for password or Google Sign-In)"
                        value={ownerEmailInput}
                        onChange={(e) => setOwnerEmailInput(e.target.value)}
                        className="w-full bg-[#17171C] border border-[#2D2D36] rounded px-2.5 py-1.5 text-xs text-[#FAF7F0]"
                      />
                      <input
                        type="text"
                        placeholder="Mobile Number"
                        value={ownerPhoneInput}
                        onChange={(e) => setOwnerPhoneInput(e.target.value)}
                        className="w-full bg-[#17171C] border border-[#2D2D36] rounded px-2.5 py-1.5 text-xs text-[#FAF7F0]"
                      />
                      <button
                        type="submit"
                        disabled={ownerBusy}
                        className="w-full py-2 rounded-lg sonar-btn-gold text-xs cursor-pointer disabled:opacity-50"
                      >
                        {ownerBusy ? 'Initializing...' : 'Initialize Shop Owner Account'}
                      </button>
                    </form>
                  )}

                  {issuedSetupToken && (
                    <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/40 space-y-1.5 text-[11px]">
                      <div className="font-semibold text-emerald-300">
                        Single-Use Setup / Recovery Code (shown once)
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 bg-[#050506] px-2 py-1.5 rounded font-mono text-[#FAF7F0] break-all border border-[#282830]">
                          {issuedSetupToken.token}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyToken}
                          className="p-1.5 rounded bg-[#17171C] hover:bg-[#22222A] text-[#D4AF37] border border-[#2D2D36] cursor-pointer shrink-0"
                          title="Copy setup code"
                        >
                          {copiedToken ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <p className="text-[#C8C2B8] text-[10px]">
                        Share privately with the shop owner. They can paste it under Login → Recovery → Enter Recovery Code to set their personal password.
                      </p>
                    </div>
                  )}

                  {details.supportGrants.length > 0 && (
                    <div className="pt-2 border-t border-[#22222A]">
                      <div className="text-[10px] text-[#9A948A] uppercase font-mono mb-1.5 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-sky-400" />
                        Owner Support Grants ({details.supportGrants.length})
                      </div>
                      <div className="space-y-1 max-h-24 overflow-y-auto">
                        {details.supportGrants.slice(0, 4).map((g: any) => {
                          const active = !g.revokedAt && new Date(g.expiresAt) > new Date();
                          return (
                            <div key={g.id} className="text-[11px] flex items-center justify-between text-[#C8C2B8]">
                              <span className="truncate pr-2">{g.reason}</span>
                              <span
                                className={`font-mono text-[10px] shrink-0 ${
                                  active ? 'text-sky-400' : 'text-[#9A948A]'
                                }`}
                              >
                                {g.revokedAt ? 'Revoked' : active ? 'Active' : 'Expired'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Registered Users Belonging to Shop */}
              <div className="bg-[#121217] border border-[#282830] rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-[#22222A] flex items-center justify-between">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>Registered Shop Users ({details.users.length})</span>
                  </h3>
                  <span className="text-[10px] font-mono text-[#9A948A]">
                    Credentials, password hashes &amp; MFA keys strictly excluded
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#0B0B0D] text-[#9A948A] uppercase font-mono text-[10px] border-b border-[#22222A]">
                      <tr>
                        <th className="p-3">User Name</th>
                        <th className="p-3">Email &amp; Mobile</th>
                        <th className="p-3">Assigned Role</th>
                        <th className="p-3">Status</th>
                        <th className="p-3">Last Login</th>
                        <th className="p-3 text-right">Access Control</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#22222A]">
                      {details.users.map((u) => {
                        const isOwner = u.role === 'owner';
                        const isBusy = busyUserId === u.id;
                        return (
                          <tr key={u.id} className="hover:bg-[#17171C]">
                            <td className="p-3 font-medium text-[#FAF7F0]">{u.name}</td>
                            <td className="p-3">
                              <div className="text-[#C8C2B8]">{u.email}</div>
                              <div className="text-[10px] font-mono text-[#9A948A]">{u.phone}</div>
                            </td>
                            <td className="p-3">
                              {isOwner ? (
                                <span className="px-2 py-0.5 rounded bg-[#D4AF37]/15 text-[#E6C667] border border-[#D4AF37]/30 font-mono text-[10px] uppercase">
                                  owner
                                </span>
                              ) : (
                                <select
                                  disabled={isBusy}
                                  value={u.role}
                                  onChange={(e) =>
                                    handleRoleChange(u, e.target.value as 'manager' | 'salesperson' | 'ca')
                                  }
                                  className="bg-[#17171C] border border-[#2D2D36] rounded px-2 py-1 text-[11px] font-mono uppercase text-[#FAF7F0]"
                                >
                                  <option value="manager">Manager</option>
                                  <option value="salesperson">Salesperson</option>
                                  <option value="ca">CA</option>
                                </select>
                              )}
                            </td>
                            <td className="p-3">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-mono uppercase ${
                                  u.status === 'active'
                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                    : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                }`}
                              >
                                {u.status}
                              </span>
                            </td>
                            <td className="p-3 font-mono text-[11px] text-[#C8C2B8]">
                              {formatDateTime(u.lastLoginAt)}
                            </td>
                            <td className="p-3 text-right">
                              <button
                                disabled={isBusy}
                                onClick={() => handleToggleUserStatus(u)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                  u.status === 'active'
                                    ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                    : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                }`}
                              >
                                {u.status === 'active' ? 'Deactivate' : 'Activate'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Registration History & Recent Activity */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#121217] border border-[#282830] rounded-xl p-4 space-y-2.5">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#D4AF37] border-b border-[#22222A] pb-2">
                    Registration &amp; Account Lifecycle History
                  </h3>
                  {details.registrationHistory.length === 0 ? (
                    <div className="text-xs text-[#9A948A] py-3">
                      Registered on {formatDateTime(details.shop.createdAt)} (Plan: {details.shop.plan.toUpperCase()}).
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {details.registrationHistory.map((item: any) => (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-lg bg-[#0B0B0D] border border-[#22222A] text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#D4AF37]/15 text-[#E6C667]">
                              {item.action}
                            </span>
                            <span className="text-[10px] font-mono text-[#9A948A]">
                              {formatDateTime(item.timestamp)}
                            </span>
                          </div>
                          <p className="text-[#C8C2B8] text-[11px]">{item.details}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-[#121217] border border-[#282830] rounded-xl p-4 space-y-2.5">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#D4AF37] border-b border-[#22222A] pb-2">
                    Recent Activity Timeline
                  </h3>
                  {details.recentActivity.length === 0 ? (
                    <div className="text-xs text-[#9A948A] py-3">No recent activity logged yet.</div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {details.recentActivity.map((act: any) => (
                        <div
                          key={act.id}
                          className="p-2.5 rounded-lg bg-[#0B0B0D] border border-[#22222A] text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] uppercase text-[#FAF7F0]">
                              {act.action} · <span className="text-[#9A948A]">{act.userName || 'System'}</span>
                            </span>
                            <span className="text-[10px] font-mono text-[#9A948A]">
                              {formatDateTime(act.timestamp)}
                            </span>
                          </div>
                          <p className="text-[#C8C2B8] text-[11px]">{act.details}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
