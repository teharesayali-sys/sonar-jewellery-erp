import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { CheckCircle2, AlertCircle, Upload } from 'lucide-react';

interface DataMigrationViewProps {
  onImportComplete?: () => void;
}

export const DataMigrationView: React.FC<DataMigrationViewProps> = ({ onImportComplete }) => {
  const { currentOrg, currentBranch } = useAuth();
  const [importType, setImportType] = useState<'products' | 'customers'>('products');
  const [csvText, setCsvText] = useState('');
  const [previewRows, setPreviewRows] = useState<string[][]>([]);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const SAMPLE_PRODUCT_CSV = `SKU,Name,Category,Purity,GrossWeight,StoneWeight,MakingCharges,SellingPrice,StockCount,HUID,Barcode
GLD-NK-22K-990,Vedic Heritage Temple Choker,gold,22K,45.2,2.1,12000,320000,1,AB12CD,
SLV-PAY-925-110,Anandita 925 Silver Payal Pair,silver,925,55.0,0,1200,6800,5,,
OTH-BOX-STD-001,Velvet Bridal Gift Box,other,Standard,0,0,0,1500,10,,`;

  const SAMPLE_CUSTOMER_CSV = `Name,Phone,Email,City,BudgetRange,PreferredCategory
Sunil Mehta,+91 98200 11999,sunil.m@gmail.com,Mumbai,₹1L - ₹3L,gold
Aarti Sharma,+91 98201 22888,aarti.s@gmail.com,Thane,₹3L - ₹8L,diamond`;

  const parsePreview = (text: string) => {
    const lines = text
      .trim()
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);
    const rows = lines.map((l) => l.split(',').map((cell) => cell.replace(/^"|"$/g, '').trim()));
    setPreviewRows(rows);
  };

  const handleLoadSample = () => {
    setErrorMsg(null);
    setImportStatus(null);
    const sample = importType === 'products' ? SAMPLE_PRODUCT_CSV : SAMPLE_CUSTOMER_CSV;
    setCsvText(sample);
    parsePreview(sample);
  };

  const handleExecuteImport = async () => {
    setErrorMsg(null);
    setImportStatus(null);

    if (previewRows.length < 2) {
      setErrorMsg('Please provide valid CSV content with a header row and at least 1 data row.');
      return;
    }

    const dataRows = previewRows.slice(1);
    setSubmitting(true);

    try {
      if (importType === 'products') {
        const payloadRows = dataRows
          .filter((row) => row.length >= 4 && row[0] && row[1])
          .map((row, idx) => {
            const [sku, name, category, purity, grossWeight, stoneWeight, makingCharges, sellingPrice, stockCount, huid, barcode] = row;
            const gw = Math.max(0, Number(grossWeight) || 0);
            const sw = Math.min(gw, Math.max(0, Number(stoneWeight) || 0));
            const nw = Number(Math.max(0, gw - sw).toFixed(3));
            const cat = (category || 'gold').toLowerCase();

            return {
              branchId: currentBranch.id,
              sku: sku || `SKU-${Date.now()}-${idx}`,
              barcode: barcode || '',
              huid: huid || '',
              name: name || 'Imported Jewellery Item',
              category: cat,
              subcategory: 'custom',
              description: 'Imported via SONAR CSV migration',
              grossWeight: gw,
              stoneWeight: sw,
              netWeight: nw,
              metalType: cat,
              purity: purity || '22K',
              makingChargeType: 'fixed',
              makingChargeValue: Math.max(0, Number(makingCharges) || 0),
              wastagePercent: 0,
              stoneCharges: 0,
              purchaseCost: 0,
              sellingPrice: Math.max(0, Number(sellingPrice) || 0),
              stockCount: stockCount !== undefined && stockCount !== '' ? Math.max(0, Math.floor(Number(stockCount) || 0)) : 1,
            };
          });

        if (payloadRows.length === 0) {
          setErrorMsg('No valid product rows detected.');
          return;
        }

        const res = await api.bulkImportProducts(currentOrg.id, payloadRows);
        const skippedMsg = res.skipped ? ` (${res.skipped} skipped — e.g. duplicates or invalid rows).` : '.';
        setImportStatus(`Successfully imported ${res.imported} products into ${currentBranch.name}${skippedMsg}`);
        setCsvText('');
        setPreviewRows([]);
        onImportComplete?.();
      } else {
        let count = 0;
        for (const row of dataRows) {
          if (row.length < 2 || !row[0] || !row[1]) continue;
          const [name, phone, email, city, budgetRange, preferredCategory] = row;
          await api.saveShopCustomer(currentOrg.id, {
            name: name.trim(),
            phone: phone.trim(),
            email: email || '',
            city: city || currentBranch.city || 'Mumbai',
            budgetRange: budgetRange || '₹1L - ₹3L',
            preferredCategory: (preferredCategory || 'gold').toLowerCase(),
          });
          count++;
        }
        setImportStatus(`Successfully imported ${count} customer records into your shop register.`);
        setCsvText('');
        setPreviewRows([]);
        onImportComplete?.();
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Bulk import failed. Please check CSV column formats.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base sm:text-lg font-bold font-display text-stone-900 tracking-tight">
          CSV Bulk Import
        </h2>
        <p className="text-xs text-stone-500">
          Import jewellery products or customer records directly into your shop database.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setImportType('products');
            setCsvText('');
            setPreviewRows([]);
            setErrorMsg(null);
            setImportStatus(null);
          }}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            importType === 'products'
              ? 'bg-amber-600 text-white'
              : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
          }`}
        >
          Products CSV Import
        </button>
        <button
          type="button"
          onClick={() => {
            setImportType('customers');
            setCsvText('');
            setPreviewRows([]);
            setErrorMsg(null);
            setImportStatus(null);
          }}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            importType === 'customers'
              ? 'bg-amber-600 text-white'
              : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
          }`}
        >
          Customers CSV Import
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-stone-800 uppercase font-mono">
            Paste CSV Data
          </label>
          <button
            type="button"
            onClick={handleLoadSample}
            className="text-xs text-amber-700 hover:text-amber-800 font-semibold cursor-pointer underline"
          >
            Load Sample {importType === 'products' ? 'Product' : 'Customer'} CSV
          </button>
        </div>

        <textarea
          rows={6}
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            parsePreview(e.target.value);
          }}
          placeholder="Paste comma-separated rows with header here..."
          className="w-full bg-stone-50 border border-stone-300 rounded-lg p-3 text-xs font-mono text-stone-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
        />

        {previewRows.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-stone-900 uppercase font-mono">
              Parsed Preview ({Math.max(0, previewRows.length - 1)} Records Detected)
            </h4>
            <div className="overflow-x-auto border border-stone-200 rounded-lg">
              <table className="w-full text-left text-[11px] font-mono border-collapse">
                <thead>
                  <tr className="bg-stone-100 border-b border-stone-200 text-stone-700 font-bold">
                    {previewRows[0].map((h, i) => (
                      <th key={i} className="py-2 px-3">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {previewRows.slice(1, 6).map((r, i) => (
                    <tr key={i} className="hover:bg-stone-50">
                      {r.map((cell, j) => (
                        <td key={j} className="py-1.5 px-3">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-stone-500">
                Records will be saved to {currentBranch.name}.
              </span>
              <button
                type="button"
                disabled={submitting}
                onClick={handleExecuteImport}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:bg-stone-300 text-white rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <Upload className="w-4 h-4" />
                <span>{submitting ? 'Importing...' : 'Confirm & Import Records'}</span>
              </button>
            </div>
          </div>
        )}

        {importStatus && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{importStatus}</span>
          </div>
        )}
      </div>
    </div>
  );
};
