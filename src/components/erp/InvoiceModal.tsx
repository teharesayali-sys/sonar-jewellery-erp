import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { Sale, SaleReturnRecord } from '../../types';
import { SonarLogo, SonarPoweredBadge } from '../common/SonarBrand';
import {
  downloadInvoicePdf,
  downloadCreditNotePdf,
  InvoiceShopInfo,
} from '../../utils/invoicePdf';
import { Printer, Download, X, FileText, Receipt, RotateCcw } from 'lucide-react';

interface InvoiceModalProps {
  sale: Sale;
  shop: InvoiceShopInfo;
  shopId: string;
  invoiceTerms?: string;
  initialMode?: 'a4' | 'thermal';
  initialTab?: 'invoice' | 'credit_note';
  returns?: SaleReturnRecord[];
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  sale,
  shop,
  shopId,
  invoiceTerms,
  initialMode = 'a4',
  initialTab = 'invoice',
  returns: initialReturns,
  onClose,
}) => {
  const [mode, setMode] = useState<'a4' | 'thermal'>(initialMode);
  const [tab, setTab] = useState<'invoice' | 'credit_note'>(initialTab);
  const [returnsList, setReturnsList] = useState<SaleReturnRecord[]>(initialReturns || []);
  const [selectedReturnIdx, setSelectedReturnIdx] = useState(0);

  useEffect(() => {
    if (initialReturns) {
      setReturnsList(initialReturns);
      return;
    }
    if (!sale?.id || !shopId) return;
    let active = true;
    api
      .getSaleDetails(shopId, sale.id)
      .then((res) => {
        if (active && Array.isArray(res.returns)) {
          setReturnsList(res.returns);
        }
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, [sale?.id, shopId, initialReturns]);

  const isTax = sale.isTaxApplicable !== false;
  const isInterState = Boolean(sale.isInterState || Number(sale.igstTotal || 0) > 0);
  const cgst = Number(sale.cgstTotal ?? (isInterState ? 0 : Math.round(Number(sale.gstTotal || 0) / 2)));
  const sgst = Number(sale.sgstTotal ?? (isInterState ? 0 : Number(sale.gstTotal || 0) - cgst));
  const igst = Number(sale.igstTotal ?? (isInterState ? Number(sale.gstTotal || 0) : 0));

  const effectiveTerms =
    invoiceTerms ||
    '1. Goods once sold may be exchanged or returned only as per showroom policy with the original invoice. 2. Purity verified at time of delivery; BIS hallmark rules apply where stated. 3. Subject to local jurisdiction.';

  const activeReturn = returnsList[selectedReturnIdx] || null;
  const items = Array.isArray(sale.items) ? sale.items : [];
  const payments = Array.isArray(sale.payments) ? sale.payments : [];

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    if (tab === 'credit_note' && activeReturn) {
      downloadCreditNotePdf(activeReturn, sale, shop);
    } else {
      downloadInvoicePdf(sale, shop, { mode, invoiceTerms: effectiveTerms });
    }
  };

  return (
    <div className="print-modal-backdrop fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-start justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="print-modal-shell bg-[#0D0D10] border border-[#D4AF37]/35 rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden my-auto">
        {/* Toolbar */}
        <div className="no-print px-4 sm:px-5 py-3.5 bg-[#050506] border-b border-[#282830] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <SonarLogo variant="mark" size="sm" />
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-[#FAF7F0] truncate">
                {sale.invoiceNumber}
              </div>
              <div className="text-[11px] text-[#9A948A] truncate">
                {isTax ? 'Tax Invoice' : 'Estimate / Non-GST Memo'} · {sale.customerName}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Document tab switch */}
            <div className="flex items-center bg-[#17171C] p-0.5 rounded-lg border border-[#282830]">
              <button
                type="button"
                onClick={() => setTab('invoice')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md flex items-center gap-1 cursor-pointer ${
                  tab === 'invoice'
                    ? 'bg-[#D4AF37] text-[#050506]'
                    : 'text-[#C8C2B8] hover:text-[#FAF7F0]'
                }`}
              >
                <FileText className="w-3 h-3" />
                Invoice
              </button>
              {returnsList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTab('credit_note')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md flex items-center gap-1 cursor-pointer ${
                    tab === 'credit_note'
                      ? 'bg-[#D4AF37] text-[#050506]'
                      : 'text-[#C8C2B8] hover:text-[#FAF7F0]'
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                  Credit Note ({returnsList.length})
                </button>
              )}
            </div>

            {/* Format toggle for invoice */}
            {tab === 'invoice' && (
              <div className="flex items-center bg-[#17171C] p-0.5 rounded-lg border border-[#282830]">
                <button
                  type="button"
                  onClick={() => setMode('a4')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                    mode === 'a4'
                      ? 'bg-[#282830] text-[#E6C667]'
                      : 'text-[#9A948A] hover:text-[#FAF7F0]'
                  }`}
                >
                  A4
                </button>
                <button
                  type="button"
                  onClick={() => setMode('thermal')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md flex items-center gap-1 cursor-pointer ${
                    mode === 'thermal'
                      ? 'bg-[#282830] text-[#E6C667]'
                      : 'text-[#9A948A] hover:text-[#FAF7F0]'
                  }`}
                >
                  <Receipt className="w-3 h-3" />
                  80mm
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="px-3 py-1.5 rounded-lg sonar-btn-gold text-[11px] flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#D4AF37]/40 text-[#FAF7F0] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#E6C667]" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice viewer"
              className="p-1.5 rounded-lg text-[#9A948A] hover:text-[#FAF7F0] hover:bg-[#17171C] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Canvas */}
        <div className="p-3 sm:p-6 bg-[#17171C] print:p-0 print:bg-white overflow-x-auto">
          {tab === 'credit_note' && activeReturn ? (
            <div className="space-y-3">
              {returnsList.length > 1 && (
                <div className="no-print flex flex-wrap gap-1.5">
                  {returnsList.map((r, idx) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedReturnIdx(idx)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer border ${
                        idx === selectedReturnIdx
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E6C667]'
                          : 'bg-[#0D0D10] border-[#282830] text-[#9A948A]'
                      }`}
                    >
                      {r.creditNoteNumber} ({r.status})
                    </button>
                  ))}
                </div>
              )}

              <div
                id="printable-credit-note"
                className="bg-white text-stone-900 rounded-xl border border-stone-200 shadow-lg p-6 sm:p-8 max-w-3xl mx-auto space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b-2 border-[#D4AF37]">
                  <div>
                    <h2 className="font-display text-xl font-bold text-stone-950 tracking-wide">
                      {shop.name || 'SONAR Jewellers'}
                    </h2>
                    <p className="text-[11px] text-stone-600 mt-1">
                      {[shop.address, shop.city, shop.state, shop.pincode].filter(Boolean).join(', ')}
                    </p>
                    <p className="text-[11px] text-stone-600 font-mono">
                      {shop.gstin ? `GSTIN: ${shop.gstin}` : ''}{' '}
                      {shop.phone ? `· Ph: ${shop.phone}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block px-2.5 py-1 rounded bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-mono font-bold uppercase">
                      Credit Note
                    </span>
                    <div className="font-mono text-sm font-bold text-stone-900 mt-1.5">
                      {activeReturn.creditNoteNumber}
                    </div>
                    <div className="text-[11px] text-stone-500">
                      {new Date(activeReturn.approvedAt || activeReturn.createdAt).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-stone-50 p-3.5 rounded-lg border border-stone-200 text-xs">
                  <div className="space-y-1">
                    <div className="text-[10px] font-mono uppercase text-stone-500 font-semibold">
                      Original Reference
                    </div>
                    <div className="font-mono font-bold text-stone-900">
                      Invoice: {sale.invoiceNumber}
                    </div>
                    <div>Customer: {sale.customerName}</div>
                    <div>Reason: {activeReturn.reason}</div>
                  </div>
                  <div className="space-y-1 sm:text-right">
                    <div className="text-[10px] font-mono uppercase text-stone-500 font-semibold">
                      Return Details
                    </div>
                    <div className="uppercase font-mono font-semibold text-stone-800">
                      {activeReturn.returnType} · {activeReturn.status}
                    </div>
                    <div className="capitalize">
                      Refund Mode: {String(activeReturn.refundMethod || 'cash').replace(/_/g, ' ')}
                    </div>
                    <div>Restocked: {activeReturn.restockApproved ? 'Yes' : 'No'}</div>
                  </div>
                </div>

                {Array.isArray(activeReturn.returnedItems) && activeReturn.returnedItems.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-stone-900 text-[#E6C667] text-[10px] font-mono uppercase">
                          <th className="py-2 px-3 text-left">Item / SKU</th>
                          <th className="py-2 px-3 text-right">Qty</th>
                          <th className="py-2 px-3 text-right">Taxable</th>
                          <th className="py-2 px-3 text-right">GST Rev.</th>
                          <th className="py-2 px-3 text-right">Refund</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {activeReturn.returnedItems.map((it, i) => (
                          <tr key={`${it.productId}-${i}`}>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-stone-900">{it.productName}</div>
                              <div className="text-[10px] font-mono text-stone-500">{it.sku}</div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono">{it.quantity}</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              ₹{Math.round(Number(it.taxableAmount || 0)).toLocaleString('en-IN')}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              ₹{Math.round(Number(it.gstAmount || 0)).toLocaleString('en-IN')}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                              ₹{Math.round(Number(it.refundAmount || 0)).toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex justify-end">
                  <div className="w-full sm:w-72 bg-stone-50 p-4 rounded-lg border border-stone-200 text-xs space-y-1.5 font-mono">
                    <div className="flex justify-between">
                      <span className="text-stone-600">CGST Reversed</span>
                      <span>₹{Math.round(Number(activeReturn.cgstReversed || 0)).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-600">SGST Reversed</span>
                      <span>₹{Math.round(Number(activeReturn.sgstReversed || 0)).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-600">IGST Reversed</span>
                      <span>₹{Math.round(Number(activeReturn.igstReversed || 0)).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-stone-300 font-bold text-sm text-stone-950">
                      <span>Total Credit</span>
                      <span>₹{Math.round(Number(activeReturn.refundAmount || 0)).toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stone-200 text-[10px] text-stone-500">
                  <div>
                    Processed by {activeReturn.processedByName}
                    {activeReturn.approvedByName ? ` · Approved by ${activeReturn.approvedByName}` : ''}
                  </div>
                  <SonarPoweredBadge tone="light" compact />
                </div>
              </div>
            </div>
          ) : mode === 'thermal' ? (
            /* 80mm Thermal Receipt Preview */
            <div
              id="printable-tax-invoice"
              className="print-thermal bg-white text-stone-950 w-[302px] mx-auto p-4 rounded-lg shadow-lg font-mono text-[11px] leading-snug space-y-2.5"
            >
              <div className="text-center border-b border-dashed border-stone-400 pb-2">
                <div className="font-display font-bold text-sm tracking-wide uppercase">
                  {shop.name || 'SONAR Jewellers'}
                </div>
                {(shop.address || shop.city) && (
                  <div className="text-[10px] text-stone-600">
                    {[shop.address, shop.city, shop.pincode].filter(Boolean).join(', ')}
                  </div>
                )}
                {shop.phone && <div className="text-[10px]">Ph: {shop.phone}</div>}
                {shop.gstin && <div className="text-[10px]">GSTIN: {shop.gstin}</div>}
              </div>

              <div className="text-center font-bold text-[11px] tracking-wider">
                {isTax ? 'TAX INVOICE' : 'ESTIMATE MEMO'}
              </div>

              <div className="text-[10px] space-y-0.5 border-b border-dashed border-stone-400 pb-2">
                <div>Inv: <strong>{sale.invoiceNumber}</strong></div>
                <div>Date: {new Date(sale.date).toLocaleString('en-IN')}</div>
                <div>Cust: {sale.customerName}</div>
                <div>Ph: {sale.customerPhone}</div>
                {sale.customerGstin && <div>GSTIN: {sale.customerGstin}</div>}
              </div>

              <div className="space-y-2 border-b border-dashed border-stone-400 pb-2">
                {items.map((it, idx) => (
                  <div key={`${it.productId}-${idx}`} className="space-y-0.5">
                    <div className="flex justify-between gap-2 font-bold">
                      <span className="truncate">{it.productName}</span>
                      <span className="tabular-nums">₹{Math.round(Number(it.totalAmount || 0)).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="text-[9.5px] text-stone-600">
                      {it.purity} | {Number(it.netWeight || 0).toFixed(2)}g × {it.quantity || 1} @ ₹
                      {Math.round(Number(it.metalRate || 0))}
                    </div>
                    <div className="text-[9.5px] text-stone-600">
                      Mk ₹{Math.round(Number(it.makingCharges || 0))} | Stn ₹
                      {Math.round(Number(it.stoneCharges || 0))} | GST {it.gstPercent || 0}%
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-1 text-[10.5px]">
                <div className="flex justify-between">
                  <span>Metal Subtotal</span>
                  <span>₹{Math.round(Number(sale.subtotal || 0)).toLocaleString('en-IN')}</span>
                </div>
                {Number(sale.wastageTotal || 0) > 0 && (
                  <div className="flex justify-between">
                    <span>Wastage</span>
                    <span>₹{Math.round(Number(sale.wastageTotal || 0)).toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Making Charges</span>
                  <span>₹{Math.round(Number(sale.makingChargesTotal || 0)).toLocaleString('en-IN')}</span>
                </div>
                {Number(sale.stoneChargesTotal || 0) > 0 && (
                  <div className="flex justify-between">
                    <span>Stone Value</span>
                    <span>₹{Math.round(Number(sale.stoneChargesTotal || 0)).toLocaleString('en-IN')}</span>
                  </div>
                )}
                {Number(sale.otherCharges || 0) > 0 && (
                  <div className="flex justify-between">
                    <span>{sale.otherChargesLabel || 'Other Charges'}</span>
                    <span>₹{Math.round(Number(sale.otherCharges || 0)).toLocaleString('en-IN')}</span>
                  </div>
                )}
                {Number(sale.discountAmount || 0) > 0 && (
                  <div className="flex justify-between">
                    <span>Discount</span>
                    <span>- ₹{Math.round(Number(sale.discountAmount || 0)).toLocaleString('en-IN')}</span>
                  </div>
                )}
                {isTax && (isInterState ? (
                  <div className="flex justify-between">
                    <span>IGST</span>
                    <span>₹{igst.toLocaleString('en-IN')}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span>CGST</span>
                      <span>₹{cgst.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>SGST</span>
                      <span>₹{sgst.toLocaleString('en-IN')}</span>
                    </div>
                  </>
                ))}
                {Number(sale.exchangeValueDeduction || 0) > 0 && (
                  <div className="flex justify-between">
                    <span>Old Gold Exch.</span>
                    <span>- ₹{Math.round(Number(sale.exchangeValueDeduction || 0)).toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-xs pt-1 border-t border-stone-800">
                  <span>GRAND TOTAL</span>
                  <span>₹{Math.round(Number(sale.grandTotal || 0)).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span>Paid</span>
                  <span>₹{Math.round(Number(sale.amountPaid || 0)).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>Balance Due</span>
                  <span>₹{Math.round(Number(sale.balanceDue || 0)).toLocaleString('en-IN')}</span>
                </div>
              </div>

              {payments.length > 0 && (
                <div className="border-t border-dashed border-stone-400 pt-2 text-[9.5px] space-y-0.5">
                  <div className="font-bold">PAYMENTS</div>
                  {payments.map((p, i) => (
                    <div key={p.id || i} className="flex justify-between">
                      <span className="uppercase">
                        {p.method}
                        {p.referenceNumber ? ` #${p.referenceNumber}` : ''}
                      </span>
                      <span>₹{Math.round(Number(p.amount || 0)).toLocaleString('en-IN')}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="text-center text-[9px] text-stone-500 border-t border-dashed border-stone-400 pt-2 space-y-1">
                <div>Bookkeeping receipt. No external gateway connected.</div>
                <div>Thank you for your patronage!</div>
                <div className="font-bold tracking-wider">SONAR</div>
              </div>
            </div>
          ) : (
            /* A4 Full Tax Invoice Preview */
            <div
              id="printable-tax-invoice"
              className="bg-white text-stone-900 rounded-xl border border-stone-200 shadow-lg p-6 sm:p-8 max-w-3xl mx-auto space-y-5"
            >
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b-2 border-[#D4AF37]">
                <div className="flex items-start gap-3">
                  <div className="no-print sm:block">
                    <SonarLogo variant="mark" size="md" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-stone-950 tracking-wide">
                      {shop.name || 'SONAR Jewellers'}
                    </h2>
                    {(shop.address || shop.city) && (
                      <p className="text-[11px] text-stone-600 mt-0.5">
                        {[shop.address, shop.city, shop.state, shop.pincode].filter(Boolean).join(', ')}
                      </p>
                    )}
                    <p className="text-[11px] text-stone-600 font-mono">
                      {[
                        shop.phone ? `Ph: ${shop.phone}` : '',
                        shop.gstin ? `GSTIN: ${shop.gstin}` : '',
                        shop.pan ? `PAN: ${shop.pan}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <span
                    className={`inline-block px-2.5 py-1 rounded text-[11px] font-mono font-bold uppercase ${
                      isTax
                        ? 'bg-stone-950 text-[#E6C667]'
                        : 'bg-amber-50 border border-amber-300 text-amber-900'
                    }`}
                  >
                    {isTax ? 'Tax Invoice' : 'Estimate / Non-GST Memo'}
                  </span>
                  <div className="font-mono text-sm font-bold text-stone-900 mt-1.5">
                    {sale.invoiceNumber}
                  </div>
                  <div className="text-[11px] text-stone-500">
                    {new Date(sale.date).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {sale.saleStatus && sale.saleStatus !== 'completed' && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-mono font-semibold flex flex-wrap items-center justify-between gap-2">
                  <span>STATUS: {sale.saleStatus.replace(/_/g, ' ').toUpperCase()}</span>
                  {sale.creditNoteNumber && <span>Credit Note: {sale.creditNoteNumber}</span>}
                </div>
              )}

              {/* Billed To & Invoice Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-stone-50 p-4 rounded-lg border border-stone-200 text-xs">
                <div className="space-y-1">
                  <div className="text-[10px] font-mono uppercase text-stone-500 font-semibold">
                    Billed To
                  </div>
                  <div className="font-bold text-stone-950 text-sm">{sale.customerName}</div>
                  <div className="font-mono text-stone-700">Ph: {sale.customerPhone}</div>
                  {(sale.customerPan || sale.customerGstin) && (
                    <div className="font-mono text-[11px] text-stone-600">
                      {[
                        sale.customerPan ? `PAN: ${sale.customerPan}` : '',
                        sale.customerGstin ? `GSTIN: ${sale.customerGstin}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                </div>
                <div className="space-y-1 sm:text-right">
                  <div className="text-[10px] font-mono uppercase text-stone-500 font-semibold">
                    Supply &amp; Staff
                  </div>
                  <div>Place of Supply: {sale.placeOfSupply || shop.state || 'Local'}</div>
                  <div>{isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}</div>
                  <div className="text-stone-600">Salesperson: {sale.salespersonName}</div>
                </div>
              </div>

              {/* Line items */}
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-stone-950 text-[#E6C667] font-mono text-[10px] uppercase">
                      <th className="py-2 px-2.5 text-left">Item / SKU / HSN</th>
                      <th className="py-2 px-2 text-left">Purity</th>
                      <th className="py-2 px-2 text-right">Gr / Net (g)</th>
                      <th className="py-2 px-2 text-right">Qty</th>
                      <th className="py-2 px-2 text-right">Rate/g</th>
                      <th className="py-2 px-2 text-right">Metal</th>
                      <th className="py-2 px-2 text-right">Wst+Mk+Stn</th>
                      <th className="py-2 px-2 text-right">GST</th>
                      <th className="py-2 px-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {items.map((it, idx) => {
                      const extra =
                        Number(it.wastageValue || 0) +
                        Number(it.makingCharges || 0) +
                        Number(it.stoneCharges || 0);
                      return (
                        <tr key={`${it.productId}-${idx}`}>
                          <td className="py-2.5 px-2.5">
                            <div className="font-semibold text-stone-900">{it.productName}</div>
                            <div className="text-[10px] font-mono text-stone-500">
                              {it.sku} · HSN {it.hsnCode || '7113'}
                              {it.huid ? ` · HUID ${it.huid}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 font-mono">{it.purity}</td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            {Number(it.grossWeight || 0).toFixed(2)} / {Number(it.netWeight || 0).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono">{it.quantity || 1}</td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            ₹{Math.round(Number(it.metalRate || 0)).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            ₹{Math.round(Number(it.metalValue || 0)).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            ₹{Math.round(extra).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            {it.gstPercent || 0}% (₹{Math.round(Number(it.gstAmount || 0)).toLocaleString('en-IN')})
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono font-bold tabular-nums">
                            ₹{Math.round(Number(it.totalAmount || 0)).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Payments & Totals */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                <div className="bg-stone-50 p-4 rounded-lg border border-stone-200 space-y-2 text-xs">
                  <div className="text-[10px] font-mono uppercase text-stone-500 font-bold">
                    Payment Receipts
                  </div>
                  {payments.length === 0 ? (
                    <div className="text-stone-400">No payments recorded yet.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {payments.map((p, i) => (
                        <div key={p.id || i} className="flex justify-between items-center font-mono">
                          <span className="text-stone-700 uppercase">
                            {String(p.method || 'cash').replace(/_/g, ' ')}
                            {p.referenceNumber ? (
                              <span className="text-stone-500 text-[10px]"> · {p.referenceNumber}</span>
                            ) : null}
                          </span>
                          <span className="font-bold tabular-nums">
                            ₹{Math.round(Number(p.amount || 0)).toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="pt-2 border-t border-stone-200 text-[10px] text-stone-500 space-y-0.5">
                    <div className="font-mono font-semibold uppercase text-stone-700">
                      Status: {sale.paymentStatus}
                    </div>
                    <div>Bookkeeping record only. No external payment gateway connected.</div>
                  </div>
                </div>

                <div className="bg-stone-50 p-4 rounded-lg border border-stone-200 space-y-1.5 text-xs font-mono">
                  <div className="flex justify-between">
                    <span className="text-stone-600">Metal Subtotal</span>
                    <span>₹{Math.round(Number(sale.subtotal || 0)).toLocaleString('en-IN')}</span>
                  </div>
                  {Number(sale.wastageTotal || 0) > 0 && (
                    <div className="flex justify-between">
                      <span className="text-stone-600">Wastage Charges</span>
                      <span>₹{Math.round(Number(sale.wastageTotal || 0)).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-stone-600">Making Charges</span>
                    <span>₹{Math.round(Number(sale.makingChargesTotal || 0)).toLocaleString('en-IN')}</span>
                  </div>
                  {Number(sale.stoneChargesTotal || 0) > 0 && (
                    <div className="flex justify-between">
                      <span className="text-stone-600">Stone / Diamond Value</span>
                      <span>₹{Math.round(Number(sale.stoneChargesTotal || 0)).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {Number(sale.otherCharges || 0) > 0 && (
                    <div className="flex justify-between">
                      <span className="text-stone-600">{sale.otherChargesLabel || 'Other Charges'}</span>
                      <span>₹{Math.round(Number(sale.otherCharges || 0)).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {Number(sale.discountAmount || 0) > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Authorized Discount</span>
                      <span>- ₹{Math.round(Number(sale.discountAmount || 0)).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  {isTax ? (
                    isInterState ? (
                      <div className="flex justify-between">
                        <span className="text-stone-600">IGST</span>
                        <span>₹{igst.toLocaleString('en-IN')}</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between">
                          <span className="text-stone-600">CGST</span>
                          <span>₹{cgst.toLocaleString('en-IN')}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-stone-600">SGST</span>
                          <span>₹{sgst.toLocaleString('en-IN')}</span>
                        </div>
                      </>
                    )
                  ) : (
                    <div className="flex justify-between text-amber-800">
                      <span>Non-GST</span>
                      <span>{sale.taxExemptionReason || 'Estimate'}</span>
                    </div>
                  )}
                  {Number(sale.exchangeValueDeduction || 0) > 0 && (
                    <div className="flex justify-between text-amber-800">
                      <span>Old Gold Exchange</span>
                      <span>- ₹{Math.round(Number(sale.exchangeValueDeduction || 0)).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center bg-stone-950 text-[#E6C667] px-3 py-2 rounded-lg font-bold text-sm mt-2">
                    <span>GRAND TOTAL</span>
                    <span>₹{Math.round(Number(sale.grandTotal || 0)).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between pt-1 font-bold text-emerald-700">
                    <span>Amount Paid</span>
                    <span>₹{Math.round(Number(sale.amountPaid || 0)).toLocaleString('en-IN')}</span>
                  </div>
                  <div className={`flex justify-between font-bold ${Number(sale.balanceDue || 0) > 0 ? 'text-rose-700' : 'text-stone-700'}`}>
                    <span>Balance Due</span>
                    <span>₹{Math.round(Number(sale.balanceDue || 0)).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>

              {/* Terms & Signatory */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-stone-200 text-[10px] text-stone-600">
                <div className="sm:col-span-2 space-y-1">
                  <div className="font-mono uppercase font-bold text-stone-800">Terms &amp; Conditions</div>
                  <p className="leading-relaxed">{effectiveTerms}</p>
                </div>
                <div className="sm:text-right flex flex-col justify-between">
                  <div className="font-semibold text-stone-800">For {shop.name || 'SONAR Jewellers'}</div>
                  <div className="pt-8 text-stone-500 border-t border-stone-200 mt-4">Authorized Signatory</div>
                </div>
              </div>

              <div className="pt-2 border-t border-stone-100 flex justify-center">
                <SonarPoweredBadge tone="light" compact />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
