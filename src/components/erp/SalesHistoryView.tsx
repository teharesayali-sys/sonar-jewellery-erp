import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Sale, SaleReturnRecord, PaymentMethodType } from '../../types';
import { InvoiceModal } from './InvoiceModal';
import { downloadInvoicePdf, downloadCreditNotePdf } from '../../utils/invoicePdf';
import {
  Search,
  FileText,
  Download,
  Printer,
  RotateCcw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  IndianRupee,
  RefreshCw,
  X,
  Clock,
  Receipt,
} from 'lucide-react';

interface SalesHistoryViewProps {
  embedded?: boolean;
  onSaleUpdated?: () => void;
}

export const SalesHistoryView: React.FC<SalesHistoryViewProps> = ({
  embedded = false,
  onSaleUpdated,
}) => {
  const { currentShop, currentUser } = useAuth();
  const shopId = currentShop?.id || 'shop_tehare';
  const role = currentUser.role;
  const isOwnerOrManager = role === 'owner' || role === 'manager' || role === 'platform_admin';
  const isCaReadOnly = role === 'ca';
  const canProcessPayments = isOwnerOrManager || role === 'salesperson';

  const [subTab, setSubTab] = useState<'invoices' | 'returns'>('invoices');
  const [sales, setSales] = useState<Sale[]>([]);
  const [returns, setReturns] = useState<SaleReturnRecord[]>([]);
  const [invoiceTerms, setInvoiceTerms] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [docTypeFilter, setDocTypeFilter] = useState('all');

  // Viewer Modal
  const [activeInvoice, setActiveInvoice] = useState<Sale | null>(null);
  const [activeInvoiceMode, setActiveInvoiceMode] = useState<'a4' | 'thermal'>('a4');
  const [activeInvoiceTab, setActiveInvoiceTab] = useState<'invoice' | 'credit_note'>('invoice');

  // Collect Due Modal
  const [dueSale, setDueSale] = useState<Sale | null>(null);
  const [dueMethod, setDueMethod] = useState<PaymentMethodType>('upi');
  const [dueAmount, setDueAmount] = useState<string>('');
  const [dueRef, setDueRef] = useState<string>('');
  const [savingDue, setSavingDue] = useState(false);

  // Return / Cancel Modal
  const [returnSale, setReturnSale] = useState<Sale | null>(null);
  const [returnType, setReturnType] = useState<'return' | 'cancellation'>('return');
  const [returnReason, setReturnReason] = useState('');
  const [refundMethod, setRefundMethod] = useState<string>('cash');
  const [restockApproved, setRestockApproved] = useState(true);
  const [selectedItems, setSelectedItems] = useState<Record<string, { checked: boolean; qty: number }>>({});
  const [savingReturn, setSavingReturn] = useState(false);

  // Approval / Rejection state
  const [actionReturnId, setActionReturnId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [salesRes, returnsRes, settingsRes] = await Promise.all([
        api.getShopSales(shopId, {
          search: search.trim() || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
          paymentStatus: paymentFilter,
          saleStatus: statusFilter,
          docType: docTypeFilter,
        }),
        api.getShopReturns(shopId).catch(() => ({ returns: [] })),
        api.getShopSettings(shopId).catch(() => ({ taxSettings: null })),
      ]);
      setSales(salesRes.sales || []);
      setReturns(returnsRes.returns || []);
      if (settingsRes.taxSettings?.invoiceTerms) {
        setInvoiceTerms(settingsRes.taxSettings.invoiceTerms);
      }
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to load sales history.' });
    } finally {
      setLoading(false);
    }
  }, [shopId, search, fromDate, toDate, paymentFilter, statusFilter, docTypeFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openReturnModal = (sale: Sale, type: 'return' | 'cancellation' = 'return') => {
    setReturnSale(sale);
    setReturnType(type);
    setReturnReason('');
    setRefundMethod('cash');
    setRestockApproved(true);
    const init: Record<string, { checked: boolean; qty: number }> = {};
    (sale.items || []).forEach((it) => {
      init[it.productId] = { checked: true, qty: Number(it.quantity || 1) };
    });
    setSelectedItems(init);
  };

  const handleCollectDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dueSale) return;
    const amt = Number(dueAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setBanner({ type: 'error', msg: 'Enter a valid payment amount greater than zero.' });
      return;
    }
    setSavingDue(true);
    setBanner(null);
    try {
      await api.recordSalePayment(shopId, dueSale.id, {
        method: dueMethod,
        amount: amt,
        referenceNumber: dueRef.trim() || undefined,
      });
      setBanner({ type: 'success', msg: `Recorded ₹${amt.toLocaleString('en-IN')} payment for ${dueSale.invoiceNumber}.` });
      setDueSale(null);
      setDueAmount('');
      setDueRef('');
      await loadData();
      onSaleUpdated?.();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to record payment.' });
    } finally {
      setSavingDue(false);
    }
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnSale) return;
    if (!returnReason.trim()) {
      setBanner({ type: 'error', msg: 'Please enter a reason for this return or cancellation.' });
      return;
    }

    const returnedItems =
      returnType === 'cancellation'
        ? undefined
        : Object.entries(selectedItems)
            .filter(([, cfg]) => cfg.checked && cfg.qty > 0)
            .map(([productId, cfg]) => ({ productId, quantity: cfg.qty }));

    if (returnType === 'return' && (!returnedItems || returnedItems.length === 0)) {
      setBanner({ type: 'error', msg: 'Select at least one item to return.' });
      return;
    }

    setSavingReturn(true);
    setBanner(null);
    try {
      if (isOwnerOrManager) {
        const res = await api.returnShopSale(shopId, returnSale.id, {
          returnType,
          reason: returnReason.trim(),
          refundMethod,
          restockApproved,
          returnedItems,
        });
        setBanner({
          type: 'success',
          msg: `Processed ${returnType} for ${returnSale.invoiceNumber}. Credit Note ${res.saleReturn?.creditNoteNumber} issued.`,
        });
      } else {
        const res = await api.requestSaleReturn(shopId, returnSale.id, {
          returnType,
          reason: returnReason.trim(),
          refundMethod,
          restockApproved,
          returnedItems,
        });
        setBanner({
          type: 'success',
          msg: `Return request ${res.saleReturn?.creditNoteNumber} submitted for manager approval.`,
        });
      }
      setReturnSale(null);
      await loadData();
      onSaleUpdated?.();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to process return.' });
    } finally {
      setSavingReturn(false);
    }
  };

  const handleApproveReturn = async (ret: SaleReturnRecord) => {
    setActionReturnId(ret.id);
    setBanner(null);
    try {
      const res = await api.approveSaleReturn(shopId, ret.id, {
        restockApproved: ret.restockApproved,
        refundMethod: ret.refundMethod,
      });
      setBanner({
        type: 'success',
        msg: `Approved Credit Note ${res.saleReturn?.creditNoteNumber}. Inventory & GST reversal updated.`,
      });
      await loadData();
      onSaleUpdated?.();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to approve return.' });
    } finally {
      setActionReturnId(null);
    }
  };

  const handleRejectReturn = async (ret: SaleReturnRecord) => {
    setActionReturnId(ret.id);
    setBanner(null);
    try {
      await api.rejectSaleReturn(shopId, ret.id, 'Rejected by reviewer');
      setBanner({ type: 'success', msg: `Rejected return request ${ret.creditNoteNumber}.` });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to reject return.' });
    } finally {
      setActionReturnId(null);
    }
  };

  const pendingReturnsCount = returns.filter((r) => r.status === 'pending').length;
  const shopInfo = {
    name: currentShop?.name,
    address: currentShop?.address,
    city: currentShop?.city,
    state: currentShop?.state,
    pincode: currentShop?.pincode,
    phone: currentShop?.phone,
    email: currentShop?.email,
    gstin: currentShop?.gstin,
    pan: currentShop?.pan,
  };

  const openCreditNoteForReturn = async (ret: SaleReturnRecord) => {
    try {
      const res = await api.getSaleDetails(shopId, ret.saleId);
      setActiveInvoice(res.sale);
      setActiveInvoiceMode('a4');
      setActiveInvoiceTab('credit_note');
    } catch {
      downloadCreditNotePdf(ret, null, shopInfo);
    }
  };

  return (
    <div className="space-y-4">
      {!embedded && (
        <div className="bg-[#0B0B0D] border border-[#D4AF37]/25 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#FAF7F0] tracking-wide">
              Invoices, Sales History &amp; Credit Notes
            </h1>
            <p className="text-xs text-[#C8C2B8] mt-1">
              {isCaReadOnly
                ? 'Read-only audit register for invoices, tax splits, returns, and credit notes.'
                : 'Search invoices, print A4 or 80mm receipts, collect balances, and manage returns.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-3.5 py-2 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#282830] text-[#E6C667] text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      )}

      {banner && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center justify-between gap-2 border ${
            banner.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-100'
              : 'bg-rose-950/60 border-rose-500/40 text-rose-100'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            )}
            <span>{banner.msg}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-[#0B0B0D] p-1 rounded-xl border border-[#282830]">
          <button
            type="button"
            onClick={() => setSubTab('invoices')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              subTab === 'invoices' ? 'bg-[#D4AF37] text-[#050506]' : 'text-[#C8C2B8] hover:text-[#FAF7F0]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            All Invoices ({sales.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('returns')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              subTab === 'returns' ? 'bg-[#D4AF37] text-[#050506]' : 'text-[#C8C2B8] hover:text-[#FAF7F0]'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Returns &amp; Credit Notes ({returns.length})
            {pendingReturnsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-amber-500 text-[#050506] font-bold">
                {pendingReturnsCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {subTab === 'invoices' ? (
        <div className="space-y-3">
          {/* Filter bar */}
          <div className="bg-[#0B0B0D] border border-[#282830] rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
            <div className="relative lg:col-span-2">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#8A857C]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice #, customer, phone, CN#..."
                className="w-full pl-8 pr-3 py-2 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg text-[#FAF7F0] outline-none"
              />
            </div>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg px-2.5 py-2 text-[#FAF7F0] outline-none"
              aria-label="From date"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg px-2.5 py-2 text-[#FAF7F0] outline-none"
              aria-label="To date"
            />
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg px-2.5 py-2 text-[#FAF7F0] outline-none"
            >
              <option value="all">All Payment Status</option>
              <option value="paid">Paid</option>
              <option value="partial">Partial</option>
              <option value="unpaid">Unpaid</option>
            </select>
            <div className="flex gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="flex-1 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg px-2 py-2 text-[#FAF7F0] outline-none"
              >
                <option value="all">All Status</option>
                <option value="completed">Completed</option>
                <option value="partially_returned">Partially Returned</option>
                <option value="returned">Returned</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <select
                value={docTypeFilter}
                onChange={(e) => setDocTypeFilter(e.target.value)}
                className="w-24 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg px-2 py-2 text-[#FAF7F0] outline-none"
              >
                <option value="all">All Docs</option>
                <option value="gst">GST</option>
                <option value="estimate">Estimate</option>
              </select>
            </div>
          </div>

          {/* Invoices Table */}
          <div className="bg-[#0B0B0D] border border-[#282830] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#141418] border-b border-[#282830] text-[#D4AF37] font-mono text-[10px] uppercase">
                    <th className="py-3 px-3">Invoice / Type</th>
                    <th className="py-3 px-3">Customer</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3 text-right">Items</th>
                    <th className="py-3 px-3 text-right">Grand Total</th>
                    <th className="py-3 px-3 text-right">Paid / Due</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Staff</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E1E24] text-[#FAF7F0]">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-[#9A948A]">
                        Loading invoices...
                      </td>
                    </tr>
                  ) : sales.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-[#9A948A]">
                        No invoices match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    sales.map((s) => {
                      const canReturn =
                        !isCaReadOnly &&
                        (s.saleStatus === 'completed' || s.saleStatus === 'partially_returned' || !s.saleStatus);
                      return (
                        <tr key={s.id} className="hover:bg-[#141418]/70">
                          <td className="py-3 px-3">
                            <div className="font-mono font-bold text-[#E6C667]">{s.invoiceNumber}</div>
                            <div className="text-[10px] font-mono text-[#9A948A]">
                              {s.isTaxApplicable === false ? 'Estimate Memo' : s.isInterState ? 'GST (IGST)' : 'GST Invoice'}
                            </div>
                            {s.creditNoteNumber && (
                              <div className="text-[10px] font-mono text-rose-300 mt-0.5">
                                CN: {s.creditNoteNumber}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-[#FAF7F0]">{s.customerName}</div>
                            <div className="text-[10px] font-mono text-[#9A948A]">{s.customerPhone}</div>
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] text-[#C8C2B8]">
                            {new Date(s.date).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </td>
                          <td className="py-3 px-3 text-right font-mono">{(s.items || []).length}</td>
                          <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">
                            ₹{Math.round(Number(s.grandTotal || 0)).toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            <div className="text-emerald-400">
                              ₹{Math.round(Number(s.amountPaid || 0)).toLocaleString('en-IN')}
                            </div>
                            {Number(s.balanceDue || 0) > 0 && (
                              <div className="text-[10px] text-amber-300">
                                Due ₹{Math.round(Number(s.balanceDue || 0)).toLocaleString('en-IN')}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 space-y-1">
                            <span
                              className={`inline-block text-[10px] font-mono uppercase px-1.5 py-0.5 rounded font-semibold ${
                                s.paymentStatus === 'paid'
                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/30'
                                  : s.paymentStatus === 'partial'
                                  ? 'bg-amber-950 text-amber-300 border border-amber-500/30'
                                  : 'bg-rose-950 text-rose-300 border border-rose-500/30'
                              }`}
                            >
                              {s.paymentStatus}
                            </span>
                            {s.saleStatus && s.saleStatus !== 'completed' && (
                              <div className="text-[10px] font-mono uppercase text-rose-300">
                                {s.saleStatus.replace(/_/g, ' ')}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-[11px] text-[#C8C2B8]">{s.salespersonName}</td>
                          <td className="py-3 px-3">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                title="View / Print A4 Invoice"
                                onClick={() => {
                                  setActiveInvoice(s);
                                  setActiveInvoiceMode('a4');
                                  setActiveInvoiceTab('invoice');
                                }}
                                className="p-1.5 rounded-lg bg-[#17171C] hover:bg-[#22222A] text-[#E6C667] cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="80mm Thermal Receipt"
                                onClick={() => {
                                  setActiveInvoice(s);
                                  setActiveInvoiceMode('thermal');
                                  setActiveInvoiceTab('invoice');
                                }}
                                className="p-1.5 rounded-lg bg-[#17171C] hover:bg-[#22222A] text-[#C8C2B8] cursor-pointer"
                              >
                                <Receipt className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Download PDF"
                                onClick={() => downloadInvoicePdf(s, shopInfo, { mode: 'a4', invoiceTerms })}
                                className="p-1.5 rounded-lg bg-[#17171C] hover:bg-[#22222A] text-[#E6C667] cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              {canProcessPayments &&
                                Number(s.balanceDue || 0) > 0 &&
                                (s.saleStatus === 'completed' || s.saleStatus === 'partially_returned' || !s.saleStatus) && (
                                  <button
                                    type="button"
                                    title="Collect Balance Payment"
                                    onClick={() => {
                                      setDueSale(s);
                                      setDueAmount(String(Math.round(Number(s.balanceDue || 0))));
                                      setDueMethod('upi');
                                      setDueRef('');
                                    }}
                                    className="px-2 py-1 rounded-lg bg-emerald-900/60 hover:bg-emerald-800/70 border border-emerald-500/30 text-emerald-200 text-[10px] font-semibold flex items-center gap-0.5 cursor-pointer"
                                  >
                                    <IndianRupee className="w-3 h-3" />
                                    Pay
                                  </button>
                                )}
                              {canReturn && (
                                <button
                                  type="button"
                                  title={isOwnerOrManager ? 'Return / Cancel Invoice' : 'Request Return Approval'}
                                  onClick={() => openReturnModal(s, 'return')}
                                  className="px-2 py-1 rounded-lg bg-rose-950/70 hover:bg-rose-900/70 border border-rose-500/30 text-rose-200 text-[10px] font-semibold flex items-center gap-0.5 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  {isOwnerOrManager ? 'Return' : 'Req'}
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
          </div>
        </div>
      ) : (
        /* Returns & Credit Notes Table */
        <div className="bg-[#0B0B0D] border border-[#282830] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#141418] border-b border-[#282830] text-[#D4AF37] font-mono text-[10px] uppercase">
                  <th className="py-3 px-3">Credit Note #</th>
                  <th className="py-3 px-3">Invoice / Customer</th>
                  <th className="py-3 px-3">Type &amp; Reason</th>
                  <th className="py-3 px-3 text-right">Refund</th>
                  <th className="py-3 px-3 text-right">GST Reversed</th>
                  <th className="py-3 px-3">Restock</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E1E24] text-[#FAF7F0]">
                {returns.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[#9A948A]">
                      No returns, cancellations, or credit notes recorded yet.
                    </td>
                  </tr>
                ) : (
                  returns.map((r) => (
                    <tr key={r.id} className="hover:bg-[#141418]/70">
                      <td className="py-3 px-3 font-mono font-bold text-[#E6C667]">
                        {r.creditNoteNumber || (
                          <span className="text-amber-300 text-[10px] uppercase">Pending Approval</span>
                        )}
                        <div className="text-[10px] text-[#9A948A] font-normal">
                          {new Date(r.createdAt).toLocaleDateString('en-IN')}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono text-[#FAF7F0]">{r.invoiceNumber || r.saleId}</div>
                        <div className="text-[10px] text-[#9A948A]">{r.customerName}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="uppercase font-mono text-[10px] text-[#E6C667]">{r.returnType}</div>
                        <div className="text-[11px] text-[#C8C2B8] max-w-xs truncate">{r.reason}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <div className="font-bold">₹{Math.round(Number(r.refundAmount || 0)).toLocaleString('en-IN')}</div>
                        <div className="text-[10px] text-[#9A948A] uppercase">
                          {String(r.refundMethod || 'cash').replace(/_/g, ' ')}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        ₹{Math.round(Number(r.gstReversed || 0)).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3 text-[11px]">
                        {r.restockApproved ? (
                          <span className="text-emerald-400">Yes</span>
                        ) : (
                          <span className="text-[#9A948A]">No</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-mono uppercase px-2 py-0.5 rounded font-semibold ${
                            r.status === 'approved'
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/30'
                              : r.status === 'pending'
                              ? 'bg-amber-950 text-amber-300 border border-amber-500/30'
                              : 'bg-rose-950 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {r.status === 'pending' && <Clock className="w-2.5 h-2.5" />}
                          {r.status}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openCreditNoteForReturn(r)}
                            className="px-2 py-1 rounded bg-[#17171C] hover:bg-[#22222A] text-[#E6C667] text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            CN
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadCreditNotePdf(r, null, shopInfo)}
                            className="p-1.5 rounded bg-[#17171C] hover:bg-[#22222A] text-[#E6C667] cursor-pointer"
                            title="Download Credit Note PDF"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                          {isOwnerOrManager && r.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                disabled={actionReturnId === r.id}
                                onClick={() => handleApproveReturn(r)}
                                className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={actionReturnId === r.id}
                                onClick={() => handleRejectReturn(r)}
                                className="px-2 py-1 rounded bg-rose-700 hover:bg-rose-600 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <XCircle className="w-3 h-3" />
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Collect Due Modal */}
      {dueSale && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0D0D10] border border-[#D4AF37]/35 rounded-2xl max-w-md w-full p-5 text-[#FAF7F0] space-y-4">
            <div className="flex items-center justify-between border-b border-[#282830] pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#E6C667]">Collect Balance Payment</h3>
                <p className="text-[11px] text-[#9A948A] font-mono">
                  {dueSale.invoiceNumber} · Due ₹{Math.round(Number(dueSale.balanceDue || 0)).toLocaleString('en-IN')}
                </p>
              </div>
              <button type="button" onClick={() => setDueSale(null)} className="text-[#9A948A] hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCollectDue} className="space-y-3 text-xs">
              <div>
                <label className="block text-[#C8C2B8] mb-1">Payment Method</label>
                <select
                  value={dueMethod}
                  onChange={(e) => setDueMethod(e.target.value as PaymentMethodType)}
                  className="w-full bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 text-[#FAF7F0]"
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="credit">Customer Store Credit</option>
                </select>
              </div>
              <div>
                <label className="block text-[#C8C2B8] mb-1">Amount (₹)</label>
                <input
                  type="number"
                  min={1}
                  max={Math.round(Number(dueSale.balanceDue || 0))}
                  value={dueAmount}
                  onChange={(e) => setDueAmount(e.target.value)}
                  className="w-full bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 font-mono text-[#FAF7F0]"
                  required
                />
              </div>
              <div>
                <label className="block text-[#C8C2B8] mb-1">Reference / UTR (Optional)</label>
                <input
                  type="text"
                  value={dueRef}
                  onChange={(e) => setDueRef(e.target.value)}
                  placeholder="UPI txn ID, card auth, cheque #"
                  className="w-full bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 font-mono text-[#FAF7F0]"
                />
              </div>
              <p className="text-[10px] text-[#9A948A] bg-[#141418] border border-[#282830] rounded-lg p-2">
                Bookkeeping entry only — no external payment gateway is connected.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDueSale(null)}
                  className="px-4 py-2 rounded-lg bg-[#17171C] text-[#C8C2B8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDue}
                  className="px-4 py-2 rounded-lg sonar-btn-gold cursor-pointer disabled:opacity-50"
                >
                  {savingDue ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Return / Cancellation Modal */}
      {returnSale && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0D0D10] border border-[#D4AF37]/35 rounded-2xl max-w-lg w-full p-5 text-[#FAF7F0] space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-[#282830] pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#E6C667]">
                  {isOwnerOrManager ? 'Process Return / Cancellation' : 'Request Return Approval'}
                </h3>
                <p className="text-[11px] text-[#9A948A] font-mono">
                  {returnSale.invoiceNumber} · {returnSale.customerName}
                </p>
              </div>
              <button type="button" onClick={() => setReturnSale(null)} className="text-[#9A948A] hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReturn} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReturnType('return')}
                  className={`py-2 rounded-lg border font-semibold cursor-pointer ${
                    returnType === 'return'
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E6C667]'
                      : 'bg-[#141418] border-[#282830] text-[#9A948A]'
                  }`}
                >
                  Partial / Full Return
                </button>
                <button
                  type="button"
                  onClick={() => setReturnType('cancellation')}
                  className={`py-2 rounded-lg border font-semibold cursor-pointer ${
                    returnType === 'cancellation'
                      ? 'bg-rose-950/70 border-rose-500 text-rose-200'
                      : 'bg-[#141418] border-[#282830] text-[#9A948A]'
                  }`}
                >
                  Full Cancellation
                </button>
              </div>

              {returnType === 'return' && (
                <div className="space-y-2 max-h-48 overflow-y-auto bg-[#141418] p-3 rounded-lg border border-[#282830]">
                  <div className="text-[10px] font-mono uppercase text-[#9A948A]">Select Items &amp; Qty</div>
                  {(returnSale.items || []).map((it) => {
                    const maxQty = Number(it.quantity || 1);
                    const cfg = selectedItems[it.productId] || { checked: false, qty: maxQty };
                    return (
                      <div key={it.productId} className="flex items-center justify-between gap-2 py-1 border-b border-[#1E1E24] last:border-0">
                        <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cfg.checked}
                            onChange={(e) =>
                              setSelectedItems((prev) => ({
                                ...prev,
                                [it.productId]: { ...cfg, checked: e.target.checked },
                              }))
                            }
                            className="accent-[#D4AF37]"
                          />
                          <div className="truncate">
                            <div className="font-semibold truncate">{it.productName}</div>
                            <div className="text-[10px] font-mono text-[#9A948A]">
                              {it.sku} · ₹{Math.round(Number(it.totalAmount || 0)).toLocaleString('en-IN')}
                            </div>
                          </div>
                        </label>
                        {cfg.checked && maxQty > 1 && (
                          <input
                            type="number"
                            min={1}
                            max={maxQty}
                            value={cfg.qty}
                            onChange={(e) =>
                              setSelectedItems((prev) => ({
                                ...prev,
                                [it.productId]: {
                                  ...cfg,
                                  qty: Math.min(maxQty, Math.max(1, Number(e.target.value) || 1)),
                                },
                              }))
                            }
                            className="w-16 bg-[#0B0B0D] border border-[#282830] rounded px-2 py-1 text-right font-mono"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#C8C2B8] mb-1">Refund Method</label>
                  <select
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value)}
                    className="w-full bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 text-[#FAF7F0]"
                  >
                    <option value="cash">Cash Refund</option>
                    <option value="upi">UPI Refund</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="card">Card Reversal</option>
                    <option value="store_credit">Issue Store Credit</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 mt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={restockApproved}
                    onChange={(e) => setRestockApproved(e.target.checked)}
                    className="accent-[#D4AF37]"
                  />
                  <span>Restock returned items</span>
                </label>
              </div>

              <div>
                <label className="block text-[#C8C2B8] mb-1">Reason *</label>
                <textarea
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  rows={2}
                  required
                  placeholder="Size exchange, design upgrade, billing correction..."
                  className="w-full bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 text-[#FAF7F0] outline-none focus:border-[#D4AF37]"
                />
              </div>

              {!isOwnerOrManager && (
                <p className="text-[11px] text-amber-200 bg-amber-950/50 border border-amber-500/30 rounded-lg p-2.5">
                  Salesperson requests stay pending until an Owner or Manager approves. No stock or refund is moved yet.
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReturnSale(null)}
                  className="px-4 py-2 rounded-lg bg-[#17171C] text-[#C8C2B8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingReturn}
                  className="px-4 py-2 rounded-lg sonar-btn-gold cursor-pointer disabled:opacity-50"
                >
                  {savingReturn
                    ? 'Submitting...'
                    : isOwnerOrManager
                    ? 'Issue Credit Note & Process'
                    : 'Submit Return Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Invoice / Credit Note Viewer */}
      {activeInvoice && (
        <InvoiceModal
          sale={activeInvoice}
          shop={shopInfo}
          shopId={shopId}
          invoiceTerms={invoiceTerms}
          initialMode={activeInvoiceMode}
          initialTab={activeInvoiceTab}
          onClose={() => setActiveInvoice(null)}
        />
      )}
    </div>
  );
};
