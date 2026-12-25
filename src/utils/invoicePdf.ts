import { jsPDF } from 'jspdf';
import type { Sale, SaleReturnRecord } from '../types';

export interface InvoiceShopInfo {
  name?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  pan?: string;
}

export interface InvoicePdfOptions {
  mode?: 'a4' | 'thermal';
  invoiceTerms?: string;
}

// Standard PDF Helvetica does not include the Unicode rupee glyph (U+20B9).
// Render clean "Rs." notation so downloaded PDFs are crisp and legible in every viewer.
export function formatInrPdf(value: number | undefined | null): string {
  const num = Number(value || 0);
  const rounded = Math.round(num);
  return `Rs. ${rounded.toLocaleString('en-IN')}`;
}

function safeText(val: string | number | null | undefined, fallback = '-'): string {
  if (val === null || val === undefined) return fallback;
  const s = String(val)
    .replace(/₹/g, 'Rs. ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s || fallback;
}

function formatDatePdf(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return safeText(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildA4InvoiceDoc(
  sale: Sale,
  shop: InvoiceShopInfo,
  options?: InvoicePdfOptions
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const contentW = pageWidth - margin * 2;
  let y = 12;

  const isTax = sale.isTaxApplicable !== false;
  const isInterState = Boolean(sale.isInterState || Number(sale.igstTotal || 0) > 0);
  const docTitle = isTax ? 'TAX INVOICE' : 'ESTIMATE / NON-GST MEMO';

  // Obsidian header band with gold rule
  doc.setFillColor(11, 11, 13);
  doc.rect(margin, y, contentW, 24, 'F');
  doc.setDrawColor(212, 175, 55);
  doc.setLineWidth(0.7);
  doc.line(margin, y + 24, margin + contentW, y + 24);

  doc.setTextColor(212, 175, 55);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(safeText(shop.name || 'SONAR Jewellers').toUpperCase(), margin + 5, y + 9);

  doc.setTextColor(200, 194, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const addrLine = [shop.address, shop.city, shop.state, shop.pincode].filter(Boolean).join(', ');
  if (addrLine) {
    doc.text(safeText(addrLine).slice(0, 82), margin + 5, y + 14);
  }
  const contactBits = [
    shop.phone ? `Ph: ${shop.phone}` : '',
    shop.email ? shop.email : '',
    shop.gstin ? `GSTIN: ${shop.gstin}` : '',
    shop.pan ? `PAN: ${shop.pan}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (contactBits) {
    doc.text(safeText(contactBits).slice(0, 95), margin + 5, y + 19);
  }

  doc.setTextColor(250, 247, 240);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(docTitle, margin + contentW - 5, y + 9, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(230, 198, 103);
  doc.text(`Invoice #: ${safeText(sale.invoiceNumber)}`, margin + contentW - 5, y + 14.5, { align: 'right' });
  doc.setTextColor(200, 194, 184);
  doc.text(`Date: ${formatDatePdf(sale.date)}`, margin + contentW - 5, y + 19.5, { align: 'right' });

  y += 29;

  // Customer & Invoice Meta Box
  doc.setFillColor(248, 246, 241);
  doc.setDrawColor(220, 214, 200);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, contentW, 20, 'FD');

  doc.setTextColor(90, 84, 74);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('BILLED TO', margin + 3.5, y + 5);
  doc.setTextColor(20, 20, 20);
  doc.setFontSize(9.5);
  doc.text(safeText(sale.customerName), margin + 3.5, y + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text(`Phone: ${safeText(sale.customerPhone)}`, margin + 3.5, y + 14.5);
  const custTax = [
    sale.customerPan ? `PAN: ${sale.customerPan}` : '',
    sale.customerGstin ? `GSTIN: ${sale.customerGstin}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (custTax) {
    doc.text(safeText(custTax), margin + 3.5, y + 18.2);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(90, 84, 74);
  doc.text('INVOICE DETAILS', margin + contentW * 0.55, y + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(20, 20, 20);
  doc.text(`Place of Supply: ${safeText(sale.placeOfSupply || shop.state || 'Local')}`, margin + contentW * 0.55, y + 10);
  doc.text(`Supply Type: ${isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}`, margin + contentW * 0.55, y + 14.5);
  doc.text(`Salesperson: ${safeText(sale.salespersonName || 'Showroom')}`, margin + contentW * 0.55, y + 18.2);

  y += 24;

  // Status banner if returned/cancelled/credit note exists
  if (sale.saleStatus && sale.saleStatus !== 'completed') {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(239, 68, 68);
    doc.rect(margin, y, contentW, 6.5, 'FD');
    doc.setTextColor(153, 27, 27);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    const cnNote = sale.creditNoteNumber ? ` | Credit Note: ${sale.creditNoteNumber}` : '';
    doc.text(
      `STATUS: ${safeText(sale.saleStatus.replace(/_/g, ' ').toUpperCase())}${cnNote}`,
      margin + 3,
      y + 4.3
    );
    y += 9;
  }

  // Table header
  const cols = [
    { label: 'Item / SKU / HSN', x: margin + 2, w: 50, align: 'left' as const },
    { label: 'Pur.', x: margin + 53, w: 12, align: 'left' as const },
    { label: 'Gr/Net(g)', x: margin + 66, w: 18, align: 'right' as const },
    { label: 'Qty', x: margin + 85, w: 8, align: 'right' as const },
    { label: 'Rate/g', x: margin + 94, w: 17, align: 'right' as const },
    { label: 'Metal', x: margin + 112, w: 19, align: 'right' as const },
    { label: 'Wst+Mk+Stn', x: margin + 132, w: 22, align: 'right' as const },
    { label: 'GST', x: margin + 155, w: 14, align: 'right' as const },
    { label: 'Total', x: margin + 170, w: 15, align: 'right' as const },
  ];

  const drawTableHeader = () => {
    doc.setFillColor(20, 20, 24);
    doc.rect(margin, y, contentW, 7.5, 'F');
    doc.setTextColor(230, 198, 103);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    cols.forEach((c) => {
      doc.text(c.label, c.align === 'right' ? c.x + c.w : c.x, y + 5, { align: c.align });
    });
    y += 7.5;
  };

  drawTableHeader();

  const items = Array.isArray(sale.items) ? sale.items : [];
  items.forEach((item, idx) => {
    if (y > 235) {
      doc.addPage();
      y = 14;
      drawTableHeader();
    }
    const rowH = 11;
    if (idx % 2 === 1) {
      doc.setFillColor(250, 248, 244);
      doc.rect(margin, y, contentW, rowH, 'F');
    }
    doc.setDrawColor(230, 224, 212);
    doc.line(margin, y + rowH, margin + contentW, y + rowH);

    doc.setTextColor(20, 20, 20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text(safeText(item.productName).slice(0, 32), cols[0].x, y + 4.3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(95, 90, 82);
    const meta = `SKU: ${safeText(item.sku)} | HSN: ${safeText(item.hsnCode || '7113')}${
      item.huid ? ` | HUID: ${safeText(item.huid)}` : ''
    }`;
    doc.text(meta.slice(0, 44), cols[0].x, y + 8.3);

    doc.setTextColor(30, 30, 30);
    doc.setFontSize(6.8);
    doc.text(safeText(item.purity), cols[1].x, y + 5.2);
    doc.text(
      `${Number(item.grossWeight || 0).toFixed(2)}/${Number(item.netWeight || 0).toFixed(2)}`,
      cols[2].x + cols[2].w,
      y + 5.2,
      { align: 'right' }
    );
    doc.text(String(item.quantity || 1), cols[3].x + cols[3].w, y + 5.2, { align: 'right' });
    doc.text(Math.round(Number(item.metalRate || 0)).toLocaleString('en-IN'), cols[4].x + cols[4].w, y + 5.2, {
      align: 'right',
    });
    doc.text(Math.round(Number(item.metalValue || 0)).toLocaleString('en-IN'), cols[5].x + cols[5].w, y + 5.2, {
      align: 'right',
    });
    const extraCharges =
      Number(item.wastageValue || 0) + Number(item.makingCharges || 0) + Number(item.stoneCharges || 0);
    doc.text(Math.round(extraCharges).toLocaleString('en-IN'), cols[6].x + cols[6].w, y + 5.2, {
      align: 'right',
    });
    doc.text(
      `${Number(item.gstPercent || 0)}% (${Math.round(Number(item.gstAmount || 0)).toLocaleString('en-IN')})`,
      cols[7].x + cols[7].w,
      y + 5.2,
      { align: 'right' }
    );
    doc.setFont('helvetica', 'bold');
    doc.text(Math.round(Number(item.totalAmount || 0)).toLocaleString('en-IN'), cols[8].x + cols[8].w, y + 5.2, {
      align: 'right',
    });
    y += rowH;
  });

  y += 5;
  if (y > 220) {
    doc.addPage();
    y = 14;
  }

  // Payments panel (left) + Totals panel (right)
  const leftW = 92;
  const rightX = margin + leftW + 8;
  const rightW = contentW - leftW - 8;

  // Left: Payment breakdown
  doc.setFillColor(248, 246, 241);
  doc.setDrawColor(220, 214, 200);
  const payList = Array.isArray(sale.payments) ? sale.payments : [];
  const payBoxH = Math.max(30, 14 + payList.length * 5.2 + 8);
  doc.rect(margin, y, leftW, payBoxH, 'FD');
  doc.setTextColor(20, 20, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text('PAYMENT RECEIPTS', margin + 3.5, y + 5.5);

  let py = y + 10.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  if (payList.length === 0) {
    doc.setTextColor(120, 115, 108);
    doc.text('No payment recorded yet.', margin + 3.5, py);
    py += 5;
  } else {
    payList.forEach((p) => {
      doc.setTextColor(35, 35, 35);
      const label = safeText(String(p.method || 'cash').replace(/_/g, ' ').toUpperCase());
      const ref = p.referenceNumber ? ` (${safeText(p.referenceNumber).slice(0, 18)})` : '';
      doc.text(`${label}${ref}`, margin + 3.5, py);
      doc.setFont('helvetica', 'bold');
      doc.text(formatInrPdf(p.amount), margin + leftW - 3.5, py, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      py += 5.2;
    });
  }

  doc.setFontSize(6.2);
  doc.setTextColor(115, 108, 96);
  const statusLine = `Payment Status: ${safeText(sale.paymentStatus).toUpperCase()}`;
  doc.text(statusLine, margin + 3.5, y + payBoxH - 6.5);
  doc.text(
    'Bookkeeping record only. No external payment gateway connected.',
    margin + 3.5,
    y + payBoxH - 2.6
  );

  // Right: Calculation summary
  let ty = y;
  const lineRow = (label: string, value: string, bold = false, accent = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 8.5 : 7.6);
    doc.setTextColor(accent ? 150 : 40, accent ? 110 : 40, accent ? 25 : 40);
    doc.text(label, rightX + 2, ty + 4.5);
    doc.text(value, rightX + rightW - 2, ty + 4.5, { align: 'right' });
    ty += 5.4;
  };

  lineRow('Metal Subtotal', formatInrPdf(sale.subtotal));
  if (Number(sale.wastageTotal || 0) > 0) lineRow('Wastage Charges', formatInrPdf(sale.wastageTotal));
  lineRow('Making Charges', formatInrPdf(sale.makingChargesTotal));
  if (Number(sale.stoneChargesTotal || 0) > 0) lineRow('Stone / Diamond Value', formatInrPdf(sale.stoneChargesTotal));
  if (Number(sale.otherCharges || 0) > 0) {
    lineRow(safeText(sale.otherChargesLabel || 'Other Charges'), formatInrPdf(sale.otherCharges));
  }
  if (Number(sale.discountAmount || 0) > 0) {
    lineRow('Authorized Discount', `- ${formatInrPdf(sale.discountAmount)}`);
  }

  if (isTax) {
    if (isInterState) {
      lineRow('IGST', formatInrPdf(sale.igstTotal ?? sale.gstTotal));
    } else {
      const cgst = Number(sale.cgstTotal ?? Math.round(Number(sale.gstTotal || 0) / 2));
      const sgst = Number(sale.sgstTotal ?? Number(sale.gstTotal || 0) - cgst);
      lineRow('CGST', formatInrPdf(cgst));
      lineRow('SGST', formatInrPdf(sgst));
    }
  } else {
    lineRow('Tax Exemption', safeText(sale.taxExemptionReason || 'Estimate / Non-GST', 'Non-GST'));
  }

  if (Number(sale.exchangeValueDeduction || 0) > 0) {
    lineRow('Old Gold Exchange Less', `- ${formatInrPdf(sale.exchangeValueDeduction)}`);
  }

  ty += 1;
  doc.setFillColor(11, 11, 13);
  doc.rect(rightX, ty, rightW, 8.5, 'F');
  doc.setTextColor(230, 198, 103);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('GRAND TOTAL', rightX + 3, ty + 5.7);
  doc.text(formatInrPdf(sale.grandTotal), rightX + rightW - 3, ty + 5.7, { align: 'right' });
  ty += 10.5;

  lineRow('Amount Paid', formatInrPdf(sale.amountPaid), true);
  lineRow('Balance Due', formatInrPdf(sale.balanceDue), true, Number(sale.balanceDue || 0) > 0);

  y = Math.max(y + payBoxH, ty) + 8;

  // Terms & Signatures
  doc.setDrawColor(212, 175, 55);
  doc.setLineWidth(0.35);
  doc.line(margin, y, margin + contentW, y);
  y += 5;

  const terms =
    options?.invoiceTerms ||
    '1. Goods once sold can be exchanged or returned only as per showroom policy and with original invoice. 2. Purity verified at time of delivery; BIS hallmark rules apply where indicated. 3. Subject to local jurisdiction.';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(40, 40, 40);
  doc.text('TERMS & CONDITIONS', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(95, 90, 82);
  const splitTerms = doc.splitTextToSize(safeText(terms), contentW - 55);
  doc.text(splitTerms, margin, y + 4);

  doc.setTextColor(40, 40, 40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(`For ${safeText(shop.name || 'SONAR Jewellers')}`, margin + contentW, y + 1, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.text('Authorized Signatory', margin + contentW, y + 16, { align: 'right' });

  // Footer branding
  doc.setFontSize(6.5);
  doc.setTextColor(140, 120, 75);
  doc.text(
    'Generated by SONAR - Smart Jewellery Business. Powered by AI.',
    pageWidth / 2,
    doc.internal.pageSize.getHeight() - 8,
    { align: 'center' }
  );

  return doc;
}

function buildThermalInvoiceDoc(
  sale: Sale,
  shop: InvoiceShopInfo,
  options?: InvoicePdfOptions
): jsPDF {
  const items = Array.isArray(sale.items) ? sale.items : [];
  const payList = Array.isArray(sale.payments) ? sale.payments : [];
  const estHeight = Math.max(145, 95 + items.length * 14 + payList.length * 5.5);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, estHeight],
  });

  const W = 80;
  const m = 4;
  const right = W - m;
  let y = 6;
  const isTax = sale.isTaxApplicable !== false;
  const isInterState = Boolean(sale.isInterState || Number(sale.igstTotal || 0) > 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(10, 10, 10);
  doc.text(safeText(shop.name || 'SONAR Jewellers').toUpperCase(), W / 2, y, { align: 'center' });
  y += 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  const addr = [shop.address, shop.city, shop.pincode].filter(Boolean).join(', ');
  if (addr) {
    const addrLines = doc.splitTextToSize(safeText(addr), W - m * 2);
    doc.text(addrLines, W / 2, y, { align: 'center' });
    y += addrLines.length * 3;
  }
  if (shop.phone) {
    doc.text(`Ph: ${safeText(shop.phone)}`, W / 2, y, { align: 'center' });
    y += 3;
  }
  if (shop.gstin) {
    doc.text(`GSTIN: ${safeText(shop.gstin)}`, W / 2, y, { align: 'center' });
    y += 3;
  }

  doc.setLineDashPattern([1, 1], 0);
  doc.line(m, y, right, y);
  doc.setLineDashPattern([], 0);
  y += 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(isTax ? 'TAX INVOICE' : 'ESTIMATE MEMO', W / 2, y, { align: 'center' });
  y += 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.text(`Inv: ${safeText(sale.invoiceNumber)}`, m, y);
  y += 3.2;
  doc.text(`Date: ${formatDatePdf(sale.date)}`, m, y);
  y += 3.2;
  doc.text(`Cust: ${safeText(sale.customerName)}`, m, y);
  y += 3.2;
  doc.text(`Ph: ${safeText(sale.customerPhone)}`, m, y);
  y += 3.5;

  doc.line(m, y, right, y);
  y += 3.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text('ITEM', m, y);
  doc.text('AMT', right, y, { align: 'right' });
  y += 3.2;

  items.forEach((it) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text(safeText(it.productName).slice(0, 30), m, y);
    doc.text(formatInrPdf(it.totalAmount), right, y, { align: 'right' });
    y += 3;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.text(
      `${safeText(it.purity)} | ${Number(it.netWeight || 0).toFixed(2)}g x ${it.quantity || 1} | Rate ${Math.round(
        Number(it.metalRate || 0)
      )}`,
      m,
      y
    );
    y += 3;
    doc.text(
      `Mk: ${Math.round(Number(it.makingCharges || 0))} | Stn: ${Math.round(
        Number(it.stoneCharges || 0)
      )} | GST ${it.gstPercent || 0}%`,
      m,
      y
    );
    y += 4;
  });

  doc.setLineDashPattern([1, 1], 0);
  doc.line(m, y, right, y);
  doc.setLineDashPattern([], 0);
  y += 3.5;

  const kv = (k: string, v: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 7.8 : 6.8);
    doc.text(k, m, y);
    doc.text(v, right, y, { align: 'right' });
    y += bold ? 4.2 : 3.2;
  };

  kv('Metal Subtotal', formatInrPdf(sale.subtotal));
  if (Number(sale.wastageTotal || 0) > 0) kv('Wastage', formatInrPdf(sale.wastageTotal));
  kv('Making', formatInrPdf(sale.makingChargesTotal));
  if (Number(sale.stoneChargesTotal || 0) > 0) kv('Stone Value', formatInrPdf(sale.stoneChargesTotal));
  if (Number(sale.otherCharges || 0) > 0) kv(safeText(sale.otherChargesLabel || 'Other'), formatInrPdf(sale.otherCharges));
  if (Number(sale.discountAmount || 0) > 0) kv('Discount', `- ${formatInrPdf(sale.discountAmount)}`);
  if (isTax) {
    if (isInterState) kv('IGST', formatInrPdf(sale.igstTotal ?? sale.gstTotal));
    else {
      const c = Number(sale.cgstTotal ?? Math.round(Number(sale.gstTotal || 0) / 2));
      const s = Number(sale.sgstTotal ?? Number(sale.gstTotal || 0) - c);
      kv('CGST', formatInrPdf(c));
      kv('SGST', formatInrPdf(s));
    }
  }
  if (Number(sale.exchangeValueDeduction || 0) > 0) kv('Old Gold Exch.', `- ${formatInrPdf(sale.exchangeValueDeduction)}`);

  doc.line(m, y, right, y);
  y += 3.8;
  kv('TOTAL', formatInrPdf(sale.grandTotal), true);
  kv('Paid', formatInrPdf(sale.amountPaid));
  kv('Balance Due', formatInrPdf(sale.balanceDue), Number(sale.balanceDue || 0) > 0);

  if (payList.length > 0) {
    y += 1;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text('PAYMENTS:', m, y);
    y += 3;
    payList.forEach((p) => {
      kv(
        `${safeText(p.method).toUpperCase()}${p.referenceNumber ? ` #${safeText(p.referenceNumber).slice(0, 10)}` : ''}`,
        formatInrPdf(p.amount)
      );
    });
  }

  y += 2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.8);
  const terms = options?.invoiceTerms || 'Bookkeeping record only. Thank you for visiting!';
  const tLines = doc.splitTextToSize(safeText(terms), W - m * 2);
  doc.text(tLines, W / 2, y, { align: 'center' });
  y += tLines.length * 2.8 + 2;
  doc.text('Powered by SONAR', W / 2, y, { align: 'center' });

  return doc;
}

export function buildInvoicePdfBuffer(
  sale: Sale,
  shop: InvoiceShopInfo,
  options?: InvoicePdfOptions
): Uint8Array {
  const doc = options?.mode === 'thermal'
    ? buildThermalInvoiceDoc(sale, shop, options)
    : buildA4InvoiceDoc(sale, shop, options);
  const arrayBuf = doc.output('arraybuffer');
  return new Uint8Array(arrayBuf);
}

export function downloadInvoicePdf(
  sale: Sale,
  shop: InvoiceShopInfo,
  options?: InvoicePdfOptions
): void {
  const doc = options?.mode === 'thermal'
    ? buildThermalInvoiceDoc(sale, shop, options)
    : buildA4InvoiceDoc(sale, shop, options);
  const suffix = options?.mode === 'thermal' ? 'thermal' : 'a4';
  const safeInv = safeText(sale.invoiceNumber, 'invoice').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${safeInv}_${suffix}.pdf`);
}

function buildCreditNoteDoc(
  saleReturn: SaleReturnRecord,
  sale: Partial<Sale> | null,
  shop: InvoiceShopInfo
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const contentW = pageWidth - margin * 2;
  let y = 12;

  doc.setFillColor(11, 11, 13);
  doc.rect(margin, y, contentW, 22, 'F');
  doc.setDrawColor(212, 175, 55);
  doc.line(margin, y + 22, margin + contentW, y + 22);

  doc.setTextColor(212, 175, 55);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(safeText(shop.name || 'SONAR Jewellers').toUpperCase(), margin + 5, y + 9);
  doc.setTextColor(200, 194, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  if (shop.gstin) doc.text(`GSTIN: ${safeText(shop.gstin)}`, margin + 5, y + 14.5);
  if (shop.phone) doc.text(`Ph: ${safeText(shop.phone)}`, margin + 5, y + 18.5);

  doc.setTextColor(250, 247, 240);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('CREDIT NOTE', margin + contentW - 5, y + 9, { align: 'right' });
  doc.setFontSize(8);
  doc.setTextColor(230, 198, 103);
  doc.text(`CN #: ${safeText(saleReturn.creditNoteNumber)}`, margin + contentW - 5, y + 14.5, { align: 'right' });
  doc.setTextColor(200, 194, 184);
  doc.text(`Date: ${formatDatePdf(saleReturn.approvedAt || saleReturn.createdAt)}`, margin + contentW - 5, y + 18.5, {
    align: 'right',
  });

  y += 28;
  doc.setFillColor(248, 246, 241);
  doc.setDrawColor(220, 214, 200);
  doc.rect(margin, y, contentW, 20, 'FD');

  doc.setTextColor(25, 25, 25);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(`Original Invoice: ${safeText(saleReturn.invoiceNumber || sale?.invoiceNumber)}`, margin + 4, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(`Customer: ${safeText(saleReturn.customerName || sale?.customerName)}`, margin + 4, y + 11);
  doc.text(`Reason: ${safeText(saleReturn.reason)}`, margin + 4, y + 16);

  doc.text(`Type: ${safeText(saleReturn.returnType).toUpperCase()}`, margin + contentW - 4, y + 6, { align: 'right' });
  doc.text(`Status: ${safeText(saleReturn.status).toUpperCase()}`, margin + contentW - 4, y + 11, { align: 'right' });
  doc.text(
    `Refund Mode: ${safeText(String(saleReturn.refundMethod || 'cash').replace(/_/g, ' ').toUpperCase())}`,
    margin + contentW - 4,
    y + 16,
    { align: 'right' }
  );

  y += 26;
  const rItems = Array.isArray(saleReturn.returnedItems) ? saleReturn.returnedItems : [];
  if (rItems.length > 0) {
    doc.setFillColor(20, 20, 24);
    doc.rect(margin, y, contentW, 7, 'F');
    doc.setTextColor(230, 198, 103);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text('Returned Item / SKU', margin + 3, y + 4.7);
    doc.text('Qty', margin + 100, y + 4.7, { align: 'right' });
    doc.text('Taxable', margin + 125, y + 4.7, { align: 'right' });
    doc.text('GST Rev.', margin + 150, y + 4.7, { align: 'right' });
    doc.text('Refund Amt', margin + contentW - 3, y + 4.7, { align: 'right' });
    y += 7;

    rItems.forEach((it) => {
      doc.setTextColor(30, 30, 30);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.text(`${safeText(it.productName)} (${safeText(it.sku)})`.slice(0, 52), margin + 3, y + 5);
      doc.text(String(it.quantity || 1), margin + 100, y + 5, { align: 'right' });
      doc.text(formatInrPdf(it.taxableAmount), margin + 125, y + 5, { align: 'right' });
      doc.text(formatInrPdf(it.gstAmount), margin + 150, y + 5, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(formatInrPdf(it.refundAmount), margin + contentW - 3, y + 5, { align: 'right' });
      doc.setDrawColor(230, 224, 212);
      doc.line(margin, y + 7.5, margin + contentW, y + 7.5);
      y += 7.5;
    });
    y += 5;
  }

  // Reversal Summary Box
  const bx = margin + contentW - 76;
  doc.setFillColor(248, 246, 241);
  doc.rect(bx, y, 76, 30, 'FD');
  let sy = y + 6;
  const row = (l: string, v: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9 : 7.8);
    doc.setTextColor(25, 25, 25);
    doc.text(l, bx + 3, sy);
    doc.text(v, bx + 73, sy, { align: 'right' });
    sy += 5.5;
  };
  row('CGST Reversed', formatInrPdf(saleReturn.cgstReversed));
  row('SGST Reversed', formatInrPdf(saleReturn.sgstReversed));
  row('IGST Reversed', formatInrPdf(saleReturn.igstReversed));
  row('Total GST Reversed', formatInrPdf(saleReturn.gstReversed));
  row('Total Refund / Credit', formatInrPdf(saleReturn.refundAmount), true);

  y += 38;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(80, 75, 68);
  doc.text(`Restocked to Inventory: ${saleReturn.restockApproved ? 'Yes' : 'No'}`, margin, y);
  doc.text(
    `Processed By: ${safeText(saleReturn.processedByName)}${
      saleReturn.approvedByName ? ` | Approved By: ${safeText(saleReturn.approvedByName)}` : ''
    }`,
    margin,
    y + 5
  );

  doc.setFontSize(6.5);
  doc.setTextColor(140, 120, 75);
  doc.text(
    'Generated by SONAR - Smart Jewellery Business. Powered by AI.',
    pageWidth / 2,
    doc.internal.pageSize.getHeight() - 8,
    { align: 'center' }
  );

  return doc;
}

export function buildCreditNotePdfBuffer(
  saleReturn: SaleReturnRecord,
  sale: Partial<Sale> | null,
  shop: InvoiceShopInfo
): Uint8Array {
  const doc = buildCreditNoteDoc(saleReturn, sale, shop);
  return new Uint8Array(doc.output('arraybuffer'));
}

export function downloadCreditNotePdf(
  saleReturn: SaleReturnRecord,
  sale: Partial<Sale> | null,
  shop: InvoiceShopInfo
): void {
  const doc = buildCreditNoteDoc(saleReturn, sale, shop);
  const safeCn = safeText(saleReturn.creditNoteNumber, 'credit_note').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${safeCn}.pdf`);
}
