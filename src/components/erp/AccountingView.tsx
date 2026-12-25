import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { getDefaultHsnCode } from '../../shared/jewelleryMath';
import { AuditLogView } from './AuditLogView';
import { Expense, Sale, Purchase } from '../../types';
import {
  Receipt,
  Plus,
  CreditCard,
  PieChart,
  Download,
  ShieldCheck,
  FileText,
  History,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

interface HsnBucket {
  hsnCode: string;
  description: string;
  taxable: number;
  cgst: number;
  sgst: number;
  totalGst: number;
}

export const AccountingView: React.FC = () => {
  const { currentBranch, currentOrg, currentShop } = useAuth();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [hsnFromServer, setHsnFromServer] = useState<HsnBucket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<
    'gstr_summary' | 'gst_ledger' | 'estimate_ledger' | 'cash_bank' | 'expenses' | 'audit_logs'
  >('gstr_summary');

  const [dateFilter, setDateFilter] = useState<'all' | 'this_month' | 'last_month'>('all');
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);

  // New Expense State
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Expense['category']>('rent');
  const [amount, setAmount] = useState(25000);
  const [paymentMode, setPaymentMode] = useState<Expense['paymentMode']>('bank_transfer');
  const [paidTo, setPaidTo] = useState('');
  const [submittingExpense, setSubmittingExpense] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [expRes, salesRes, purRes, repRes] = await Promise.all([
        api.getShopExpenses(currentOrg.id),
        api.getShopSales(currentOrg.id),
        api.getShopPurchases(currentOrg.id),
        api.getShopReportsSummary(currentOrg.id),
      ]);
      setExpenses(expRes.expenses || []);
      setSales(salesRes.sales || []);
      setPurchases(purRes.purchases || []);
      setHsnFromServer(repRes.hsnSummary || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load CA & accounting records.');
    } finally {
      setLoading(false);
    }
  }, [currentOrg.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Only completed sales count toward revenue & statutory returns
  const completedSales = sales.filter((s) => !s.saleStatus || s.saleStatus === 'completed');

  const filteredSales = completedSales.filter((s) => {
    if (dateFilter === 'all') return true;
    const sDate = new Date(s.date);
    const now = new Date();
    if (dateFilter === 'this_month') {
      return sDate.getMonth() === now.getMonth() && sDate.getFullYear() === now.getFullYear();
    }
    if (dateFilter === 'last_month') {
      const lastMonth = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
      const yr = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
      return sDate.getMonth() === lastMonth && sDate.getFullYear() === yr;
    }
    return true;
  });

  const gstSales = filteredSales.filter((s) => s.isTaxApplicable !== false && s.gstTotal > 0);
  const estimateSales = filteredSales.filter(
    (s) => s.isTaxApplicable === false || s.gstTotal === 0 || s.invoiceNumber.startsWith('EST')
  );

  const totalGstTaxable = gstSales.reduce((acc, s) => acc + Math.max(0, s.subtotal - (s.discountAmount || 0)), 0);
  const outputGstTotal = gstSales.reduce((acc, s) => acc + s.gstTotal, 0);
  const outputCgst = Math.round(outputGstTotal / 2);
  const outputSgst = outputGstTotal - outputCgst;

  const totalEstimateTurnover = estimateSales.reduce((acc, s) => acc + s.grandTotal, 0);

  // Real Input Tax Credit recorded on purchase invoices
  const totalPurchaseValue = purchases.reduce((acc, p) => acc + p.totalAmount, 0);
  const recordedInputTaxCredit = purchases.reduce((acc, p: any) => acc + Number(p.gstAmount || 0), 0);
  const netGstPayable = Math.max(0, outputGstTotal - recordedInputTaxCredit);

  const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);

  // Compute exact HSN summary from actual sale items (or use server summary for 'all')
  const computeFilteredHsn = (): HsnBucket[] => {
    if (dateFilter === 'all' && hsnFromServer.length > 0) {
      return hsnFromServer;
    }
    const buckets: Record<string, HsnBucket> = {
      '7113': { hsnCode: '7113', description: 'Gold, Diamond & Platinum Jewellery', taxable: 0, cgst: 0, sgst: 0, totalGst: 0 },
      '7114': { hsnCode: '7114', description: 'Silver Jewellery & Articles', taxable: 0, cgst: 0, sgst: 0, totalGst: 0 },
      '7118': { hsnCode: '7118', description: 'Bullion & Coins', taxable: 0, cgst: 0, sgst: 0, totalGst: 0 },
      '7117': { hsnCode: '7117', description: 'Imitation & Fashion Jewellery', taxable: 0, cgst: 0, sgst: 0, totalGst: 0 },
    };

    gstSales.forEach((s) => {
      const itemsList = Array.isArray(s.items) ? s.items : [];
      itemsList.forEach((it: any) => {
        const hsn = String(it.hsnCode || getDefaultHsnCode(it.category || 'gold'));
        if (!buckets[hsn]) {
          buckets[hsn] = { hsnCode: hsn, description: 'Other Jewellery', taxable: 0, cgst: 0, sgst: 0, totalGst: 0 };
        }
        const itemTaxable = Number(it.taxableAmount ?? 0);
        const itemGst = Number(it.gstAmount ?? 0);
        const cgst = Math.round(itemGst / 2);
        const sgst = itemGst - cgst;
        buckets[hsn].taxable += itemTaxable;
        buckets[hsn].cgst += cgst;
        buckets[hsn].sgst += sgst;
        buckets[hsn].totalGst += itemGst;
      });
    });

    return Object.values(buckets);
  };

  const hsnSummary = computeFilteredHsn();

  const paymentModeCollections: Record<string, number> = {
    upi: 0,
    card: 0,
    cash: 0,
    exchange: 0,
    bank_transfer: 0,
  };

  filteredSales.forEach((s) => {
    s.payments?.forEach((p: any) => {
      if (p.method === 'upi') paymentModeCollections.upi += Number(p.amount || 0);
      else if (p.method === 'card') paymentModeCollections.card += Number(p.amount || 0);
      else if (p.method === 'cash') paymentModeCollections.cash += Number(p.amount || 0);
      else if (p.method === 'exchange_adjustment') paymentModeCollections.exchange += Number(p.amount || 0);
      else if (p.method === 'bank_transfer') paymentModeCollections.bank_transfer += Number(p.amount || 0);
    });
  });

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || amount <= 0) return;

    setSubmittingExpense(true);
    setError(null);
    try {
      await api.createShopExpense(currentOrg.id, {
        branchId: currentBranch.id,
        date: new Date().toISOString().split('T')[0],
        title: title.trim(),
        category,
        amount: Number(amount),
        paymentMode,
        paidTo: paidTo.trim() || 'Vendor',
      });
      setShowAddExpenseModal(false);
      setTitle('');
      setPaidTo('');
      setFeedback('Expense voucher recorded.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to record expense voucher.');
    } finally {
      setSubmittingExpense(false);
    }
  };

  const downloadCsv = (filename: string, rows: string[]) => {
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportTallyCsv = () => {
    const rows = [
      'Voucher Type,Invoice Number,Date,Customer Name,Customer Phone,Customer PAN,Taxable Amount,CGST,SGST,Total GST,Invoice Total,Payment Mode',
    ];

    gstSales.forEach((s) => {
      const taxable = Math.max(0, s.subtotal - (s.discountAmount || 0));
      const cgst = Math.round(s.gstTotal / 2);
      const sgst = s.gstTotal - cgst;
      const modes = (s.payments || []).map((p) => p.method).join(';');
      rows.push(
        [
          'Sales GST',
          s.invoiceNumber,
          new Date(s.date).toLocaleDateString('en-IN'),
          `"${(s.customerName || '').replace(/"/g, '""')}"`,
          s.customerPhone || '',
          s.customerPan || '',
          taxable,
          cgst,
          sgst,
          s.gstTotal,
          s.grandTotal,
          modes,
        ].join(',')
      );
    });

    downloadCsv(`sonar_tally_gstr1_${new Date().toISOString().split('T')[0]}.csv`, rows);
  };

  const handleExportCashbookCsv = () => {
    const rows = ['Date,Type,Description,Ref Number,Tender,Amount In,Amount Out'];

    filteredSales.forEach((s) => {
      (s.payments || []).forEach((p) => {
        rows.push(
          `${new Date(s.date).toLocaleDateString('en-IN')},Sale Receipt,"Sale ${s.invoiceNumber} (${(s.customerName || '').replace(/"/g, '""')})",${s.invoiceNumber},${p.method},${p.amount},0`
        );
      });
    });

    expenses.forEach((e) => {
      rows.push(
        `${e.date},Expense,"${e.title.replace(/"/g, '""')} (${(e.paidTo || '').replace(/"/g, '""')})",${e.id},${e.paymentMode},0,${e.amount}`
      );
    });

    downloadCsv(`sonar_cashbook_${new Date().toISOString().split('T')[0]}.csv`, rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-stone-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-display text-stone-900 tracking-tight">
            CA / Tax, GST Ledgers &amp; Audit
          </h1>
          <p className="text-xs text-stone-500">
            GSTR-1 &amp; 3B computations, GST vs Non-GST registers, Cashbook, Expenses, and immutable audit logs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-stone-100 rounded-lg p-1 border border-stone-200 text-xs">
            <button
              onClick={() => setDateFilter('all')}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                dateFilter === 'all' ? 'bg-white shadow-xs text-stone-900 font-semibold' : 'text-stone-600'
              }`}
            >
              All Time
            </button>
            <button
              onClick={() => setDateFilter('this_month')}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                dateFilter === 'this_month' ? 'bg-white shadow-xs text-stone-900 font-semibold' : 'text-stone-600'
              }`}
            >
              This Month
            </button>
            <button
              onClick={() => setDateFilter('last_month')}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                dateFilter === 'last_month' ? 'bg-white shadow-xs text-stone-900 font-semibold' : 'text-stone-600'
              }`}
            >
              Last Month
            </button>
          </div>

          <button
            onClick={handleExportTallyCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-900 hover:bg-stone-800 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-xs"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            <span>Export Tally CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <span className="text-xs text-stone-500 font-medium">GST Taxable Turnover</span>
          <div className="text-xl font-bold font-mono text-emerald-700 tabular-nums mt-1">
            ₹{totalGstTaxable.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-stone-400 font-mono">
            {gstSales.length} Official Tax Invoices
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <span className="text-xs text-stone-500 font-medium">GST Output Tax</span>
          <div className="text-xl font-bold font-mono text-blue-800 tabular-nums mt-1">
            ₹{outputGstTotal.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-stone-400 font-mono">
            CGST: ₹{outputCgst.toLocaleString('en-IN')} | SGST: ₹{outputSgst.toLocaleString('en-IN')}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <span className="text-xs text-stone-500 font-medium">Net GST Liability (GSTR-3B)</span>
          <div className="text-xl font-bold font-mono text-amber-800 tabular-nums mt-1">
            ₹{netGstPayable.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-stone-400 font-mono">
            After Input ITC of ₹{recordedInputTaxCredit.toLocaleString('en-IN')}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs">
          <span className="text-xs text-stone-500 font-medium">Estimate / Non-GST Total</span>
          <div className="text-xl font-bold font-mono text-stone-700 tabular-nums mt-1">
            ₹{totalEstimateTurnover.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-stone-400 font-mono">
            {estimateSales.length} Estimate Memos
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-stone-200 pb-1 text-xs overflow-x-auto">
        <button
          onClick={() => setActiveTab('gstr_summary')}
          className={`px-3 py-2 font-semibold rounded-t-lg transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'gstr_summary'
              ? 'border-b-2 border-amber-600 text-amber-900 bg-amber-50/50'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>GSTR-1 &amp; 3B Summary</span>
        </button>

        <button
          onClick={() => setActiveTab('gst_ledger')}
          className={`px-3 py-2 font-semibold rounded-t-lg transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'gst_ledger'
              ? 'border-b-2 border-amber-600 text-amber-900 bg-amber-50/50'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>GST Tax Register ({gstSales.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('estimate_ledger')}
          className={`px-3 py-2 font-semibold rounded-t-lg transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'estimate_ledger'
              ? 'border-b-2 border-amber-600 text-amber-900 bg-amber-50/50'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>Estimate Memos ({estimateSales.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('cash_bank')}
          className={`px-3 py-2 font-semibold rounded-t-lg transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'cash_bank'
              ? 'border-b-2 border-amber-600 text-amber-900 bg-amber-50/50'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Cash &amp; Bank</span>
        </button>

        <button
          onClick={() => setActiveTab('expenses')}
          className={`px-3 py-2 font-semibold rounded-t-lg transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'expenses'
              ? 'border-b-2 border-amber-600 text-amber-900 bg-amber-50/50'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <PieChart className="w-3.5 h-3.5" />
          <span>Expenses ({expenses.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('audit_logs')}
          className={`px-3 py-2 font-semibold rounded-t-lg transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'audit_logs'
              ? 'border-b-2 border-amber-600 text-amber-900 bg-amber-50/50'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Audit Logs</span>
        </button>
      </div>

      {loading && activeTab !== 'audit_logs' ? (
        <div className="bg-white rounded-xl border border-stone-200 p-8 text-center text-xs text-stone-400">
          Loading accounting ledgers...
        </div>
      ) : (
        <>
          {activeTab === 'gstr_summary' && (
            <div className="bg-white rounded-xl border border-stone-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-stone-900 uppercase font-mono">
                    GSTR-3B Monthly Return Computation
                  </h3>
                  <span className="text-[11px] text-stone-500">
                    GSTIN: {currentShop?.gstin || currentOrg.gstin || 'Not Set'} · Legal Name:{' '}
                    {currentShop?.name || currentOrg.name}
                  </span>
                </div>
                <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                  Live PostgreSQL Ledger
                </span>
              </div>

              <div className="p-4 space-y-4 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-1">
                    <span className="text-stone-500 text-[11px]">3.1 (a) Outward Taxable Supplies</span>
                    <div className="text-base font-bold font-mono text-stone-900">
                      ₹{totalGstTaxable.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[10px] text-stone-500">
                      Output GST: ₹{outputGstTotal.toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-1">
                    <span className="text-stone-500 text-[11px]">4 (A) Eligible Input Tax Credit (ITC)</span>
                    <div className="text-base font-bold font-mono text-emerald-800">
                      ₹{recordedInputTaxCredit.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[10px] text-stone-500">
                      From ₹{totalPurchaseValue.toLocaleString('en-IN')} inward purchases
                    </div>
                  </div>

                  <div className="p-3 bg-amber-50/60 rounded-lg border border-amber-200 space-y-1">
                    <span className="text-amber-900 text-[11px] font-semibold">
                      Net Tax Payable (Output - ITC)
                    </span>
                    <div className="text-base font-bold font-mono text-amber-950">
                      ₹{netGstPayable.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[10px] text-amber-800">
                      CGST: ₹{Math.round(netGstPayable / 2).toLocaleString('en-IN')} | SGST: ₹
                      {(netGstPayable - Math.round(netGstPayable / 2)).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <h4 className="text-xs font-bold text-stone-900 uppercase font-mono mb-2">
                    HSN / SAC Code Summary (Computed From Actual Invoice Line Items)
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-stone-200 bg-stone-100 text-stone-600 font-semibold">
                          <th className="py-2 px-3">HSN Code</th>
                          <th className="py-2 px-3">Description</th>
                          <th className="py-2 px-3 text-right">Taxable Turnover</th>
                          <th className="py-2 px-3 text-right">CGST</th>
                          <th className="py-2 px-3 text-right">SGST</th>
                          <th className="py-2 px-3 text-right">Total Tax</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {hsnSummary.map((bucket) => (
                          <tr key={bucket.hsnCode}>
                            <td className="py-2 px-3 font-mono font-bold text-stone-900">{bucket.hsnCode}</td>
                            <td className="py-2 px-3 text-stone-700">{bucket.description}</td>
                            <td className="py-2 px-3 text-right font-mono">
                              ₹{bucket.taxable.toLocaleString('en-IN')}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              ₹{bucket.cgst.toLocaleString('en-IN')}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              ₹{bucket.sgst.toLocaleString('en-IN')}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-stone-900">
                              ₹{bucket.totalGst.toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'gst_ledger' && (
            <div className="bg-white rounded-xl border border-stone-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-stone-200 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-stone-900 uppercase font-mono">
                    Official GST Tax Invoices Register ({gstSales.length})
                  </h3>
                  <span className="text-[11px] text-stone-500">
                    Official invoices with category GST levy, HSN codes, and recorded customer PAN
                  </span>
                </div>
                <button
                  onClick={handleExportTallyCsv}
                  className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded font-semibold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Register</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 font-semibold">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Invoice No.</th>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">PAN</th>
                      <th className="py-2.5 px-3 text-right">Taxable (₹)</th>
                      <th className="py-2.5 px-3 text-right">CGST</th>
                      <th className="py-2.5 px-3 text-right">SGST</th>
                      <th className="py-2.5 px-3 text-right">Grand Total (₹)</th>
                      <th className="py-2.5 px-3 text-center">Payment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {gstSales.map((s) => {
                      const taxable = Math.max(0, s.subtotal - (s.discountAmount || 0));
                      const cgst = Math.round(s.gstTotal / 2);
                      const sgst = s.gstTotal - cgst;
                      return (
                        <tr key={s.id} className="hover:bg-stone-50">
                          <td className="py-2 px-3 text-stone-500 font-mono">
                            {new Date(s.date).toLocaleDateString('en-IN')}
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-stone-900">{s.invoiceNumber}</td>
                          <td className="py-2 px-3">
                            <div className="font-medium text-stone-900">{s.customerName}</div>
                            <div className="text-[11px] text-stone-500 font-mono">{s.customerPhone}</div>
                          </td>
                          <td className="py-2 px-3 font-mono text-stone-600">{s.customerPan || '—'}</td>
                          <td className="py-2 px-3 text-right font-mono">₹{taxable.toLocaleString('en-IN')}</td>
                          <td className="py-2 px-3 text-right font-mono">₹{cgst.toLocaleString('en-IN')}</td>
                          <td className="py-2 px-3 text-right font-mono">₹{sgst.toLocaleString('en-IN')}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-stone-900">
                            ₹{s.grandTotal.toLocaleString('en-IN')}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold ${
                                s.paymentStatus === 'paid'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {s.paymentStatus}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'estimate_ledger' && (
            <div className="bg-white rounded-xl border border-stone-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-stone-200 flex items-center justify-between bg-amber-50/40">
                <div>
                  <h3 className="text-xs font-bold text-stone-900 uppercase font-mono">
                    Estimate / Non-GST Memos ({estimateSales.length})
                  </h3>
                  <span className="text-[11px] text-stone-600">
                    Trade quotations and preliminary memos without GST levy.
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 font-semibold">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Estimate No.</th>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Articles</th>
                      <th className="py-2.5 px-3 text-right">Net Subtotal</th>
                      <th className="py-2.5 px-3 text-right">Old Gold Deducted</th>
                      <th className="py-2.5 px-3 text-right">Net Payable (₹)</th>
                      <th className="py-2.5 px-3 text-center">Settlement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {estimateSales.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-stone-400">
                          No estimate vouchers recorded.
                        </td>
                      </tr>
                    ) : (
                      estimateSales.map((s) => (
                        <tr key={s.id} className="hover:bg-stone-50">
                          <td className="py-2 px-3 text-stone-500 font-mono">
                            {new Date(s.date).toLocaleDateString('en-IN')}
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-amber-900">{s.invoiceNumber}</td>
                          <td className="py-2 px-3 font-medium text-stone-900">{s.customerName}</td>
                          <td className="py-2 px-3 text-stone-600">
                            {(s.items || []).map((i) => i.productName).join(', ')}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            ₹{Math.max(0, s.subtotal - (s.discountAmount || 0)).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-amber-800">
                            {s.exchangeValueDeduction > 0
                              ? `-₹${s.exchangeValueDeduction.toLocaleString('en-IN')}`
                              : '₹0'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-stone-900">
                            ₹{s.grandTotal.toLocaleString('en-IN')}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold bg-stone-100 text-stone-800">
                              {s.paymentStatus}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'cash_bank' && (
            <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-stone-900 uppercase font-mono tracking-wider">
                  Showroom Drawer &amp; Payment Collection Ledger
                </h3>
                <button
                  onClick={handleExportCashbookCsv}
                  className="text-xs text-amber-700 hover:text-amber-800 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Cashbook CSV</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-xs">
                <div className="p-3 bg-stone-50 rounded-lg border border-stone-200">
                  <span className="text-stone-500 text-[11px] block">UPI / BharatQR</span>
                  <span className="text-base font-bold text-stone-900">
                    ₹{paymentModeCollections.upi.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="p-3 bg-stone-50 rounded-lg border border-stone-200">
                  <span className="text-stone-500 text-[11px] block">Credit / Debit POS</span>
                  <span className="text-base font-bold text-stone-900">
                    ₹{paymentModeCollections.card.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="p-3 bg-stone-50 rounded-lg border border-stone-200">
                  <span className="text-stone-500 text-[11px] block">Cash Received</span>
                  <span className="text-base font-bold text-stone-900">
                    ₹{paymentModeCollections.cash.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="p-3 bg-amber-50 rounded-lg border border-amber-200">
                  <span className="text-amber-800 text-[11px] block">Old Gold Exchange</span>
                  <span className="text-base font-bold text-amber-950">
                    ₹{paymentModeCollections.exchange.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
                  <span className="text-blue-800 text-[11px] block">RTGS / NEFT Bank</span>
                  <span className="text-base font-bold text-blue-950">
                    ₹{paymentModeCollections.bank_transfer.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'expenses' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-xs text-stone-500 font-mono">
                  Total Operating Expenses: ₹{totalExpenses.toLocaleString('en-IN')}
                </span>
                <button
                  onClick={() => setShowAddExpenseModal(true)}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Record Expense</span>
                </button>
              </div>

              <div className="bg-white rounded-xl border border-stone-200 shadow-xs divide-y divide-stone-100 overflow-hidden">
                {expenses.length === 0 ? (
                  <div className="p-8 text-center text-xs text-stone-400">No expenses recorded yet.</div>
                ) : (
                  expenses.map((e) => (
                    <div
                      key={e.id}
                      className="p-3.5 flex items-center justify-between text-xs hover:bg-stone-50"
                    >
                      <div>
                        <div className="font-semibold text-stone-900">{e.title}</div>
                        <div className="text-[11px] text-stone-500 mt-0.5">
                          Paid to {e.paidTo || 'Vendor'} via {e.paymentMode.replace('_', ' ')} · Date: {e.date}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="font-mono font-bold text-stone-900 text-sm">
                          ₹{e.amount.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] block font-mono text-stone-500 uppercase mt-0.5">
                          {e.category}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'audit_logs' && <AuditLogView />}
        </>
      )}

      {showAddExpenseModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 border border-stone-200 text-xs">
            <h3 className="text-sm font-bold text-stone-900 uppercase font-mono tracking-wider">
              Record Operating Expense
            </h3>

            <form onSubmit={handleAddExpense} className="space-y-3">
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Expense Description *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Showroom Electricity Bill"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900"
                  >
                    <option value="rent">Showroom Rent</option>
                    <option value="electricity">Electricity / Power</option>
                    <option value="salaries">Staff Salaries</option>
                    <option value="marketing">Marketing &amp; Ads</option>
                    <option value="packaging">Boxes &amp; Packaging</option>
                    <option value="karigar_labour">Karigar Direct Labour</option>
                    <option value="tools">Workshop Tools</option>
                    <option value="misc">Miscellaneous</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value) || 0)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono text-stone-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Paid To</label>
                  <input
                    type="text"
                    value={paidTo}
                    onChange={(e) => setPaidTo(e.target.value)}
                    placeholder="e.g. Landlord / Utility"
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as any)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900"
                  >
                    <option value="bank_transfer">Bank Transfer / NEFT</option>
                    <option value="upi">UPI / QR</option>
                    <option value="cash">Petty Cash</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setShowAddExpenseModal(false)}
                  className="px-3 py-1.5 bg-stone-100 text-stone-700 rounded text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingExpense}
                  className="px-3.5 py-1.5 bg-amber-600 text-white rounded text-xs font-semibold hover:bg-amber-700 disabled:bg-stone-300 cursor-pointer"
                >
                  {submittingExpense ? 'Saving...' : 'Record Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
