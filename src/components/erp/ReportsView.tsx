import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Product } from '../../types';
import { Download, AlertCircle, RefreshCw, Calendar } from 'lucide-react';

type ReportTab =
  | 'daily'
  | 'monthly'
  | 'category'
  | 'payments'
  | 'hsn'
  | 'returns'
  | 'outstanding'
  | 'aging'
  | 'dead_stock';

// Neutralize spreadsheet formula injection (CWE-1236) before CSV export
function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

type ReportsSummaryPayload = Awaited<ReturnType<typeof api.getShopReportsSummary>>;

export const ReportsView: React.FC = () => {
  const { currentOrg } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [summary, setSummary] = useState<ReportsSummaryPayload | null>(null);
  const [reportType, setReportType] = useState<ReportTab>('daily');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prodRes, sumRes] = await Promise.all([
        api.getShopProducts(currentOrg.id),
        api.getShopReportsSummary(currentOrg.id, {
          from: fromDate || undefined,
          to: toDate || undefined,
        }),
      ]);
      setProducts(prodRes.products || []);
      setSummary(sumRes);
    } catch (err: any) {
      setError(err.message || 'Failed to load business reports.');
    } finally {
      setLoading(false);
    }
  }, [currentOrg.id, fromDate, toDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const now = Date.now();
  const agingData = products.map((p) => {
    const createdMs = new Date(p.createdAt || p.lastMovedAt || now).getTime();
    const diffDays = Math.max(0, Math.floor((now - createdMs) / (1000 * 60 * 60 * 24)));
    let classification:
      | 'Fast Moving (<30d)'
      | 'Normal (30-60d)'
      | 'Slow (60-90d)'
      | 'Dead Stock (>90d)';
    if (diffDays <= 30) classification = 'Fast Moving (<30d)';
    else if (diffDays <= 60) classification = 'Normal (30-60d)';
    else if (diffDays <= 90) classification = 'Slow (60-90d)';
    else classification = 'Dead Stock (>90d)';
    return { ...p, ageDays: diffDays, classification };
  });

  const handleExportCSV = () => {
    const rows: string[] = [];
    if (reportType === 'daily' && summary) {
      rows.push(['Date', 'Bills', 'Taxable Value', 'GST', 'Total Sales', 'Amount Collected'].map(csvCell).join(','));
      summary.dailySales.forEach((d) => {
        rows.push([d.date, d.bills, d.taxable, d.gst, d.total, d.paid].map(csvCell).join(','));
      });
    } else if (reportType === 'monthly' && summary) {
      rows.push(['Month', 'Bills', 'Taxable Value', 'GST', 'Total Sales'].map(csvCell).join(','));
      summary.monthlySales.forEach((m) => {
        rows.push([m.month, m.bills, m.taxable, m.gst, m.total].map(csvCell).join(','));
      });
    } else if (reportType === 'category' && summary) {
      rows.push(['Category', 'Bills', 'Quantity', 'Taxable', 'GST', 'Total Sales'].map(csvCell).join(','));
      summary.categorySales.forEach((c) => {
        rows.push([c.category, c.bills, c.qty, c.taxable, c.gst, c.total].map(csvCell).join(','));
      });
    } else if (reportType === 'payments' && summary) {
      rows.push(['Payment Method', 'Transactions', 'Total Amount'].map(csvCell).join(','));
      summary.paymentMethodSales.forEach((p) => {
        rows.push([p.method, p.count, p.amount].map(csvCell).join(','));
      });
    } else if (reportType === 'hsn' && summary) {
      rows.push(['HSN Code', 'Description', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total GST'].map(csvCell).join(','));
      summary.hsnSummary.forEach((h) => {
        rows.push([h.hsnCode, h.description, h.taxable, h.cgst, h.sgst, h.igst || 0, h.totalGst].map(csvCell).join(','));
      });
    } else if (reportType === 'returns' && summary) {
      rows.push(
        ['Credit Note #', 'Invoice #', 'Customer', 'Type', 'Status', 'Refund Mode', 'Refund Amount', 'GST Reversed', 'Restocked', 'Reason']
          .map(csvCell)
          .join(',')
      );
      summary.returnsSummary.creditNotes.forEach((r) => {
        rows.push(
          [r.creditNoteNumber, r.invoiceNumber, r.customerName, r.returnType, r.status, r.refundMethod, r.refundAmount, r.gstReversed, r.restockApproved ? 'Yes' : 'No', r.reason]
            .map(csvCell)
            .join(',')
        );
      });
    } else if (reportType === 'outstanding' && summary) {
      rows.push(['Invoice #', 'Date', 'Customer', 'Phone', 'Grand Total', 'Paid', 'Balance Due', 'Age Days', 'Status'].map(csvCell).join(','));
      summary.outstandingBalances.forEach((o) => {
        rows.push([o.invoiceNumber, String(o.date).slice(0, 10), o.customerName, o.customerPhone, o.grandTotal, o.amountPaid, o.balanceDue, o.ageDays, o.paymentStatus].map(csvCell).join(','));
      });
    } else {
      rows.push(['SKU', 'Name', 'Category', 'Purity', 'Net Wt (g)', 'Stock', 'Age (Days)', 'Classification', 'Selling Price'].map(csvCell).join(','));
      const list = reportType === 'dead_stock' ? agingData.filter((i) => i.ageDays > 90 && i.status === 'available') : agingData;
      list.forEach((item) => {
        rows.push([item.sku, item.name, item.category, item.purity, item.netWeight, item.stockCount, item.ageDays, item.classification, item.sellingPrice].map(csvCell).join(','));
      });
    }

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sonar_${reportType}_report_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const TABS: Array<{ id: ReportTab; label: string }> = [
    { id: 'daily', label: 'Daily Sales' },
    { id: 'monthly', label: 'Monthly Sales' },
    { id: 'category', label: 'By Category' },
    { id: 'payments', label: 'Payment Methods' },
    { id: 'hsn', label: 'GST / HSN Summary' },
    { id: 'returns', label: 'Returns & Credit Notes' },
    { id: 'outstanding', label: 'Outstanding Dues' },
    { id: 'aging', label: 'Stock Aging' },
    { id: 'dead_stock', label: 'Slow Moving (>90d)' },
  ];

  const deadStockItems = agingData.filter((i) => i.ageDays > 90 && i.status === 'available');

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-[#0B0B0D] border border-[#D4AF37]/25 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-display text-[#FAF7F0] tracking-wide">
            Sales, GST &amp; Inventory Reports
          </h1>
          <p className="text-xs text-[#C8C2B8] mt-1">
            Live database reports for sales trends, CGST/SGST/IGST reconciliation, credit notes, outstanding dues, and stock aging.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 bg-[#141418] border border-[#282830] rounded-lg px-2.5 py-1.5 text-[#C8C2B8]">
            <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="bg-transparent text-[#FAF7F0] outline-none text-[11px]"
              aria-label="From date"
            />
            <span className="text-[#6E6A63]">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="bg-transparent text-[#FAF7F0] outline-none text-[11px]"
              aria-label="To date"
            />
          </div>
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#17171C] text-[#C8C2B8] hover:text-white border border-[#282830] cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={loadData}
            className="px-2.5 py-1.5 rounded-lg bg-[#17171C] hover:bg-[#22222A] text-[#E6C667] border border-[#282830] cursor-pointer"
            title="Refresh reports"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3.5 py-1.5 sonar-btn-gold rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-950/60 border border-rose-500/40 rounded-xl text-rose-100 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Strip */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-[#0B0B0D] p-3.5 rounded-xl border border-[#282830]">
            <span className="text-[10px] font-mono uppercase text-[#9A948A] block">Completed Sales</span>
            <span className="text-base font-bold font-mono text-emerald-400 tabular-nums">
              ₹{Math.round(summary.totalRevenue).toLocaleString('en-IN')}
            </span>
          </div>
          <div className="bg-[#0B0B0D] p-3.5 rounded-xl border border-[#282830]">
            <span className="text-[10px] font-mono uppercase text-[#9A948A] block">GST Collected</span>
            <span className="text-base font-bold font-mono text-[#E6C667] tabular-nums">
              ₹{Math.round(summary.totalGstCollected).toLocaleString('en-IN')}
            </span>
          </div>
          <div className="bg-[#0B0B0D] p-3.5 rounded-xl border border-[#282830]">
            <span className="text-[10px] font-mono uppercase text-[#9A948A] block">GST Reversed</span>
            <span className="text-base font-bold font-mono text-rose-300 tabular-nums">
              ₹{Math.round(summary.totalGstReversed || 0).toLocaleString('en-IN')}
            </span>
          </div>
          <div className="bg-[#0B0B0D] p-3.5 rounded-xl border border-[#282830]">
            <span className="text-[10px] font-mono uppercase text-[#9A948A] block">Net GST Payable</span>
            <span className="text-base font-bold font-mono text-sky-300 tabular-nums">
              ₹{Math.round(summary.netGstPayable).toLocaleString('en-IN')}
            </span>
          </div>
          <div className="bg-[#0B0B0D] p-3.5 rounded-xl border border-[#282830]">
            <span className="text-[10px] font-mono uppercase text-[#9A948A] block">Outstanding Dues</span>
            <span className="text-base font-bold font-mono text-amber-300 tabular-nums">
              ₹{Math.round(summary.receivables).toLocaleString('en-IN')}
            </span>
          </div>
          <div className="bg-[#0B0B0D] p-3.5 rounded-xl border border-[#282830]">
            <span className="text-[10px] font-mono uppercase text-[#9A948A] block">Stock Value</span>
            <span className="text-base font-bold font-mono text-[#FAF7F0] tabular-nums">
              ₹{Math.round(summary.stockValuation).toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      )}

      {/* Report Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-[#0B0B0D] p-1.5 rounded-xl border border-[#282830]">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setReportType(t.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              reportType === t.id
                ? 'bg-[#D4AF37] text-[#050506]'
                : 'text-[#C8C2B8] hover:text-[#FAF7F0] hover:bg-[#17171C]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Report Content */}
      <div className="bg-[#0B0B0D] rounded-xl border border-[#282830] overflow-hidden text-[#FAF7F0]">
        {loading ? (
          <div className="p-10 text-center text-xs text-[#9A948A]">Loading report data from database...</div>
        ) : reportType === 'daily' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#141418] border-b border-[#282830] text-[#D4AF37] font-mono text-[10px] uppercase">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3 text-right">Bills</th>
                  <th className="py-2.5 px-3 text-right">Taxable Value</th>
                  <th className="py-2.5 px-3 text-right">GST</th>
                  <th className="py-2.5 px-3 text-right">Total Sales</th>
                  <th className="py-2.5 px-3 text-right">Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E1E24]">
                {(summary?.dailySales || []).length === 0 ? (
                  <tr><td colSpan={6} className="py-8 text-center text-[#9A948A]">No sales found for this date range.</td></tr>
                ) : (
                  summary!.dailySales.map((d) => (
                    <tr key={d.date} className="hover:bg-[#141418]">
                      <td className="py-2.5 px-3 font-mono font-semibold">{d.date}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{d.bills}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">₹{Math.round(d.taxable).toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">₹{Math.round(d.gst).toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#E6C667] tabular-nums">₹{Math.round(d.total).toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-400 tabular-nums">₹{Math.round(d.paid).toLocaleString('en-IN')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : reportType === 'monthly' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#141418] border-b border-[#282830] text-[#D4AF37] font-mono text-[10px] uppercase">
                  <th className="py-2.5 px-3">Month</th>
                  <th className="py-2.5 px-3 text-right">Bills</th>
                  <th className="py-2.5 px-3 text-right">Taxable Value</th>
                  <th className="py-2.5 px-3 text-right">GST</th>
                  <th className="py-2.5 px-3 text-right">Total Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E1E24]">
                {(summary?.monthlySales || []).length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-[#9A948A]">No monthly sales records found.</td></tr>
                ) : (
                  summary!.monthlySales.map((m) => (
                    <tr key={m.month} className="hover:bg-[#141418]">
                      <td className="py-2.5 px-3 font-mono font-semibold">{m.month}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{m.bills}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">₹{Math.round(m.taxable).toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">₹{Math.round(m.gst).toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#E6C667] tabular-nums">₹{Math.round(m.total).toLocaleString('en-IN')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : reportType === 'category' ? (
          <div className="p-5 space-y-4">
            {(summary?.categorySales || []).length === 0 ? (
              <div className="py-6 text-center text-xs text-[#9A948A]">No category sales found for this date range.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {summary!.categorySales.map((c) => (
                  <div key={c.category} className="p-4 bg-[#141418] rounded-xl border border-[#282830] space-y-1">
                    <div className="text-xs font-bold uppercase font-mono text-[#E6C667]">
                      {c.category.replace('_', ' ')}
                    </div>
                    <div className="text-lg font-bold font-mono text-[#FAF7F0] tabular-nums">
                      ₹{Math.round(c.total).toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] text-[#9A948A] font-mono">
                      {c.bills} bills · {c.qty} pcs · GST ₹{Math.round(c.gst).toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : reportType === 'payments' ? (
          <div className="p-5 space-y-4">
            <div className="text-[11px] text-[#9A948A]">
              Showroom bookkeeping totals by recorded payment method. No external payment gateway connected.
            </div>
            {(summary?.paymentMethodSales || []).length === 0 ? (
              <div className="py-6 text-center text-xs text-[#9A948A]">No payments recorded in this date range.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {summary!.paymentMethodSales.map((p) => (
                  <div key={p.method} className="p-4 bg-[#141418] rounded-xl border border-[#282830] flex items-center justify-between">
                    <div>
                      <div className="text-xs font-mono font-bold uppercase text-[#E6C667]">
                        {p.method.replace(/_/g, ' ')}
                      </div>
                      <div className="text-[11px] text-[#9A948A]">{p.count} transactions</div>
                    </div>
                    <div className="text-base font-bold font-mono text-[#FAF7F0] tabular-nums">
                      ₹{Math.round(p.amount).toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : reportType === 'hsn' ? (
          <div className="space-y-4">
            {summary && (
              <div className="p-4 bg-[#141418] border-b border-[#282830] grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-[#9A948A] block">CGST Collected</span>
                  <span className="font-bold">₹{Math.round(summary.cgstCollected || 0).toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#9A948A] block">SGST Collected</span>
                  <span className="font-bold">₹{Math.round(summary.sgstCollected || 0).toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#9A948A] block">IGST Collected</span>
                  <span className="font-bold">₹{Math.round(summary.igstCollected || 0).toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#9A948A] block">Less: ITC &amp; Reversed</span>
                  <span className="font-bold text-rose-300">
                    - ₹{Math.round((summary.totalItc || 0) + (summary.totalGstReversed || 0)).toLocaleString('en-IN')}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#9A948A] block">Net GST Payable</span>
                  <span className="font-bold text-[#E6C667]">₹{Math.round(summary.netGstPayable).toLocaleString('en-IN')}</span>
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#141418] border-b border-[#282830] text-[#D4AF37] font-mono text-[10px] uppercase">
                    <th className="py-2.5 px-3">HSN Code</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 text-right">Taxable</th>
                    <th className="py-2.5 px-3 text-right">CGST</th>
                    <th className="py-2.5 px-3 text-right">SGST</th>
                    <th className="py-2.5 px-3 text-right">IGST</th>
                    <th className="py-2.5 px-3 text-right">Total GST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E1E24]">
                  {(summary?.hsnSummary || []).length === 0 ? (
                    <tr><td colSpan={7} className="py-8 text-center text-[#9A948A]">No GST HSN rows for this period.</td></tr>
                  ) : (
                    summary!.hsnSummary.map((row) => (
                      <tr key={row.hsnCode} className="hover:bg-[#141418]">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#E6C667]">{row.hsnCode}</td>
                        <td className="py-2.5 px-3 text-[#C8C2B8]">{row.description}</td>
                        <td className="py-2.5 px-3 text-right font-mono">₹{Math.round(row.taxable).toLocaleString('en-IN')}</td>
                        <td className="py-2.5 px-3 text-right font-mono">₹{Math.round(row.cgst).toLocaleString('en-IN')}</td>
                        <td className="py-2.5 px-3 text-right font-mono">₹{Math.round(row.sgst).toLocaleString('en-IN')}</td>
                        <td className="py-2.5 px-3 text-right font-mono">₹{Math.round(row.igst || 0).toLocaleString('en-IN')}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-[#FAF7F0]">₹{Math.round(row.totalGst).toLocaleString('en-IN')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : reportType === 'returns' ? (
          <div className="space-y-4">
            {summary && (
              <div className="p-4 bg-[#141418] border-b border-[#282830] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-[#9A948A] block">Approved Returns</span>
                  <span className="font-bold">{summary.returnsSummary.approvedCount}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#9A948A] block">Pending Approval</span>
                  <span className="font-bold text-amber-300">{summary.returnsSummary.pendingCount}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#9A948A] block">Total Refunded</span>
                  <span className="font-bold text-rose-300">
                    ₹{Math.round(summary.returnsSummary.totalRefundAmount).toLocaleString('en-IN')}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#9A948A] block">GST Reversed</span>
                  <span className="font-bold text-[#E6C667]">
                    ₹{Math.round(summary.returnsSummary.totalGstReversed).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#141418] border-b border-[#282830] text-[#D4AF37] font-mono text-[10px] uppercase">
                    <th className="py-2.5 px-3">Credit Note #</th>
                    <th className="py-2.5 px-3">Invoice / Customer</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Refund</th>
                    <th className="py-2.5 px-3 text-right">GST Reversed</th>
                    <th className="py-2.5 px-3">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E1E24]">
                  {(summary?.returnsSummary.creditNotes || []).length === 0 ? (
                    <tr><td colSpan={7} className="py-8 text-center text-[#9A948A]">No returns or credit notes found.</td></tr>
                  ) : (
                    summary!.returnsSummary.creditNotes.map((r) => (
                      <tr key={r.id} className="hover:bg-[#141418]">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#E6C667]">{r.creditNoteNumber}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-mono">{r.invoiceNumber}</div>
                          <div className="text-[10px] text-[#9A948A]">{r.customerName}</div>
                        </td>
                        <td className="py-2.5 px-3 uppercase font-mono text-[10px]">{r.returnType}</td>
                        <td className="py-2.5 px-3 uppercase font-mono text-[10px]">{r.status}</td>
                        <td className="py-2.5 px-3 text-right font-mono">₹{Math.round(r.refundAmount).toLocaleString('en-IN')}</td>
                        <td className="py-2.5 px-3 text-right font-mono">₹{Math.round(r.gstReversed).toLocaleString('en-IN')}</td>
                        <td className="py-2.5 px-3 text-[#C8C2B8]">{r.reason}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : reportType === 'outstanding' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#141418] border-b border-[#282830] text-[#D4AF37] font-mono text-[10px] uppercase">
                  <th className="py-2.5 px-3">Invoice #</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 px-3 text-right">Paid</th>
                  <th className="py-2.5 px-3 text-right">Balance Due</th>
                  <th className="py-2.5 px-3 text-right">Age (Days)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E1E24]">
                {(summary?.outstandingBalances || []).length === 0 ? (
                  <tr><td colSpan={6} className="py-8 text-center text-[#9A948A]">No outstanding customer balances.</td></tr>
                ) : (
                  summary!.outstandingBalances.map((o) => (
                    <tr key={o.saleId} className="hover:bg-[#141418]">
                      <td className="py-2.5 px-3 font-mono font-bold text-[#E6C667]">{o.invoiceNumber}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold">{o.customerName}</div>
                        <div className="text-[10px] font-mono text-[#9A948A]">{o.customerPhone}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">₹{Math.round(o.grandTotal).toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-400">₹{Math.round(o.amountPaid).toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-300">₹{Math.round(o.balanceDue).toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{o.ageDays}d</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#141418] border-b border-[#282830] text-[#D4AF37] font-mono text-[10px] uppercase">
                  <th className="py-2.5 px-3">Product / SKU</th>
                  <th className="py-2.5 px-3">Category &amp; Purity</th>
                  <th className="py-2.5 px-3 text-right">Net Wt</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-3 text-right">Age</th>
                  <th className="py-2.5 px-3 text-right">Selling Value</th>
                  <th className="py-2.5 px-3">Classification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E1E24]">
                {(reportType === 'dead_stock' ? deadStockItems : agingData).map((item) => (
                  <tr key={item.id} className="hover:bg-[#141418]">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold">{item.name}</div>
                      <div className="text-[10px] text-[#9A948A] font-mono">{item.sku}</div>
                    </td>
                    <td className="py-2.5 px-3 capitalize text-[#C8C2B8]">
                      {item.category} ({item.purity})
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{item.netWeight}g</td>
                    <td className="py-2.5 px-3 text-right font-mono">{item.stockCount}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold">{item.ageDays}d</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                      ₹{Math.round(item.sellingPrice).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded uppercase ${
                          item.classification.includes('Dead')
                            ? 'bg-rose-950 text-rose-300 border border-rose-500/30'
                            : item.classification.includes('Slow')
                            ? 'bg-amber-950 text-amber-300 border border-amber-500/30'
                            : 'bg-emerald-950 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {item.classification}
                      </span>
                    </td>
                  </tr>
                ))}
                {reportType === 'dead_stock' && deadStockItems.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#9A948A]">
                      No slow-moving stock older than 90 days found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
