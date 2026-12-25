import React, { useState, useEffect, useCallback } from 'react';
import { api, ShopDTO, AdminUserDTO } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { SONAR_BRAND, SonarLogo } from '../common/SonarBrand';
import { ShopDetailModal } from './ShopDetailModal';
import {
  Building2,
  CreditCard,
  Activity,
  CheckCircle2,
  AlertOctagon,
  Hourglass,
  Sparkles,
  ExternalLink,
  Search,
  RefreshCw,
  Lock,
  DatabaseBackup,
  ShieldCheck,
  RotateCcw,
  Users,
  CalendarPlus,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
} from 'lucide-react';

interface ConfirmShopStatusState {
  shopId: string;
  shopName: string;
  currentStatus: 'active' | 'suspended' | 'pending';
  nextStatus: 'active' | 'suspended' | 'pending';
}

interface ConfirmUserStatusState {
  user: AdminUserDTO;
  nextStatus: 'active' | 'inactive';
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

export const PlatformAdminView: React.FC = () => {
  const { currentUser: currentAdmin, setActiveMode, setActiveShopSlug } = useAuth();

  // Global stats & auxiliary admin lists
  const [allShopOptions, setAllShopOptions] = useState<ShopDTO[]>([]);
  const [shops, setShops] = useState<ShopDTO[]>([]);
  const [shopsTotalCount, setShopsTotalCount] = useState(0);
  const [shopsTotalPages, setShopsTotalPages] = useState(1);

  const [users, setUsers] = useState<AdminUserDTO[]>([]);
  const [stats, setStats] = useState<any>({});
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [backups, setBackups] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'shops' | 'users' | 'backups' | 'audit'>('shops');

  // Registered Shops filters, sort & pagination
  const [shopSearch, setShopSearch] = useState('');
  const [shopStatusFilter, setShopStatusFilter] = useState<'all' | 'active' | 'pending' | 'suspended'>('all');
  const [shopPlanFilter, setShopPlanFilter] = useState<'all' | 'starter' | 'growth' | 'pro' | 'enterprise'>('all');
  const [shopSortBy, setShopSortBy] = useState<'createdAt' | 'name' | 'staffCount' | 'lastLoginAt'>('createdAt');
  const [shopSortDir, setShopSortDir] = useState<'asc' | 'desc'>('desc');
  const [shopPage, setShopPage] = useState(1);
  const [shopPageSize, setShopPageSize] = useState(10);

  // Shop Users filters & pagination
  const [userSearch, setUserSearch] = useState('');
  const [userShopFilter, setUserShopFilter] = useState('all');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [userPage, setUserPage] = useState(1);
  const [userPageSize, setUserPageSize] = useState(15);

  // Modals & confirmations
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [confirmShopStatus, setConfirmShopStatus] = useState<ConfirmShopStatusState | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [confirmUserStatus, setConfirmUserStatus] = useState<ConfirmUserStatusState | null>(null);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [modalRefreshKey, setModalRefreshKey] = useState(0);

  const fetchShopsPage = useCallback(async () => {
    const res = await api.getAdminShops({
      search: shopSearch || undefined,
      status: shopStatusFilter,
      plan: shopPlanFilter,
      sortBy: shopSortBy,
      sortDir: shopSortDir,
      page: shopPage,
      pageSize: shopPageSize,
    });
    setShops(res.shops || []);
    setShopsTotalCount(res.totalCount ?? (res.shops?.length || 0));
    setShopsTotalPages(res.totalPages || 1);
  }, [shopSearch, shopStatusFilter, shopPlanFilter, shopSortBy, shopSortDir, shopPage, shopPageSize]);

  const fetchUsersList = useCallback(async () => {
    const res = await api.getAdminUsers({
      shopId: userShopFilter,
      role: userRoleFilter,
      status: userStatusFilter,
      search: userSearch || undefined,
    });
    setUsers(res.users || []);
  }, [userShopFilter, userRoleFilter, userStatusFilter, userSearch]);

  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [allShopsRes, statsRes, logsRes, backupsRes] = await Promise.all([
        api.getAdminShops(),
        api.getAdminStats(),
        api.getAdminAuditLogs(),
        api.getAdminBackups(),
        fetchShopsPage(),
        fetchUsersList(),
      ]);
      setAllShopOptions(allShopsRes.shops || []);
      setStats(statsRes || {});
      setAuditLogs(logsRes.logs || []);
      setBackups(backupsRes.backups || []);
    } catch (err: any) {
      setActionErr(err.message || 'Failed to load platform administration data.');
    } finally {
      setLoading(false);
    }
  }, [fetchShopsPage, fetchUsersList]);

  useEffect(() => {
    fetchAdminData();
  }, [fetchAdminData]);

  const handleConfirmShopStatusChange = async () => {
    if (!confirmShopStatus) return;
    try {
      setActionErr(null);
      await api.updateShopStatus(
        confirmShopStatus.shopId,
        confirmShopStatus.nextStatus,
        statusReason.trim() || undefined
      );
      setActionMsg(
        `Updated "${confirmShopStatus.shopName}" account status to ${confirmShopStatus.nextStatus.toUpperCase()}. All shop business data remains preserved.`
      );
      setConfirmShopStatus(null);
      setStatusReason('');
      setModalRefreshKey((k) => k + 1);
      await fetchAdminData();
    } catch (err: any) {
      setActionErr(err.message || 'Failed to update shop status.');
    }
  };

  const handleUpdatePlan = async (shop: ShopDTO, newPlan: string) => {
    try {
      setActionErr(null);
      await api.updateShopPlan(shop.id, newPlan);
      setActionMsg(`Updated "${shop.name}" subscription plan to ${newPlan.toUpperCase()}.`);
      await fetchAdminData();
    } catch (err: any) {
      setActionErr(err.message || 'Failed to update subscription plan.');
    }
  };

  const handleConfirmUserStatusChange = async () => {
    if (!confirmUserStatus) return;
    try {
      setActionErr(null);
      await api.updateAdminUserStatus(confirmUserStatus.user.id, confirmUserStatus.nextStatus);
      setActionMsg(
        `Updated user "${confirmUserStatus.user.name}" (${confirmUserStatus.user.email}) status to ${confirmUserStatus.nextStatus.toUpperCase()}.`
      );
      setConfirmUserStatus(null);
      await fetchAdminData();
    } catch (err: any) {
      setActionErr(err.message || 'Failed to update user status.');
    }
  };

  const handleUserRoleChange = async (user: AdminUserDTO, nextRole: 'manager' | 'salesperson' | 'ca') => {
    try {
      setActionErr(null);
      await api.updateAdminUserRole(user.id, nextRole);
      setActionMsg(`Updated ${user.name}'s assigned role to ${nextRole.toUpperCase()}.`);
      await fetchAdminData();
    } catch (err: any) {
      setActionErr(err.message || 'Failed to update user role.');
    }
  };

  const handleCreateBackup = async () => {
    try {
      setActionErr(null);
      setActionMsg('Creating full verified backup snapshot...');
      const res = await api.createAdminBackup();
      setActionMsg(`Backup snapshot created (${res.backup?.id}). Checksum verified.`);
      await fetchAdminData();
    } catch (err: any) {
      setActionErr(err.message || 'Failed to create backup.');
    }
  };

  const handleVerifyBackup = async (backupId: string) => {
    try {
      setActionErr(null);
      const res = await api.verifyAdminBackup(backupId);
      setActionMsg(
        res.valid
          ? `Backup ${backupId} verified intact (SHA-256 checksum match).`
          : `Backup ${backupId} failed checksum verification!`
      );
    } catch (err: any) {
      setActionErr(err.message || 'Verification failed.');
    }
  };

  const handleRestoreBackup = async (backupId: string) => {
    try {
      setActionErr(null);
      const res = await api.restoreAdminBackup(backupId);
      setConfirmRestoreId(null);
      setActionMsg(`${res.message} Pre-restore safety snapshot: ${res.preRestoreBackupId}`);
      await fetchAdminData();
    } catch (err: any) {
      setActionErr(err.message || 'Failed to restore backup.');
    }
  };

  const renderShopStatusBadge = (status: string) => {
    if (status === 'active') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
          <CheckCircle2 className="w-3 h-3" />
          <span>Active</span>
        </span>
      );
    }
    if (status === 'pending') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase bg-amber-500/10 text-amber-300 border border-amber-500/30">
          <Hourglass className="w-3 h-3" />
          <span>Pending</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase bg-rose-500/10 text-rose-400 border border-rose-500/30">
        <AlertOctagon className="w-3 h-3" />
        <span>Suspended</span>
      </span>
    );
  };

  // Client pagination for Shop Users tab
  const totalUserPages = Math.max(1, Math.ceil(users.length / userPageSize));
  const safeUserPage = Math.min(userPage, totalUserPages);
  const pagedUsers = users.slice((safeUserPage - 1) * userPageSize, safeUserPage * userPageSize);

  return (
    <div className="space-y-6">
      {/* Platform Admin Banner */}
      <div className="bg-[#0B0B0D] border border-[#D4AF37]/30 rounded-2xl p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <SonarLogo variant="full" size="sm" className="border border-[#282830] shrink-0" />
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#D4AF37] font-semibold block mb-1">
                {SONAR_BRAND.name} Multi-Tenant SaaS Control Plane
              </span>
              <h1 className="text-xl sm:text-2xl font-bold font-display text-[#FAF7F0]">
                Platform Administration Workspace
              </h1>
              <p className="text-xs text-[#C8C2B8] max-w-2xl mt-1">
                Monitor registered jewellery shops, oversee tenant user accounts, verify recovery snapshots, and audit privileged actions across SONAR.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={fetchAdminData}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#17171C] hover:bg-[#22222A] text-[#FAF7F0] text-xs font-semibold cursor-pointer border border-[#2D2D36] whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#D4AF37] ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              onClick={() => setActiveMode('storefront')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl sonar-btn-gold text-xs cursor-pointer whitespace-nowrap"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>View Public Storefront</span>
            </button>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-[#22222A] flex items-center gap-2 text-[11px] text-[#C8C2B8]">
          <Lock className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
          <span>
            Strict Tenant &amp; Credential Isolation: Private shop invoices, customer PII, and user password hashes/MFA keys remain inaccessible unless explicitly authorized.
          </span>
        </div>
      </div>

      {actionMsg && (
        <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/35 text-emerald-200 text-xs flex items-center justify-between gap-2">
          <span>{actionMsg}</span>
          <button onClick={() => setActionMsg(null)} className="text-emerald-300/70 hover:text-emerald-200 cursor-pointer">
            ✕
          </button>
        </div>
      )}
      {actionErr && (
        <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/35 text-rose-200 text-xs flex items-center justify-between gap-2">
          <span>{actionErr}</span>
          <button onClick={() => setActionErr(null)} className="text-rose-300/70 hover:text-rose-200 cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Primary Platform Statistics (6 core tenant stats from PostgreSQL) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-[#0D0D10] border border-[#282830] p-4 rounded-xl">
          <div className="flex items-center justify-between text-[#C8C2B8] text-[11px] mb-1">
            <span>Total Registered Shops</span>
            <Building2 className="w-3.5 h-3.5 text-[#D4AF37]" />
          </div>
          <div className="text-2xl font-bold text-[#FAF7F0] font-display tabular-nums">
            {stats?.totalShops ?? allShopOptions.length}
          </div>
          <div className="text-[10px] text-[#9A948A] font-mono mt-1">All SaaS tenants</div>
        </div>

        <div className="bg-[#0D0D10] border border-[#282830] p-4 rounded-xl">
          <div className="flex items-center justify-between text-[#C8C2B8] text-[11px] mb-1">
            <span>Active Shops</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-400 font-display tabular-nums">
            {stats?.activeShops ?? 0}
          </div>
          <div className="text-[10px] text-[#9A948A] font-mono mt-1">Operational storefronts</div>
        </div>

        <div className="bg-[#0D0D10] border border-[#282830] p-4 rounded-xl">
          <div className="flex items-center justify-between text-[#C8C2B8] text-[11px] mb-1">
            <span>Pending Registrations</span>
            <Hourglass className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-300 font-display tabular-nums">
            {stats?.pendingRegistrations ?? 0}
          </div>
          <div className="text-[10px] text-[#9A948A] font-mono mt-1">Awaiting activation/claim</div>
        </div>

        <div className="bg-[#0D0D10] border border-[#282830] p-4 rounded-xl">
          <div className="flex items-center justify-between text-[#C8C2B8] text-[11px] mb-1">
            <span>Suspended Shops</span>
            <AlertOctagon className="w-3.5 h-3.5 text-rose-400" />
          </div>
          <div className="text-2xl font-bold text-rose-400 font-display tabular-nums">
            {stats?.suspendedShops ?? 0}
          </div>
          <div className="text-[10px] text-[#9A948A] font-mono mt-1">Data preserved safely</div>
        </div>

        <div className="bg-[#0D0D10] border border-[#282830] p-4 rounded-xl">
          <div className="flex items-center justify-between text-[#C8C2B8] text-[11px] mb-1">
            <span>Total Shop Users</span>
            <Users className="w-3.5 h-3.5 text-sky-400" />
          </div>
          <div className="text-2xl font-bold text-[#FAF7F0] font-display tabular-nums">
            {stats?.totalShopUsers ?? 0}
          </div>
          <div className="text-[10px] text-[#9A948A] font-mono mt-1">Owners, managers &amp; staff</div>
        </div>

        <div className="bg-[#0D0D10] border border-[#282830] p-4 rounded-xl">
          <div className="flex items-center justify-between text-[#C8C2B8] text-[11px] mb-1">
            <span>New This Month</span>
            <CalendarPlus className="w-3.5 h-3.5 text-[#E6C667]" />
          </div>
          <div className="text-2xl font-bold text-[#E6C667] font-display tabular-nums">
            {stats?.newRegistrationsThisMonth ?? 0}
          </div>
          <div className="text-[10px] text-[#9A948A] font-mono mt-1">Current month signups</div>
        </div>
      </div>

      {/* Secondary Aggregate Commerce Indicators */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-[#0D0D10] border border-[#282830] px-4 py-3 rounded-xl flex items-center justify-between">
          <div>
            <div className="text-[11px] text-[#9A948A]">Total Platform Catalog</div>
            <div className="text-lg font-bold text-[#FAF7F0] font-display tabular-nums">
              {stats?.totalProducts ?? 0} Items
            </div>
          </div>
          <Sparkles className="w-4 h-4 text-[#D4AF37]" />
        </div>
        <div className="bg-[#0D0D10] border border-[#282830] px-4 py-3 rounded-xl flex items-center justify-between">
          <div>
            <div className="text-[11px] text-[#9A948A]">Platform GMV ({stats?.totalSalesCount ?? 0} invoices)</div>
            <div className="text-lg font-bold text-emerald-400 font-display tabular-nums">
              ₹{(stats?.totalGMV ?? 0).toLocaleString('en-IN')}
            </div>
          </div>
          <CreditCard className="w-4 h-4 text-emerald-400" />
        </div>
        <div className="bg-[#0D0D10] border border-[#282830] px-4 py-3 rounded-xl flex items-center justify-between">
          <div>
            <div className="text-[11px] text-[#9A948A]">Store Visit Bookings</div>
            <div className="text-lg font-bold text-[#E6C667] font-display tabular-nums">
              {stats?.totalBookings ?? 0} Reservations
            </div>
          </div>
          <Activity className="w-4 h-4 text-[#E6C667]" />
        </div>
      </div>

      {/* Navigation Menu Tabs */}
      <div className="flex items-center gap-2 border-b border-[#282830] pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('shops')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === 'shops'
              ? 'bg-[#D4AF37] text-[#050506]'
              : 'text-[#C8C2B8] hover:text-[#FAF7F0] hover:bg-[#17171C]'
          }`}
        >
          Registered Shops ({stats?.totalShops ?? allShopOptions.length})
        </button>
        <button
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === 'users'
              ? 'bg-[#D4AF37] text-[#050506]'
              : 'text-[#C8C2B8] hover:text-[#FAF7F0] hover:bg-[#17171C]'
          }`}
        >
          Shop Users ({users.length})
        </button>
        <button
          onClick={() => setActiveTab('backups')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === 'backups'
              ? 'bg-[#D4AF37] text-[#050506]'
              : 'text-[#C8C2B8] hover:text-[#FAF7F0] hover:bg-[#17171C]'
          }`}
        >
          Backups &amp; Recovery ({backups.length})
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
            activeTab === 'audit'
              ? 'bg-[#D4AF37] text-[#050506]'
              : 'text-[#C8C2B8] hover:text-[#FAF7F0] hover:bg-[#17171C]'
          }`}
        >
          Privileged Audit Log ({auditLogs.length})
        </button>
      </div>

      {/* TAB 1: REGISTERED SHOPS DASHBOARD */}
      {activeTab === 'shops' && (
        <div className="space-y-4">
          {/* Search, Filtering, Sorting & Page Size Controls */}
          <div className="bg-[#0D0D10] border border-[#282830] rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#9A948A]" />
                <input
                  type="text"
                  placeholder="Search ID, shop, owner, email, mobile, city..."
                  value={shopSearch}
                  onChange={(e) => {
                    setShopSearch(e.target.value);
                    setShopPage(1);
                  }}
                  className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg pl-9 pr-3 py-1.5 text-xs text-[#FAF7F0] placeholder-[#9A948A] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <select
                value={shopStatusFilter}
                onChange={(e) => {
                  setShopStatusFilter(e.target.value as any);
                  setShopPage(1);
                }}
                className="bg-[#17171C] border border-[#2D2D36] rounded-lg px-2.5 py-1.5 text-xs text-[#FAF7F0] focus:outline-none focus:border-[#D4AF37]"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="pending">Pending</option>
                <option value="suspended">Suspended</option>
              </select>

              <select
                value={shopPlanFilter}
                onChange={(e) => {
                  setShopPlanFilter(e.target.value as any);
                  setShopPage(1);
                }}
                className="bg-[#17171C] border border-[#2D2D36] rounded-lg px-2.5 py-1.5 text-xs text-[#FAF7F0] focus:outline-none focus:border-[#D4AF37]"
              >
                <option value="all">All Plans</option>
                <option value="starter">Starter</option>
                <option value="growth">Growth</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>

              <div className="flex items-center gap-1">
                <select
                  value={shopSortBy}
                  onChange={(e) => setShopSortBy(e.target.value as any)}
                  className="bg-[#17171C] border border-[#2D2D36] rounded-lg px-2.5 py-1.5 text-xs text-[#FAF7F0] focus:outline-none focus:border-[#D4AF37]"
                >
                  <option value="createdAt">Sort: Registration Date</option>
                  <option value="name">Sort: Shop Name</option>
                  <option value="staffCount">Sort: Total Employees</option>
                  <option value="lastLoginAt">Sort: Last Login</option>
                </select>
                <button
                  onClick={() => setShopSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                  title={`Order: ${shopSortDir === 'desc' ? 'Descending' : 'Ascending'}`}
                  className="px-2 py-1.5 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#2D2D36] text-xs text-[#D4AF37] inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span className="font-mono uppercase text-[10px]">{shopSortDir}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#C8C2B8] shrink-0">
              <span>Rows:</span>
              <select
                value={shopPageSize}
                onChange={(e) => {
                  setShopPageSize(Number(e.target.value));
                  setShopPage(1);
                }}
                className="bg-[#17171C] border border-[#2D2D36] rounded-lg px-2 py-1 text-xs text-[#FAF7F0]"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>

          {/* Registered Shops Table */}
          <div className="bg-[#0D0D10] border border-[#282830] rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#070709] text-[#9A948A] uppercase font-mono text-[10px] border-b border-[#282830]">
                  <tr>
                    <th className="p-3 whitespace-nowrap">Shop ID</th>
                    <th className="p-3 whitespace-nowrap">Shop Name</th>
                    <th className="p-3 whitespace-nowrap">Owner Name</th>
                    <th className="p-3 whitespace-nowrap">Owner Email</th>
                    <th className="p-3 whitespace-nowrap">Mobile Number</th>
                    <th className="p-3 whitespace-nowrap">City &amp; State</th>
                    <th className="p-3 whitespace-nowrap">Registered</th>
                    <th className="p-3 whitespace-nowrap">Plan</th>
                    <th className="p-3 whitespace-nowrap">Status</th>
                    <th className="p-3 whitespace-nowrap">Last Login</th>
                    <th className="p-3 whitespace-nowrap">Employees</th>
                    <th className="p-3 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#22222A]">
                  {shops.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="p-8 text-center text-xs text-[#9A948A]">
                        No registered shops match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    shops.map((s) => (
                      <tr
                        key={s.id}
                        className="hover:bg-[#17171C]/70 transition-colors cursor-pointer"
                        onClick={() => setSelectedShopId(s.id)}
                      >
                        <td className="p-3 font-mono text-[11px] text-[#D4AF37] whitespace-nowrap">{s.id}</td>

                        <td className="p-3 min-w-[180px]">
                          <div className="font-bold text-[#FAF7F0] flex items-center gap-1.5">
                            <span className="hover:text-[#E6C667] transition-colors">{s.name}</span>
                            {s.hasActiveSupportGrant && (
                              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                                Support
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 text-emerald-400 font-mono text-[10px] mt-0.5">
                            <span>/store/{s.slug}</span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveShopSlug(s.slug);
                                setActiveMode('storefront');
                              }}
                              title="Open public storefront"
                              className="text-[#9A948A] hover:text-emerald-300 inline-flex items-center cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>
                        </td>

                        <td className="p-3 text-[#FAF7F0] font-medium whitespace-nowrap">
                          {s.ownerName || 'Owner'}
                        </td>

                        <td className="p-3 text-[#C8C2B8] whitespace-nowrap">{s.ownerEmail || s.email}</td>

                        <td className="p-3 font-mono text-[11px] text-[#C8C2B8] whitespace-nowrap">
                          {s.ownerPhone || s.phone}
                        </td>

                        <td className="p-3 text-[#C8C2B8] whitespace-nowrap">
                          {s.city}, {s.state}
                        </td>

                        <td className="p-3 font-mono text-[11px] text-[#C8C2B8] whitespace-nowrap">
                          {formatDate(s.createdAt)}
                        </td>

                        <td className="p-3" onClick={(e) => e.stopPropagation()}>
                          <select
                            value={s.plan}
                            onChange={(e) => handleUpdatePlan(s, e.target.value)}
                            className="bg-[#17171C] border border-[#2D2D36] rounded-md px-2 py-1 text-[10px] text-[#FAF7F0] font-mono uppercase focus:outline-none focus:border-[#D4AF37]"
                          >
                            <option value="starter">Starter</option>
                            <option value="growth">Growth</option>
                            <option value="pro">Pro</option>
                            <option value="enterprise">Enterprise</option>
                          </select>
                        </td>

                        <td className="p-3 whitespace-nowrap">{renderShopStatusBadge(s.status)}</td>

                        <td className="p-3 font-mono text-[11px] text-[#C8C2B8] whitespace-nowrap">
                          {formatDateTime(s.lastLoginAt)}
                        </td>

                        <td className="p-3 font-mono text-[11px] text-[#FAF7F0] whitespace-nowrap tabular-nums">
                          {s.staffCount ?? 0}
                          {typeof s.activeStaffCount === 'number' && (
                            <span className="text-[#9A948A]"> ({s.activeStaffCount} active)</span>
                          )}
                        </td>

                        <td className="p-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => setSelectedShopId(s.id)}
                              className="px-2.5 py-1 rounded-lg bg-[#17171C] hover:bg-[#22222A] text-[#FAF7F0] border border-[#2D2D36] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3 text-[#D4AF37]" />
                              <span>Details</span>
                            </button>
                            {s.status === 'pending' && (
                              <button
                                onClick={() =>
                                  setConfirmShopStatus({
                                    shopId: s.id,
                                    shopName: s.name,
                                    currentStatus: 'pending',
                                    nextStatus: 'active',
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-[11px] font-semibold cursor-pointer"
                              >
                                Activate
                              </button>
                            )}
                            {s.status === 'active' && (
                              <button
                                onClick={() =>
                                  setConfirmShopStatus({
                                    shopId: s.id,
                                    shopName: s.name,
                                    currentStatus: 'active',
                                    nextStatus: 'suspended',
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[11px] font-semibold cursor-pointer"
                              >
                                Suspend
                              </button>
                            )}
                            {s.status === 'suspended' && (
                              <button
                                onClick={() =>
                                  setConfirmShopStatus({
                                    shopId: s.id,
                                    shopName: s.name,
                                    currentStatus: 'suspended',
                                    nextStatus: 'active',
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-[11px] font-semibold cursor-pointer"
                              >
                                Reactivate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-[#22222A] bg-[#09090B] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#C8C2B8]">
              <span className="font-mono text-[11px]">
                Showing {shops.length} of {shopsTotalCount} registered shops (Page {shopPage} of {shopsTotalPages})
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={shopPage <= 1}
                  onClick={() => setShopPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg bg-[#17171C] border border-[#2D2D36] disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  disabled={shopPage >= shopsTotalPages}
                  onClick={() => setShopPage((p) => Math.min(shopsTotalPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg bg-[#17171C] border border-[#2D2D36] disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SHOP USER MANAGEMENT */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="bg-[#0D0D10] border border-[#282830] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#9A948A]" />
                <input
                  type="text"
                  placeholder="Search user name, email, shop ID, or role..."
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value);
                    setUserPage(1);
                  }}
                  className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg pl-9 pr-3 py-1.5 text-xs text-[#FAF7F0] placeholder-[#9A948A] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <select
                value={userShopFilter}
                onChange={(e) => {
                  setUserShopFilter(e.target.value);
                  setUserPage(1);
                }}
                className="bg-[#17171C] border border-[#2D2D36] rounded-lg px-2.5 py-1.5 text-xs text-[#FAF7F0]"
              >
                <option value="all">All Shops</option>
                {allShopOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.id})
                  </option>
                ))}
              </select>

              <select
                value={userRoleFilter}
                onChange={(e) => {
                  setUserRoleFilter(e.target.value);
                  setUserPage(1);
                }}
                className="bg-[#17171C] border border-[#2D2D36] rounded-lg px-2.5 py-1.5 text-xs text-[#FAF7F0]"
              >
                <option value="all">All Roles</option>
                <option value="owner">Owner</option>
                <option value="manager">Manager</option>
                <option value="salesperson">Salesperson</option>
                <option value="ca">CA</option>
                <option value="platform_admin">Platform Admin</option>
              </select>

              <select
                value={userStatusFilter}
                onChange={(e) => {
                  setUserStatusFilter(e.target.value as any);
                  setUserPage(1);
                }}
                className="bg-[#17171C] border border-[#2D2D36] rounded-lg px-2.5 py-1.5 text-xs text-[#FAF7F0]"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#9A948A] font-mono">
              <Lock className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Hashes &amp; MFA secrets never exposed</span>
            </div>
          </div>

          <div className="bg-[#0D0D10] border border-[#282830] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#070709] text-[#9A948A] uppercase font-mono text-[10px] border-b border-[#282830]">
                  <tr>
                    <th className="p-3">User Name</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Assigned Role</th>
                    <th className="p-3">Shop ID &amp; Name</th>
                    <th className="p-3">Account Status</th>
                    <th className="p-3">Last Login</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#22222A]">
                  {pagedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-xs text-[#9A948A]">
                        No users match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    pagedUsers.map((u) => {
                      const isSelf = u.id === currentAdmin?.id;
                      const isLockedRole = u.role === 'owner' || u.role === 'platform_admin' || u.shopId === 'platform';
                      return (
                        <tr key={u.id} className="hover:bg-[#17171C]/70 transition-colors">
                          <td className="p-3 font-medium text-[#FAF7F0] whitespace-nowrap">
                            {u.name}
                            {isSelf && (
                              <span className="ml-2 text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#D4AF37]/15 text-[#E6C667]">
                                YOU
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-[#C8C2B8] whitespace-nowrap">{u.email}</td>
                          <td className="p-3 whitespace-nowrap">
                            {isLockedRole ? (
                              <span className="px-2 py-0.5 rounded bg-[#D4AF37]/15 text-[#E6C667] border border-[#D4AF37]/30 font-mono text-[10px] uppercase">
                                {u.role}
                              </span>
                            ) : (
                              <select
                                value={u.role}
                                onChange={(e) =>
                                  handleUserRoleChange(u, e.target.value as 'manager' | 'salesperson' | 'ca')
                                }
                                className="bg-[#17171C] border border-[#2D2D36] rounded px-2 py-1 text-[10px] font-mono uppercase text-[#FAF7F0]"
                              >
                                <option value="manager">Manager</option>
                                <option value="salesperson">Salesperson</option>
                                <option value="ca">CA</option>
                              </select>
                            )}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <div className="font-mono text-[11px] text-[#D4AF37]">{u.shopId}</div>
                            <div className="text-[11px] text-[#C8C2B8]">{u.shopName || u.shopId}</div>
                          </td>
                          <td className="p-3 whitespace-nowrap">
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
                          <td className="p-3 font-mono text-[11px] text-[#C8C2B8] whitespace-nowrap">
                            {formatDateTime(u.lastLoginAt)}
                          </td>
                          <td className="p-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {u.shopId !== 'platform' && (
                                <button
                                  onClick={() => setSelectedShopId(u.shopId)}
                                  className="px-2.5 py-1 rounded-lg bg-[#17171C] hover:bg-[#22222A] text-[#FAF7F0] border border-[#2D2D36] text-[11px] cursor-pointer"
                                >
                                  View Shop
                                </button>
                              )}
                              {!isSelf && (
                                <button
                                  onClick={() =>
                                    setConfirmUserStatus({
                                      user: u,
                                      nextStatus: u.status === 'active' ? 'inactive' : 'active',
                                    })
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                    u.status === 'active'
                                      ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                      : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  }`}
                                >
                                  {u.status === 'active' ? 'Deactivate' : 'Activate'}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t border-[#22222A] bg-[#09090B] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#C8C2B8]">
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px]">
                  Showing {pagedUsers.length} of {users.length} users (Page {safeUserPage} of {totalUserPages})
                </span>
                <select
                  value={userPageSize}
                  onChange={(e) => {
                    setUserPageSize(Number(e.target.value));
                    setUserPage(1);
                  }}
                  className="bg-[#17171C] border border-[#2D2D36] rounded px-2 py-0.5 text-[11px] text-[#FAF7F0]"
                >
                  <option value={15}>15 / page</option>
                  <option value={30}>30 / page</option>
                  <option value={50}>50 / page</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  disabled={safeUserPage <= 1}
                  onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg bg-[#17171C] border border-[#2D2D36] disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  disabled={safeUserPage >= totalUserPages}
                  onClick={() => setUserPage((p) => Math.min(totalUserPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg bg-[#17171C] border border-[#2D2D36] disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: BACKUPS & RECOVERY */}
      {activeTab === 'backups' && (
        <div className="bg-[#0D0D10] border border-[#282830] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#22222A] pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#FAF7F0] flex items-center gap-2">
                <DatabaseBackup className="w-4 h-4 text-[#D4AF37]" />
                <span>Automated &amp; On-Demand Data Snapshots</span>
              </h3>
              <p className="text-xs text-[#C8C2B8]">
                SHA-256 verified full-platform snapshots with 30-day retention and automatic pre-restore safety capture.
              </p>
            </div>
            <button
              onClick={handleCreateBackup}
              className="px-4 py-2 rounded-xl sonar-btn-gold text-xs cursor-pointer"
            >
              + Create Snapshot Now
            </button>
          </div>

          <div className="space-y-2.5">
            {backups.length === 0 ? (
              <div className="text-center py-8 text-xs text-[#9A948A]">
                No snapshots created yet. Click &ldquo;Create Snapshot Now&rdquo; to take a verified backup.
              </div>
            ) : (
              backups.map((b) => (
                <div
                  key={b.id}
                  className="p-3.5 rounded-xl bg-[#121217] border border-[#282830] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#E6C667]">{b.id}</span>
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#1C1C24] text-[#FAF7F0]">
                        {b.triggerType}
                      </span>
                      <span className="text-[10px] font-mono text-emerald-400">
                        {Math.round((b.sizeBytes || 0) / 1024)} KB
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-[#9A948A]">
                      SHA-256: {String(b.checksumSha256 || '').slice(0, 24)}... · Created{' '}
                      {new Date(b.createdAt).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleVerifyBackup(b.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#17171C] hover:bg-[#22222A] text-[#FAF7F0] border border-[#2D2D36] flex items-center gap-1 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Verify</span>
                    </button>
                    {confirmRestoreId === b.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleRestoreBackup(b.id)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                        >
                          Confirm Restore
                        </button>
                        <button
                          onClick={() => setConfirmRestoreId(null)}
                          className="px-2 py-1.5 rounded-lg bg-[#17171C] text-[#C8C2B8] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmRestoreId(b.id)}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: PRIVILEGED AUDIT LOG */}
      {activeTab === 'audit' && (
        <div className="bg-[#0D0D10] border border-[#282830] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#22222A]">
            <h3 className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider font-mono">
              Platform Activity &amp; Privileged Event History
            </h3>
            <span className="text-xs text-[#9A948A] font-mono">Immutable Audit Records</span>
          </div>

          <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-lg bg-[#121217] border border-[#22222A] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#E6C667] uppercase text-[10px] px-1.5 py-0.5 rounded bg-[#D4AF37]/10 border border-[#D4AF37]/30">
                      {log.action}
                    </span>
                    <span className="font-medium text-[#FAF7F0]">{log.entityType}</span>
                    <span className="text-[#9A948A] text-[11px]">by {log.userName || 'System'}</span>
                  </div>
                  <p className="text-[#C8C2B8] text-xs mt-1">{log.details}</p>
                </div>
                <div className="text-[11px] font-mono text-[#9A948A] shrink-0">
                  {new Date(log.timestamp).toLocaleString('en-IN')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SHOP DETAILS MODAL */}
      {selectedShopId && (
        <ShopDetailModal
          key={`${selectedShopId}-${modalRefreshKey}`}
          shopId={selectedShopId}
          onClose={() => setSelectedShopId(null)}
          onOpenStorefront={(slug) => {
            setActiveShopSlug(slug);
            setActiveMode('storefront');
          }}
          onShopUpdated={fetchAdminData}
          onRequestStatusChange={(shopId, shopName, currentStatus, nextStatus) =>
            setConfirmShopStatus({ shopId, shopName, currentStatus, nextStatus })
          }
        />
      )}

      {/* CONFIRMATION DIALOG: SHOP STATUS CHANGE */}
      {confirmShopStatus && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0B0B0D] border border-[#D4AF37]/40 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold font-display text-[#FAF7F0]">
              {confirmShopStatus.nextStatus === 'suspended'
                ? 'Confirm Shop Account Suspension'
                : confirmShopStatus.currentStatus === 'pending'
                ? 'Confirm Shop Account Activation'
                : 'Confirm Shop Account Reactivation'}
            </h3>
            <p className="text-xs text-[#C8C2B8] leading-relaxed">
              {confirmShopStatus.nextStatus === 'suspended' ? (
                <>
                  Suspending <strong className="text-[#FAF7F0]">{confirmShopStatus.shopName}</strong> will immediately sign out active employees and disable dashboard &amp; public storefront access.{' '}
                  <strong className="text-emerald-300">All shop business records, invoices, products, and customers remain safely preserved.</strong>
                </>
              ) : (
                <>
                  Activating <strong className="text-[#FAF7F0]">{confirmShopStatus.shopName}</strong> will enable showroom logins, POS operations, and its public customer storefront.
                </>
              )}
            </p>
            <div>
              <label className="block text-[11px] font-mono text-[#9A948A] mb-1">
                Audit Reason (optional)
              </label>
              <input
                type="text"
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="e.g., KYC verified or billing review..."
                className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg px-3 py-2 text-xs text-[#FAF7F0] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  setConfirmShopStatus(null);
                  setStatusReason('');
                }}
                className="px-3.5 py-2 rounded-xl bg-[#17171C] hover:bg-[#22222A] text-[#C8C2B8] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmShopStatusChange}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  confirmShopStatus.nextStatus === 'suspended'
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                {confirmShopStatus.nextStatus === 'suspended'
                  ? 'Confirm Suspend'
                  : confirmShopStatus.currentStatus === 'pending'
                  ? 'Confirm Activate'
                  : 'Confirm Reactivate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG: USER STATUS CHANGE */}
      {confirmUserStatus && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0B0B0D] border border-[#D4AF37]/40 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold font-display text-[#FAF7F0]">
              {confirmUserStatus.nextStatus === 'inactive'
                ? 'Deactivate Shop User Account'
                : 'Activate Shop User Account'}
            </h3>
            <p className="text-xs text-[#C8C2B8] leading-relaxed">
              {confirmUserStatus.nextStatus === 'inactive' ? (
                <>
                  Deactivating <strong className="text-[#FAF7F0]">{confirmUserStatus.user.name}</strong> ({confirmUserStatus.user.email}) immediately revokes active sessions and prevents login until reactivated.
                </>
              ) : (
                <>
                  Reactivating <strong className="text-[#FAF7F0]">{confirmUserStatus.user.name}</strong> ({confirmUserStatus.user.email}) restores access under their assigned role ({confirmUserStatus.user.role}).
                </>
              )}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setConfirmUserStatus(null)}
                className="px-3.5 py-2 rounded-xl bg-[#17171C] hover:bg-[#22222A] text-[#C8C2B8] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmUserStatusChange}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  confirmUserStatus.nextStatus === 'inactive'
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                Confirm {confirmUserStatus.nextStatus === 'inactive' ? 'Deactivate' : 'Activate'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
