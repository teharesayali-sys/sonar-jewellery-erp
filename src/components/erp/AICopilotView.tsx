import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { SONAR_BRAND, SonarLogo } from '../common/SonarBrand';
import {
  MetalDistributionBars,
  RevenueBarChart,
  ValuationTrendSvg,
} from './ai/IntelligenceCharts';
import {
  AlertCircle,
  AlertTriangle,
  ArchiveRestore,
  BarChart3,
  Bell,
  Bot,
  CheckCircle2,
  Download,
  FileText,
  Gem,
  Info,
  PackageSearch,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';

type SubTab =
  | 'overview'
  | 'inventory'
  | 'forecasting'
  | 'customers'
  | 'alerts'
  | 'assistant'
  | 'reports';

type ReportKind = 'daily' | 'weekly' | 'monthly' | 'inventory' | 'sales' | 'customer';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text?: string;
  response?: {
    answer: string;
    evidence: string;
    recommendation: string;
    confidence: string;
    aiServiceUsed?: string;
    aiFallbackReason?: string;
    supportingData?: Array<{ label: string; value: string }>;
  };
}

function formatInr(value: number | null | undefined): string {
  if (value === null || value === undefined) return 'Restricted';
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export const AICopilotView: React.FC = () => {
  const { currentOrg, currentShop, currentUser } = useAuth();
  const shopId = currentShop?.id || currentOrg?.id || 'shop_tehare';

  const [subTab, setSubTab] = useState<SubTab>('overview');
  const [intelligence, setIntelligence] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [chartWindow, setChartWindow] = useState<'14d' | '6m'>('6m');
  const [alertFilter, setAlertFilter] = useState<'active' | 'history'>('active');
  const [actingAlertKey, setActingAlertKey] = useState<string | null>(null);

  // Assistant State
  const [questionInput, setQuestionInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      response: {
        answer: `Namaste ${currentUser.name.split(' ')[0]}! Ask any question about ${currentShop?.name || 'your shop'}'s sales, gold/silver stock, slow-moving items, pending bookings, or monthly performance.`,
        evidence: 'Connected directly to your shop’s verified PostgreSQL database with strict role-based isolation.',
        recommendation: 'Tap one of the quick questions below or type your own question.',
        confidence: 'Verified Shop Records (PostgreSQL)',
      },
    },
  ]);

  // Reports State
  const [reportType, setReportType] = useState<ReportKind>('monthly');
  const [reportData, setReportData] = useState<any | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  const loadIntelligence = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getShopAiIntelligence(shopId);
      setIntelligence(res.intelligence);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load SONAR AI Intelligence.');
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadIntelligence();
  }, [loadIntelligence]);

  const loadBusinessReport = useCallback(
    async (typeToLoad: ReportKind) => {
      setLoadingReport(true);
      try {
        const res = await api.getShopAiReport(shopId, typeToLoad);
        setReportData(res.report);
      } catch (err: any) {
        setErrorMsg(err.message || 'Unable to generate business report.');
      } finally {
        setLoadingReport(false);
      }
    },
    [shopId]
  );

  useEffect(() => {
    if (subTab === 'reports' && currentUser.role !== 'salesperson') {
      loadBusinessReport(reportType);
    }
  }, [subTab, reportType, loadBusinessReport, currentUser.role]);

  const handleAlertAction = async (
    alert: any,
    action: 'dismiss' | 'review' | 'restore'
  ) => {
    setActingAlertKey(alert.alertKey);
    try {
      await api.actionShopAiAlert(shopId, alert.alertKey, {
        action,
        title: alert.title,
        category: alert.category,
        severity: alert.severity,
      });
      await loadIntelligence();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update alert status.');
    } finally {
      setActingAlertKey(null);
    }
  };

  const handleAskAssistant = async (textToAsk: string) => {
    const clean = textToAsk.trim();
    if (!clean || asking) return;
    const userMsg: ChatMessage = {
      id: `usr_${Date.now()}`,
      sender: 'user',
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    setQuestionInput('');
    setAsking(true);

    try {
      const res = await api.askShopAiAssistant(shopId, clean);
      setMessages((prev) => [
        ...prev,
        {
          id: `ast_${Date.now()}`,
          sender: 'assistant',
          response: res,
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ast_err_${Date.now()}`,
          sender: 'assistant',
          text: err.message || 'Unable to answer right now. Please try again.',
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const handleDownloadCsv = async () => {
    setExportingCsv(true);
    try {
      await api.downloadShopAiReportCsv(shopId, reportType);
    } catch (err: any) {
      setErrorMsg(err.message || 'CSV export failed.');
    } finally {
      setExportingCsv(false);
    }
  };

  const isCa = currentUser.role === 'ca';
  const isSalesperson = currentUser.role === 'salesperson';
  const canSeeReports = !isSalesperson;
  const canManageAlerts = intelligence?.roleScope?.canManageAlerts ?? ['owner', 'manager', 'platform_admin'].includes(currentUser.role);
  const canViewFinancials = intelligence?.roleScope?.canViewFinancials ?? !isSalesperson;
  const activeAlerts = (intelligence?.alerts || []).filter((a: any) => a.status === 'active');
  const historyAlerts = (intelligence?.alerts || []).filter((a: any) => a.status !== 'active');

  const quickQuestions: string[] = isCa
    ? [
        'How much gold jewellery did I sell this month?',
        'Which products are selling the fastest?',
        'What is my current inventory value?',
        'Which products have not sold recently?',
        'Compare this month\'s sales with last month',
        'Which inventory categories need attention?',
        'Summarize my business performance',
      ]
    : isSalesperson
    ? [
        'Which products are selling the fastest?',
        'What is my current inventory value?',
        'Which products have not sold recently?',
        'Which inventory categories need attention?',
        'Show my pending customer bookings',
        'Summarize my business performance',
      ]
    : [
        'How much gold jewellery did I sell this month?',
        'Which products are selling the fastest?',
        'What is my current inventory value?',
        'Which products have not sold recently?',
        'Compare this month\'s sales with last month',
        'Which inventory categories need attention?',
        'Show my pending customer bookings',
        'Summarize my business performance',
      ];

  const TABS: Array<{ id: SubTab; label: string; icon: React.ElementType; visible: boolean; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: Sparkles, visible: true },
    { id: 'inventory', label: 'Inventory Intelligence', icon: PackageSearch, visible: true },
    { id: 'forecasting', label: 'Sales Forecasting', icon: TrendingUp, visible: true },
    { id: 'customers', label: 'Customer Intelligence', icon: Users, visible: !isCa },
    { id: 'alerts', label: 'Smart Alerts', icon: Bell, visible: true, badge: activeAlerts.length },
    { id: 'assistant', label: 'Business Assistant', icon: Bot, visible: true },
    { id: 'reports', label: 'AI Business Reports', icon: FileText, visible: canSeeReports },
  ];

  const ov = intelligence?.overview;
  const inv = intelligence?.inventoryIntelligence;
  const fc = intelligence?.salesForecasting;
  const cust = intelligence?.customerIntelligence;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="bg-[#0B0B0D] text-[#FAF7F0] rounded-2xl p-5 sm:p-6 border border-[#D4AF37]/35 shadow-sm no-print">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <SonarLogo variant="mark" size="md" />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold font-display text-[#FAF7F0] tracking-tight">
                  SONAR AI Intelligence
                </h1>
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-[#D4AF37]/15 text-[#E6C667] border border-[#D4AF37]/40">
                  Live Shop Records
                </span>
              </div>
              <p className="text-xs text-[#C8C2B8] mt-1">
                {SONAR_BRAND.tagline} · Smart analytics for {intelligence?.shop?.name || currentShop?.name || 'your shop'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {intelligence?.metalRates && (
              <div className="bg-[#141418] border border-[#282830] rounded-xl px-3.5 py-2 text-[11px] font-mono tabular-nums">
                <span className="text-[#9A948A]">22K Gold </span>
                <span className="text-[#E6C667] font-bold">₹{intelligence.metalRates.gold22k}/g</span>
                <span className="text-[#3C3C47] mx-2">|</span>
                <span className="text-[#9A948A]">Silver 925 </span>
                <span className="text-[#FAF7F0] font-bold">₹{intelligence.metalRates.silver925}/g</span>
              </div>
            )}
            <button
              type="button"
              onClick={loadIntelligence}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-[#17171C] hover:bg-[#22222A] text-[#E6C667] border border-[#D4AF37]/30 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Sub-Navigation */}
        <div className="mt-5 pt-4 border-t border-[#22222A] flex items-center gap-1.5 overflow-x-auto pb-1">
          {TABS.filter((t) => t.visible).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D4AF37] text-[#050506] font-bold'
                    : 'bg-[#141418] text-[#C8C2B8] hover:text-[#FAF7F0] hover:bg-[#1E1E24] border border-[#282830]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
                {typeof t.badge === 'number' && t.badge > 0 && (
                  <span
                    className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                      active ? 'bg-[#050506] text-[#E6C667]' : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-rose-700 underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {loading && !intelligence ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center text-xs text-stone-500 space-y-2">
          <Sparkles className="w-6 h-6 text-[#B68A1E] animate-spin mx-auto" />
          <p>Analyzing live PostgreSQL jewellery inventory, sales, karigar, and customer records...</p>
        </div>
      ) : intelligence ? (
        <>
          {/* ========================================================== */}
          {/* 1. OVERVIEW TAB                                            */}
          {/* ========================================================== */}
          {subTab === 'overview' && (
            <div className="space-y-6">
              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
                  <span className="text-[11px] text-stone-500 font-medium block">This Month Sales</span>
                  <div className="text-lg font-bold font-mono text-stone-950 tabular-nums mt-1">
                    {canViewFinancials ? formatInr(ov.thisMonthRevenue) : `${ov.thisMonthBills} Bills`}
                  </div>
                  <span className="text-[10px] font-mono text-stone-500 mt-0.5 block">
                    {ov.thisMonthBills} bill(s) ·{' '}
                    {ov.monthOverMonthChangePct !== null
                      ? `${ov.monthOverMonthChangePct >= 0 ? '+' : ''}${ov.monthOverMonthChangePct}% vs last mo`
                      : 'No prior month'}
                  </span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
                  <span className="text-[11px] text-stone-500 font-medium block">Catalog Selling Value</span>
                  <div className="text-lg font-bold font-mono text-emerald-700 tabular-nums mt-1">
                    {formatInr(ov.catalogSellingValuation)}
                  </div>
                  <span className="text-[10px] font-mono text-stone-500 mt-0.5 block">
                    {ov.availablePieces} available pcs
                  </span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
                  <span className="text-[11px] text-stone-500 font-medium block">Live Metal Value</span>
                  <div className="text-lg font-bold font-mono text-amber-800 tabular-nums mt-1">
                    {formatInr(ov.liveBullionValuation)}
                  </div>
                  <span className="text-[10px] font-mono text-stone-500 mt-0.5 block">
                    {ov.totalFineWeightGrams}g fine metal
                  </span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
                  <span className="text-[11px] text-stone-500 font-medium block">Slow Stock (&gt;30d)</span>
                  <div className="text-lg font-bold font-mono text-stone-950 tabular-nums mt-1">
                    {inv.zeroRecentSalesCount}
                  </div>
                  <span className="text-[10px] font-mono text-stone-500 mt-0.5 block">
                    SKUs with 0 recent sales
                  </span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
                  <span className="text-[11px] text-stone-500 font-medium block">Old-Gold Exchanged</span>
                  <div className="text-lg font-bold font-mono text-stone-950 tabular-nums mt-1">
                    {ov.oldGoldFineGrams}g
                  </div>
                  <span className="text-[10px] font-mono text-stone-500 mt-0.5 block">
                    {ov.oldGoldExchangeCount} exchange(s)
                  </span>
                </div>

                <div
                  onClick={() => setSubTab('alerts')}
                  className="bg-[#0B0B0D] text-[#FAF7F0] p-4 rounded-xl border border-[#D4AF37]/40 shadow-xs cursor-pointer hover:border-[#D4AF37]"
                >
                  <span className="text-[11px] text-[#C8C2B8] font-medium block">Active Smart Alerts</span>
                  <div className="text-lg font-bold font-mono text-[#E6C667] tabular-nums mt-1">
                    {activeAlerts.length}
                  </div>
                  <span className="text-[10px] font-mono text-[#D4AF37] mt-0.5 block">
                    Click to review →
                  </span>
                </div>
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#0B0B0D] text-[#FAF7F0] rounded-2xl p-5 border border-[#282830] space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold font-display text-[#E6C667]">Sales Trend</h3>
                      <p className="text-[11px] text-[#9A948A]">
                        Verified completed invoices ({fc.dataPointsSummary.completedBills} total bills)
                      </p>
                    </div>
                    <div className="flex items-center gap-1 bg-[#141418] p-1 rounded-lg border border-[#282830] text-[11px]">
                      <button
                        type="button"
                        onClick={() => setChartWindow('6m')}
                        className={`px-2.5 py-1 rounded-md cursor-pointer ${
                          chartWindow === '6m' ? 'bg-[#D4AF37] text-[#050506] font-bold' : 'text-[#C8C2B8]'
                        }`}
                      >
                        6 Months
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartWindow('14d')}
                        className={`px-2.5 py-1 rounded-md cursor-pointer ${
                          chartWindow === '14d' ? 'bg-[#D4AF37] text-[#050506] font-bold' : 'text-[#C8C2B8]'
                        }`}
                      >
                        14 Days
                      </button>
                    </div>
                  </div>

                  <RevenueBarChart
                    data={chartWindow === '6m' ? fc.monthlySeries6m : fc.dailySeries14d}
                    hideRevenue={!canViewFinancials}
                  />
                </div>

                <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold font-display text-stone-950">
                        Inventory Valuation by Metal &amp; Category
                      </h3>
                      <p className="text-[11px] text-stone-500">
                        Comparing live bullion value against catalog selling price
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubTab('inventory')}
                      className="text-xs font-semibold text-amber-800 hover:underline cursor-pointer"
                    >
                      Details →
                    </button>
                  </div>
                  <MetalDistributionBars items={inv.metalBreakdown} />
                </div>
              </div>

              {/* Actionable Recommendations + Active Alerts Preview */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-3">
                  <h3 className="text-sm font-bold font-display text-stone-950 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#B68A1E]" />
                    AI-Generated Recommendations
                  </h3>
                  <div className="space-y-2.5">
                    {(intelligence.recommendations || []).map((rec: any) => (
                      <div key={rec.id} className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase text-amber-800 font-bold">
                            {rec.domain}
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                            {rec.confidence}
                          </span>
                        </div>
                        <h4 className="text-xs font-bold text-stone-950">{rec.title}</h4>
                        <p className="text-[11px] text-stone-600">{rec.summary}</p>
                        <p className="text-[11px] text-stone-900 font-medium pt-1 border-t border-stone-200">
                          Action: {rec.action}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold font-display text-stone-950 flex items-center gap-2">
                      <Bell className="w-4 h-4 text-rose-600" />
                      Priority Business Alerts ({activeAlerts.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSubTab('alerts')}
                      className="text-xs font-semibold text-amber-800 hover:underline cursor-pointer"
                    >
                      Manage All →
                    </button>
                  </div>
                  {activeAlerts.length === 0 ? (
                    <div className="py-10 text-center text-xs text-stone-500">
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
                      No active business alerts right now.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {activeAlerts.slice(0, 3).map((al: any) => (
                        <div key={al.alertKey} className="p-3.5 rounded-xl border border-stone-200 bg-stone-50 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-stone-950">{al.title}</span>
                            <span
                              className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded font-bold ${
                                al.severity === 'high'
                                  ? 'bg-rose-100 text-rose-800'
                                  : al.severity === 'medium'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-sky-100 text-sky-800'
                              }`}
                            >
                              {al.metricValue}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-700">{al.whatHappened}</p>
                          <p className="text-[11px] text-amber-900 font-medium">
                            Next step: {al.recommendedAction}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* 2. SMART INVENTORY INTELLIGENCE                            */}
          {/* ========================================================== */}
          {subTab === 'inventory' && (
            <div className="space-y-6">
              {/* Separate Metal & Category Breakdown */}
              <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-4">
                <div>
                  <h2 className="text-base font-bold font-display text-stone-950">
                    Metal &amp; Category Stock Intelligence
                  </h2>
                  <p className="text-xs text-stone-500">
                    Separate tracking across Gold, Silver, Diamond, Platinum, Bridal, and Bullion Coins
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {inv.metalBreakdown.map((m: any) => (
                    <div key={m.key} className="p-3.5 rounded-xl border border-stone-200 bg-stone-50 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-stone-950">{m.label}</span>
                        <Gem className="w-3.5 h-3.5 text-[#B68A1E]" />
                      </div>
                      <div className="text-base font-bold font-mono text-stone-950 tabular-nums">
                        {formatInr(m.sellingValuation)}
                      </div>
                      <div className="text-[11px] font-mono text-stone-600 space-y-0.5">
                        <div>Available: {m.availablePieces} pcs ({m.netWeightGrams}g net)</div>
                        <div>Fine Metal: {m.fineWeightGrams}g</div>
                        <div>Sold (Month / All): {m.monthlyUnitsSold} / {m.soldPieces}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Fast vs Slow Moving Products */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-3">
                  <h3 className="text-sm font-bold font-display text-stone-950 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-emerald-600" />
                    Fast-Moving Jewellery ({inv.fastMovingProducts.length})
                  </h3>
                  {inv.fastMovingProducts.length === 0 ? (
                    <p className="text-xs text-stone-500 py-6 text-center">
                      No completed product sales recorded yet to rank fast-moving SKUs.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="border-b border-stone-200 text-[10px] font-mono uppercase text-stone-500">
                            <th className="py-2 pr-2">Product</th>
                            <th className="py-2 pr-2">Purity</th>
                            <th className="py-2 pr-2 text-right">Sold (30d / All)</th>
                            {canViewFinancials && <th className="py-2 text-right">Revenue</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {inv.fastMovingProducts.map((p: any) => (
                            <tr key={p.id}>
                              <td className="py-2 pr-2 font-medium text-stone-900">
                                {p.name}
                                <span className="block text-[10px] font-mono text-stone-400">{p.sku}</span>
                              </td>
                              <td className="py-2 pr-2 font-mono">{p.purity}</td>
                              <td className="py-2 pr-2 text-right font-mono font-bold text-emerald-700">
                                {p.unitsSold30d} / {p.unitsSoldTotal}
                              </td>
                              {canViewFinancials && (
                                <td className="py-2 text-right font-mono">{formatInr(p.revenueTotal)}</td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-3">
                  <h3 className="text-sm font-bold font-display text-stone-950 flex items-center gap-2">
                    <TrendingDown className="w-4 h-4 text-amber-600" />
                    Slow-Moving &amp; Zero-Recent-Sale Stock ({inv.zeroRecentSalesCount})
                  </h3>
                  {inv.slowMovingProducts.length === 0 ? (
                    <p className="text-xs text-stone-500 py-6 text-center">
                      No unsold available inventory flagged right now.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="border-b border-stone-200 text-[10px] font-mono uppercase text-stone-500">
                            <th className="py-2 pr-2">Product</th>
                            <th className="py-2 pr-2">Net Wt</th>
                            <th className="py-2 pr-2">Inactive</th>
                            <th className="py-2 text-right">Price</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {inv.slowMovingProducts.map((p: any) => (
                            <tr key={p.id}>
                              <td className="py-2 pr-2 font-medium text-stone-900">
                                {p.name}
                                <span className="block text-[10px] font-mono text-stone-400">
                                  {p.sku} · {p.purity}
                                </span>
                              </td>
                              <td className="py-2 pr-2 font-mono">{p.netWeight}g</td>
                              <td className="py-2 pr-2">
                                <span
                                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-semibold ${
                                    p.daysSinceMovement > 90
                                      ? 'bg-rose-100 text-rose-800'
                                      : p.daysSinceMovement > 60
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-stone-100 text-stone-700'
                                  }`}
                                >
                                  {p.daysSinceMovement}d
                                </span>
                              </td>
                              <td className="py-2 text-right font-mono">{formatInr(p.sellingPrice)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Valuation Trend + Replenishment Advice + Shortages/Unusual Movements */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-3">
                  <h3 className="text-sm font-bold font-display text-stone-950">
                    Bullion Stock Valuation Trend
                  </h3>
                  <p className="text-[11px] text-stone-500">{inv.valuationTrend.note}</p>
                  <ValuationTrendSvg points={inv.valuationTrend.points} />
                </div>

                <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold font-display text-stone-950">
                      Replenishment Recommendations
                    </h3>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-stone-100 text-stone-700">
                      Advisory Only
                    </span>
                  </div>
                  <div className="space-y-2">
                    {inv.replenishmentAdvice.map((r: any) => (
                      <div key={r.category} className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-stone-950">{r.label}</span>
                          <span
                            className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded font-bold ${
                              r.priority === 'High'
                                ? 'bg-rose-100 text-rose-800'
                                : r.priority === 'Medium'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {r.priority} Priority
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-600">{r.reason}</p>
                        <p className="text-[11px] text-amber-900 font-medium">{r.advisoryAction}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {(inv.lowStockShortages.length > 0 || inv.unusualMovements.length > 0) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-2.5">
                    <h3 className="text-sm font-bold font-display text-stone-950">
                      Low Stock &amp; Category Shortages ({inv.lowStockShortages.length})
                    </h3>
                    {inv.lowStockShortages.length === 0 ? (
                      <p className="text-xs text-stone-500">No shortages detected.</p>
                    ) : (
                      inv.lowStockShortages.map((s: any) => (
                        <div key={s.id} className="p-2.5 rounded-lg bg-rose-50/70 border border-rose-200 text-xs">
                          <div className="font-bold text-rose-950">
                            {s.name} ({s.sku}) — {s.stockCount} left
                          </div>
                          <div className="text-[11px] text-rose-800">{s.reason}</div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-2.5">
                    <h3 className="text-sm font-bold font-display text-stone-950">
                      Unusual Stock Movements &amp; Variances ({inv.unusualMovements.length})
                    </h3>
                    {inv.unusualMovements.length === 0 ? (
                      <p className="text-xs text-stone-500">No unusual stock movements or returns flagged.</p>
                    ) : (
                      inv.unusualMovements.map((u: any) => (
                        <div key={u.id} className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 text-xs">
                          <div className="font-bold text-amber-950">{u.title}</div>
                          <div className="text-[11px] text-amber-900">{u.details}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================== */}
          {/* 3. AI SALES FORECASTING                                    */}
          {/* ========================================================== */}
          {subTab === 'forecasting' && (
            <div className="space-y-6">
              {/* Confidence & Honest Data Sufficiency Banner */}
              <div
                className={`rounded-2xl p-5 border space-y-2 ${
                  fc.forecastStatus === 'insufficient_history'
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-[#0B0B0D] text-[#FAF7F0] border-[#D4AF37]/40'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Info className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <span className="text-sm font-bold font-display">
                      Forecast Confidence: {fc.confidenceLabel}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono">
                    {fc.dataPointsSummary.completedBills} completed bill(s) ·{' '}
                    {fc.dataPointsSummary.distinctSaleDays} billing day(s) ·{' '}
                    {fc.dataPointsSummary.historySpanDays} day span
                  </span>
                </div>
                <p className="text-xs leading-relaxed opacity-90">{fc.explanation}</p>
                <p className="text-[11px] opacity-80">{fc.seasonalityNote}</p>
              </div>

              {/* Period Comparisons + Statistical Projection */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs space-y-1">
                  <span className="text-[11px] text-stone-500 font-medium block">
                    Month-to-Date ({fc.periodComparison.thisMonthLabel}) vs {fc.periodComparison.lastMonthLabel}
                  </span>
                  <div className="text-lg font-bold font-mono text-stone-950">
                    {canViewFinancials
                      ? formatInr(fc.periodComparison.thisMonthRevenue)
                      : `${fc.periodComparison.thisMonthBills} Bills`}
                  </div>
                  <div className="text-[11px] font-mono text-stone-500">
                    Prior Month:{' '}
                    {canViewFinancials
                      ? formatInr(fc.periodComparison.lastMonthRevenue)
                      : `${fc.periodComparison.lastMonthBills} Bills`}
                    {fc.periodComparison.monthChangePct !== null &&
                      ` (${fc.periodComparison.monthChangePct >= 0 ? '+' : ''}${fc.periodComparison.monthChangePct}%)`}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs space-y-1">
                  <span className="text-[11px] text-stone-500 font-medium block">
                    Last 7 Days vs Prior 7 Days
                  </span>
                  <div className="text-lg font-bold font-mono text-stone-950">
                    {canViewFinancials
                      ? formatInr(fc.periodComparison.last7DaysRevenue)
                      : `${fc.periodComparison.last7DaysBills} Bills`}
                  </div>
                  <div className="text-[11px] font-mono text-stone-500">
                    Prior 7d:{' '}
                    {canViewFinancials
                      ? formatInr(fc.periodComparison.prior7DaysRevenue)
                      : `${fc.periodComparison.prior7DaysBills} Bills`}
                    {fc.periodComparison.weekChangePct !== null &&
                      ` (${fc.periodComparison.weekChangePct >= 0 ? '+' : ''}${fc.periodComparison.weekChangePct}%)`}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs space-y-1">
                  <span className="text-[11px] text-stone-500 font-medium block">
                    Estimated Next 30 Days (Statistical)
                  </span>
                  <div className="text-lg font-bold font-mono text-amber-800">
                    {fc.forecastStatus === 'insufficient_history'
                      ? 'Insufficient Data'
                      : canViewFinancials
                      ? formatInr(fc.projectedNext30DaysRevenue)
                      : 'Restricted'}
                  </div>
                  <div className="text-[11px] text-stone-500">
                    {fc.forecastStatus === 'insufficient_history'
                      ? 'Needs >= 5 bills over 7+ days'
                      : `Next 7d baseline: ${formatInr(fc.projectedNext7DaysRevenue)}`}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#0B0B0D] text-[#FAF7F0] rounded-2xl p-5 border border-[#282830] space-y-3">
                  <h3 className="text-sm font-bold font-display text-[#E6C667]">
                    Monthly Sales History (Last 6 Months)
                  </h3>
                  <RevenueBarChart data={fc.monthlySeries6m} hideRevenue={!canViewFinancials} />
                </div>

                <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-3">
                  <h3 className="text-sm font-bold font-display text-stone-950">
                    Category Sales Performance
                  </h3>
                  {fc.categoryPerformance.length === 0 ? (
                    <p className="text-xs text-stone-500 py-8 text-center">
                      No completed category sales recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {fc.categoryPerformance.map((c: any) => (
                        <div key={c.category} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-stone-900">
                              {c.label} ({c.unitsSold} sold)
                            </span>
                            <span className="font-mono font-bold text-stone-900">
                              {canViewFinancials ? `${formatInr(c.revenue)} (${c.sharePct}%)` : `${c.unitsSold} units`}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                            <div
                              className="h-full bg-[#D4AF37] rounded-full"
                              style={{ width: `${Math.max(4, c.sharePct)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* 4. CUSTOMER INTELLIGENCE (Hidden for CA)                   */}
          {/* ========================================================== */}
          {subTab === 'customers' && !isCa && cust && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
                  <span className="text-[11px] text-stone-500 block">Total Patrons</span>
                  <div className="text-lg font-bold font-mono text-stone-950 mt-1">{cust.totalCustomers}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
                  <span className="text-[11px] text-stone-500 block">Repeat Buyers (2+ Orders)</span>
                  <div className="text-lg font-bold font-mono text-emerald-700 mt-1">
                    {cust.repeatCustomersCount} ({cust.repeatRatePct}%)
                  </div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
                  <span className="text-[11px] text-stone-500 block">Inactive Buyers (&gt;60d)</span>
                  <div className="text-lg font-bold font-mono text-amber-800 mt-1">
                    {cust.inactiveCustomers.length}
                  </div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
                  <span className="text-[11px] text-stone-500 block">Avg Lifetime Purchase</span>
                  <div className="text-lg font-bold font-mono text-stone-950 mt-1">
                    {canViewFinancials ? formatInr(cust.averageCustomerLifetimeValue ?? 0) : `${cust.oneTimeBuyersCount} 1-time`}
                  </div>
                </div>
              </div>

              <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-2">
                <h3 className="text-xs font-bold uppercase font-mono text-amber-900">
                  Showroom Engagement Suggestions (Based Strictly on Purchase History)
                </h3>
                <ul className="space-y-1 text-xs text-amber-950 list-disc pl-4">
                  {cust.engagementSuggestions.map((s: string, i: number) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-3">
                  <h3 className="text-sm font-bold font-display text-stone-950">
                    Top Patrons by Purchase Activity
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-stone-200 text-[10px] font-mono uppercase text-stone-500">
                          <th className="py-2 pr-2">Patron</th>
                          <th className="py-2 pr-2">Preference</th>
                          <th className="py-2 pr-2 text-right">Orders</th>
                          {canViewFinancials && <th className="py-2 text-right">Total Spend</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {cust.topPatrons.map((p: any) => (
                          <tr key={p.id}>
                            <td className="py-2 pr-2 font-medium text-stone-900">
                              {p.name}
                              <span className="block text-[10px] font-mono text-stone-400">{p.phone}</span>
                            </td>
                            <td className="py-2 pr-2 text-stone-600">{p.preferredCategory}</td>
                            <td className="py-2 pr-2 text-right font-mono">{p.orderCount}</td>
                            {canViewFinancials && (
                              <td className="py-2 text-right font-mono font-semibold">
                                {formatInr(p.totalPurchases)}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-3">
                  <h3 className="text-sm font-bold font-display text-stone-950">
                    Inactive Customers (&gt;60 Days Since Last Visit)
                  </h3>
                  {cust.inactiveCustomers.length === 0 ? (
                    <p className="text-xs text-stone-500 py-8 text-center">
                      No past buyers inactive for over 60 days.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {cust.inactiveCustomers.map((c: any) => (
                        <div key={c.id} className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-stone-950">
                              {c.name} ({c.phone})
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                              {c.daysInactive}d ago
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-600">{c.suggestion}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* 5. SMART BUSINESS ALERTS                                   */}
          {/* ========================================================== */}
          {subTab === 'alerts' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-stone-200">
                <div>
                  <h2 className="text-sm font-bold font-display text-stone-950">
                    Smart Business Alert Centre
                  </h2>
                  <p className="text-xs text-stone-500">
                    Every alert explains what happened, why it matters, and the recommended action.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 bg-stone-100 p-1 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setAlertFilter('active')}
                    className={`px-3 py-1.5 rounded-md cursor-pointer ${
                      alertFilter === 'active' ? 'bg-[#0B0B0D] text-[#E6C667] font-bold' : 'text-stone-600'
                    }`}
                  >
                    Active ({activeAlerts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlertFilter('history')}
                    className={`px-3 py-1.5 rounded-md cursor-pointer ${
                      alertFilter === 'history' ? 'bg-[#0B0B0D] text-[#E6C667] font-bold' : 'text-stone-600'
                    }`}
                  >
                    Reviewed / Dismissed ({historyAlerts.length})
                  </button>
                </div>
              </div>

              {(alertFilter === 'active' ? activeAlerts : historyAlerts).length === 0 ? (
                <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-xs text-stone-500">
                  {alertFilter === 'active'
                    ? 'All caught up! Zero active alerts.'
                    : 'No reviewed or dismissed alerts yet.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {(alertFilter === 'active' ? activeAlerts : historyAlerts).map((al: any) => (
                    <div
                      key={al.alertKey}
                      className="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <AlertTriangle
                            className={`w-4 h-4 shrink-0 ${
                              al.severity === 'high'
                                ? 'text-rose-600'
                                : al.severity === 'medium'
                                ? 'text-amber-600'
                                : 'text-sky-600'
                            }`}
                          />
                          <div>
                            <h3 className="text-sm font-bold text-stone-950">{al.title}</h3>
                            <span className="text-[10px] font-mono uppercase text-stone-500">
                              {al.category} · {al.severity} severity · {al.metricValue}
                            </span>
                          </div>
                        </div>

                        {canManageAlerts && (
                          <div className="flex items-center gap-2">
                            {al.status === 'active' ? (
                              <>
                                <button
                                  type="button"
                                  disabled={actingAlertKey === al.alertKey}
                                  onClick={() => handleAlertAction(al, 'review')}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Mark Reviewed
                                </button>
                                <button
                                  type="button"
                                  disabled={actingAlertKey === al.alertKey}
                                  onClick={() => handleAlertAction(al, 'dismiss')}
                                  className="px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Dismiss
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={actingAlertKey === al.alertKey}
                                onClick={() => handleAlertAction(al, 'restore')}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <ArchiveRestore className="w-3.5 h-3.5" />
                                Restore Active
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                          <span className="text-[10px] font-mono uppercase font-bold text-stone-500 block mb-1">
                            1. What Happened
                          </span>
                          <p className="text-stone-800 leading-relaxed">{al.whatHappened}</p>
                        </div>
                        <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                          <span className="text-[10px] font-mono uppercase font-bold text-stone-500 block mb-1">
                            2. Why It Matters
                          </span>
                          <p className="text-stone-800 leading-relaxed">{al.whyItMatters}</p>
                        </div>
                        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
                          <span className="text-[10px] font-mono uppercase font-bold text-amber-900 block mb-1">
                            3. Recommended Action
                          </span>
                          <p className="text-amber-950 font-medium leading-relaxed">{al.recommendedAction}</p>
                        </div>
                      </div>

                      {al.status !== 'active' && al.actionedByName && (
                        <div className="text-[10px] font-mono text-stone-500">
                          Marked {al.status} by {al.actionedByName}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ========================================================== */}
          {/* 6. SONAR BUSINESS ASSISTANT                                */}
          {/* ========================================================== */}
          {subTab === 'assistant' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-stone-600 block uppercase font-mono">
                  Suggested Shop Questions (Live PostgreSQL Queries):
                </span>
                <div className="flex flex-wrap gap-2">
                  {quickQuestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleAskAssistant(q)}
                      className="text-xs bg-white hover:bg-amber-50/70 text-stone-800 border border-stone-200 hover:border-amber-300 rounded-lg px-3 py-1.5 transition-colors cursor-pointer text-left shadow-xs"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 shadow-xs p-4 sm:p-5 min-h-[420px] flex flex-col justify-between space-y-4">
                <div className="space-y-4 overflow-y-auto max-h-[520px] pr-1">
                  {messages.map((m) => {
                    if (m.sender === 'user') {
                      return (
                        <div key={m.id} className="flex justify-end">
                          <div className="bg-[#0B0B0D] text-[#FAF7F0] border border-[#282830] rounded-xl rounded-tr-xs px-4 py-2.5 max-w-lg text-xs leading-relaxed">
                            {m.text}
                          </div>
                        </div>
                      );
                    }
                    const res = m.response;
                    return (
                      <div key={m.id} className="flex items-start gap-3">
                        <SonarLogo variant="mark" size="sm" className="mt-0.5 shrink-0" />
                        <div className="bg-stone-50 border border-stone-200 rounded-xl rounded-tl-xs p-4 max-w-2xl text-xs space-y-3 shadow-xs">
                          {m.text && <p className="text-stone-700 leading-relaxed">{m.text}</p>}
                          {res && (
                            <div className="space-y-3">
                              <div>
                                <span className="text-[10px] font-mono font-bold uppercase text-amber-800 tracking-wider block mb-0.5">
                                  Answer
                                </span>
                                <p className="text-xs font-semibold text-stone-950 leading-snug">{res.answer}</p>
                              </div>

                              <div className="p-2.5 bg-white rounded-lg border border-stone-200 font-mono text-[11px] text-stone-700">
                                <span className="text-[10px] font-bold uppercase text-stone-500 block mb-1">
                                  Verified Shop Evidence
                                </span>
                                {res.evidence}
                                {res.supportingData && res.supportingData.length > 0 && (
                                  <div className="mt-2 pt-2 border-t border-stone-100 grid grid-cols-2 sm:grid-cols-3 gap-2">
                                    {res.supportingData.map((d, idx) => (
                                      <div key={idx} className="p-1.5 bg-stone-50 rounded">
                                        <span className="text-[10px] text-stone-500 block truncate">{d.label}</span>
                                        <span className="font-bold text-stone-900">{d.value}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <div className="p-2.5 bg-amber-50/80 rounded-lg border border-amber-200 text-[11px] text-amber-950">
                                <span className="font-bold text-amber-900 block mb-0.5">Recommended Action:</span>
                                {res.recommendation}
                              </div>

                              <div className="pt-2 border-t border-stone-200/80 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-stone-500">
                                <span className="flex items-center gap-1 text-emerald-700 font-semibold">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>{res.confidence}</span>
                                </span>
                                <span>
                                  {res.aiServiceUsed === 'gemini-4-hydrogen'
                                    ? 'Gemini Narrative + Live DB'
                                    : res.aiFallbackReason || 'Live PostgreSQL Engine'}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {asking && (
                    <div className="flex items-center gap-2 text-xs text-stone-500 italic font-mono pl-11">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                      <span>Querying live shop database...</span>
                    </div>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAskAssistant(questionInput);
                  }}
                  className="flex items-center gap-2 pt-2 border-t border-stone-200"
                >
                  <input
                    type="text"
                    placeholder="Ask about gold sales, fast movers, stock value, pending bookings, or monthly comparison..."
                    value={questionInput}
                    onChange={(e) => setQuestionInput(e.target.value)}
                    className="flex-1 bg-stone-50 border border-stone-300 rounded-lg px-3 py-2 text-xs font-medium text-stone-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={!questionInput.trim() || asking}
                    className="px-4 py-2 sonar-btn-gold disabled:opacity-50 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Ask</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* 7. AI BUSINESS REPORTS & EXPORT                            */}
          {/* ========================================================== */}
          {subTab === 'reports' && canSeeReports && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3 no-print">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'daily', label: 'Daily Summary' },
                      { id: 'weekly', label: 'Weekly Summary' },
                      { id: 'monthly', label: 'Monthly Summary' },
                      { id: 'inventory', label: 'Inventory Analysis' },
                      { id: 'sales', label: 'Sales Performance' },
                      { id: 'customer', label: 'Customer Activity' },
                    ] as Array<{ id: ReportKind; label: string }>
                  )
                    .filter((r) => !(isCa && r.id === 'customer'))
                    .map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setReportType(r.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                          reportType === r.id
                            ? 'bg-[#0B0B0D] text-[#E6C667] font-bold'
                            : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={exportingCsv || loadingReport}
                    onClick={handleDownloadCsv}
                    className="px-3.5 py-2 rounded-lg sonar-btn-gold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{exportingCsv ? 'Exporting...' : 'Export CSV / Excel'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3.5 py-2 rounded-lg bg-stone-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print / PDF</span>
                  </button>
                </div>
              </div>

              {loadingReport || !reportData ? (
                <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-xs text-stone-500">
                  Generating verified report...
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs space-y-6 print-area">
                  <div className="border-b border-stone-200 pb-4 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-mono uppercase text-amber-800 font-bold">
                        SONAR AI Business Report · {reportData.shopName}
                      </span>
                      <h2 className="text-lg font-bold font-display text-stone-950 mt-0.5">
                        {reportData.title}
                      </h2>
                      <p className="text-xs text-stone-500">
                        Period: {reportData.periodCovered} · Generated:{' '}
                        {new Date(reportData.generatedAt).toLocaleString('en-IN')}
                      </p>
                    </div>
                    <BarChart3 className="w-6 h-6 text-[#B68A1E]" />
                  </div>

                  {/* Section 1: Actual Database Figures */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                        Actual Database Figures (Verified)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {reportData.actualDatabaseFigures.map((fig: any, idx: number) => (
                        <div key={idx} className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                          <span className="text-[11px] text-stone-500 block">{fig.metric}</span>
                          <span className="text-base font-bold font-mono text-stone-950 block mt-0.5">
                            {fig.value}
                          </span>
                          <span className="text-[10px] font-mono text-stone-400">{fig.source}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Section 2: Statistical / AI Estimates */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                        Statistical &amp; AI Estimates (Non-Guaranteed Projections)
                      </span>
                    </div>
                    <div className="space-y-2">
                      {reportData.statisticalEstimates.map((est: any, idx: number) => (
                        <div key={idx} className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs">
                          <div className="flex items-center justify-between font-bold text-amber-950">
                            <span>{est.label}</span>
                            <span className="font-mono">{est.value}</span>
                          </div>
                          <p className="text-[11px] text-amber-900 mt-1">{est.basis}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tabular Sections */}
                  {reportData.sections.map((sec: any, sIdx: number) => (
                    <div key={sIdx} className="space-y-2">
                      <h3 className="text-sm font-bold text-stone-900 font-display">{sec.heading}</h3>
                      {sec.rows.length === 0 ? (
                        <p className="text-xs text-stone-500 italic">No rows available for this section yet.</p>
                      ) : (
                        <div className="overflow-x-auto border border-stone-200 rounded-xl">
                          <table className="w-full text-xs text-left">
                            <thead className="bg-stone-50 border-b border-stone-200 text-[10px] font-mono uppercase text-stone-500">
                              <tr>
                                {sec.columns.map((col: string, cIdx: number) => (
                                  <th key={cIdx} className="px-3 py-2">{col}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-100">
                              {sec.rows.map((r: string[], rIdx: number) => (
                                <tr key={rIdx}>
                                  {r.map((cell: string, cellIdx: number) => (
                                    <td key={cellIdx} className="px-3 py-2 font-mono text-stone-800">
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  ))}

                  <p className="text-[11px] text-stone-500 pt-3 border-t border-stone-200">
                    {reportData.disclaimer}
                  </p>
                </div>
              )}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};
