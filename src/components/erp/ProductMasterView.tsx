import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { calculateProductPrice, computeFineWeight, getDefaultHsnCode } from '../../shared/jewelleryMath';
import { Category, MetalRates, Product, Supplier, KarigarProfile } from '../../types';
import { BarcodeLabelModal } from '../common/Code128Barcode';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { DataMigrationView } from './DataMigrationView';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Copy,
  Archive,
  RotateCcw,
  Barcode,
  ScanBarcode,
  Download,
  Upload,
  Eye,
  EyeOff,
  X,
  AlertCircle,
  CheckCircle2,
  Gem,
  ImagePlus,
  Star,
  AlertTriangle,
} from 'lucide-react';

const DEFAULT_CATEGORY_OPTIONS = [
  { slug: 'gold', label: 'Gold Jewellery' },
  { slug: 'silver', label: 'Silver Jewellery' },
  { slug: 'diamond', label: 'Diamond Jewellery' },
  { slug: 'platinum', label: 'Platinum Jewellery' },
  { slug: 'gemstone', label: 'Gemstone Jewellery' },
  { slug: 'one_gram', label: '1 Gram Jewellery' },
  { slug: 'coins', label: 'Coins and Bars' },
  { slug: 'imitation', label: 'Artificial Jewellery' },
  { slug: 'other', label: 'Other Jewellery Items' },
];

const PURITY_PRESETS: Record<string, string[]> = {
  gold: ['22K', '24K', '20K', '18K', '14K'],
  silver: ['925', '999', '800'],
  platinum: ['950', '900'],
  diamond: ['18K', '14K', '22K', '950'],
  gemstone: ['22K', '18K', '14K', '925'],
  coins: ['24K (999)', '22K', '999 Silver', '995'],
  one_gram: ['1-Gram Gold Plated', 'Micro Gold Plated', 'Antique Matte'],
  imitation: ['Brass / Alloy', 'Kundan / Meenakari', 'AD / CZ Rhodium', 'Oxidised'],
  other: ['Custom / Mixed', '22K', '925', 'Standard'],
};

const EMPTY_RATES: MetalRates = {
  gold24k: 0,
  gold22k: 0,
  gold18k: 0,
  gold14k: 0,
  silver999: 0,
  silver925: 0,
  platinum950: 0,
  updatedAt: '',
  updatedBy: '',
};

const LOCATION_OPTIONS = [
  { value: 'main_counter', label: 'Main Counter' },
  { value: 'display_window', label: 'Display Window' },
  { value: 'safe_locker', label: 'Safe / Locker' },
  { value: 'workshop', label: 'Workshop' },
  { value: 'karigar', label: 'With Karigar' },
  { value: 'repair_section', label: 'Repair Desk' },
  { value: 'branch_transfer', label: 'Branch Transfer' },
];

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas not supported'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function getCategoryLabel(slug: string, customCats: Category[]): string {
  const foundCustom = customCats.find((c) => c.slug.toLowerCase() === slug.toLowerCase());
  if (foundCustom) return foundCustom.name;
  const foundDefault = DEFAULT_CATEGORY_OPTIONS.find((c) => c.slug === slug.toLowerCase());
  return foundDefault?.label || slug;
}

export const ProductMasterView: React.FC = () => {
  const { currentShop, currentBranch, currentUser, canViewCosts } = useAuth();
  const shopId = currentShop?.id || 'shop_tehare';
  const canEdit =
    currentUser.role === 'owner' ||
    currentUser.role === 'manager' ||
    currentUser.role === 'platform_admin';
  const canExport = canEdit || currentUser.role === 'ca';

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [karigars, setKarigars] = useState<KarigarProfile[]>([]);
  const [rates, setRates] = useState<MetalRates>(EMPTY_RATES);
  const [loading, setLoading] = useState(true);

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('newest');
  const [searchQuery, setSearchQuery] = useState('');

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string; archiveProductId?: string } | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [barcodeProduct, setBarcodeProduct] = useState<Product | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [newGalleryUrl, setNewGalleryUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, catRes, rateRes, supRes, karRes] = await Promise.all([
        api.getShopProducts(shopId, { includeArchived: true }),
        api.getShopCategories(shopId).catch(() => ({ categories: [] })),
        api.getShopMetalRates(shopId).catch(() => ({ rates: EMPTY_RATES })),
        canExport ? api.getShopSuppliers(shopId).catch(() => ({ suppliers: [] })) : Promise.resolve({ suppliers: [] }),
        canEdit ? api.getShopKarigars(shopId).catch(() => ({ karigars: [] })) : Promise.resolve({ karigars: [] }),
      ]);
      setProducts((prodRes.products || []) as Product[]);
      setCategories((catRes.categories || []) as Category[]);
      setRates((rateRes.rates || EMPTY_RATES) as MetalRates);
      setSuppliers((supRes.suppliers || []) as Supplier[]);
      setKarigars((karRes.karigars || []) as KarigarProfile[]);
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to load jewellery catalog.' });
    } finally {
      setLoading(false);
    }
  }, [shopId, canExport, canEdit]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const categoryChoices = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of DEFAULT_CATEGORY_OPTIONS) map.set(d.slug, d.label);
    for (const c of categories) {
      if (c.isActive !== false) map.set(c.slug.toLowerCase(), c.name);
    }
    return Array.from(map.entries()).map(([slug, label]) => ({ slug, label }));
  }, [categories]);

  const openAddModal = () => {
    setFormError(null);
    const defaultCat = 'gold';
    setEditingProduct({
      id: `new_${Date.now()}`,
      branchId: currentBranch?.id || 'main',
      sku: '',
      barcode: '',
      huid: '',
      hsnCode: getDefaultHsnCode(defaultCat),
      name: '',
      category: defaultCat,
      subcategory: 'custom',
      collection: '',
      description: '',
      imageUrl: '',
      galleryImages: [],
      grossWeight: 0,
      stoneWeight: 0,
      netWeight: 0,
      metalType: defaultCat,
      purity: '22K',
      fineWeight: 0,
      makingChargeType: 'per_gram',
      makingChargeValue: 0,
      wastagePercent: 0,
      stoneCharges: 0,
      stoneDetails: '',
      purchaseCost: 0,
      sellingPrice: 0,
      taxApplicable: true,
      taxRate: 3,
      showOnline: true,
      allowBooking: true,
      isFeatured: false,
      showPriceOnline: true,
      showWeightOnline: true,
      status: 'available',
      location: 'main_counter',
      stockCount: 1,
      lowStockThreshold: 2,
      supplierId: '',
      karigarId: '',
      internalNotes: '',
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      lastMovedAt: '',
    });
    setNewGalleryUrl('');
    setShowEditor(true);
  };

  const openEditModal = (p: Product) => {
    setFormError(null);
    const gallery = Array.isArray(p.galleryImages) ? [...p.galleryImages] : [];
    if (p.imageUrl && !gallery.includes(p.imageUrl)) gallery.unshift(p.imageUrl);
    setEditingProduct({
      ...p,
      galleryImages: gallery,
      stoneDetails: p.stoneDetails || '',
      lowStockThreshold: p.lowStockThreshold ?? 2,
      supplierId: p.supplierId || '',
      karigarId: p.karigarId || '',
      internalNotes: p.internalNotes || '',
    });
    setNewGalleryUrl('');
    setShowEditor(true);
  };

  const handleCategoryChange = (newCat: string) => {
    if (!editingProduct) return;
    const presets = PURITY_PRESETS[newCat] || ['22K'];
    setEditingProduct({
      ...editingProduct,
      category: newCat,
      metalType: newCat,
      purity: presets[0],
      hsnCode: getDefaultHsnCode(newCat),
      taxRate: newCat === 'imitation' ? 5 : 3,
      subcategory: 'custom',
    });
  };

  const livePriceCalc = useMemo(() => {
    if (!editingProduct) return null;
    const net = Math.max(0, (Number(editingProduct.grossWeight) || 0) - (Number(editingProduct.stoneWeight) || 0));
    const calc = calculateProductPrice(
      net,
      editingProduct.category,
      editingProduct.purity,
      editingProduct.makingChargeType,
      editingProduct.makingChargeValue,
      editingProduct.wastagePercent,
      editingProduct.stoneCharges,
      rates,
      {
        metalType: editingProduct.metalType,
        taxApplicable: editingProduct.taxApplicable,
        taxRate: editingProduct.taxRate,
        isTaxInvoice: true,
      }
    );
    return {
      ...calc,
      netWeight: Number(net.toFixed(3)),
      fineWeight: computeFineWeight(net, editingProduct.purity, editingProduct.metalType),
    };
  }, [editingProduct, rates]);

  const subcategoriesForSelected = useMemo(() => {
    if (!editingProduct) return [];
    const cat = categories.find((c) => c.slug.toLowerCase() === editingProduct.category.toLowerCase());
    return (cat?.subcategories || []).filter((s: any) => s.isActive !== false);
  }, [editingProduct, categories]);

  const handleAddGalleryUrl = () => {
    if (!editingProduct) return;
    const url = newGalleryUrl.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url) && !url.startsWith('data:image/')) {
      setFormError('Image URL must start with https:// or http://.');
      return;
    }
    const existing = editingProduct.galleryImages || [];
    if (existing.length >= 8) {
      setFormError('Maximum 8 gallery images allowed per product.');
      return;
    }
    const nextGallery = existing.includes(url) ? existing : [...existing, url];
    setEditingProduct({
      ...editingProduct,
      imageUrl: editingProduct.imageUrl || url,
      galleryImages: nextGallery,
    });
    setNewGalleryUrl('');
    setFormError(null);
  };

  const handleUploadImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingProduct) return;
    if ((editingProduct.galleryImages || []).length >= 8) {
      setFormError('Maximum 8 gallery images allowed per product.');
      return;
    }
    setUploadingImg(true);
    setFormError(null);
    try {
      const dataUrl = await compressImageFile(file);
      const nextGallery = [...(editingProduct.galleryImages || []), dataUrl];
      setEditingProduct({
        ...editingProduct,
        imageUrl: editingProduct.imageUrl || dataUrl,
        galleryImages: nextGallery,
      });
    } catch (err: any) {
      setFormError(err.message || 'Could not process image file.');
    } finally {
      setUploadingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveGalleryImage = (url: string) => {
    if (!editingProduct) return;
    const nextGallery = (editingProduct.galleryImages || []).filter((u) => u !== url);
    setEditingProduct({
      ...editingProduct,
      galleryImages: nextGallery,
      imageUrl: editingProduct.imageUrl === url ? nextGallery[0] || '' : editingProduct.imageUrl,
    });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setFormError(null);

    const gw = Number(editingProduct.grossWeight) || 0;
    const sw = Number(editingProduct.stoneWeight) || 0;
    if (!editingProduct.sku.trim() || !editingProduct.name.trim()) {
      setFormError('Product Name and unique SKU are required.');
      return;
    }
    if (sw > gw) {
      setFormError('Stone weight cannot exceed gross weight.');
      return;
    }

    setSaving(true);
    try {
      const usesLiveRate = Boolean(livePriceCalc && livePriceCalc.metalRate > 0);
      const payload = {
        ...editingProduct,
        sku: editingProduct.sku.trim().toUpperCase(),
        grossWeight: gw,
        stoneWeight: sw,
        netWeight: Number(Math.max(0, gw - sw).toFixed(3)),
        makingChargeValue: Number(editingProduct.makingChargeValue) || 0,
        wastagePercent: Number(editingProduct.wastagePercent) || 0,
        stoneCharges: Number(editingProduct.stoneCharges) || 0,
        purchaseCost: Number(editingProduct.purchaseCost) || 0,
        sellingPrice: usesLiveRate
          ? livePriceCalc!.totalSellingPrice
          : Number(editingProduct.sellingPrice) || 0,
        stockCount: Math.max(0, Math.floor(Number(editingProduct.stockCount) || 0)),
        lowStockThreshold: Math.max(0, Math.floor(Number(editingProduct.lowStockThreshold ?? 2))),
        supplierId: editingProduct.supplierId || null,
        karigarId: editingProduct.karigarId || null,
      };
      await api.saveShopProduct(shopId, payload);
      setShowEditor(false);
      setEditingProduct(null);
      setBanner({ type: 'success', msg: `Saved "${payload.name}" (${payload.sku}).` });
      await loadData();
    } catch (err: any) {
      setFormError(err.message || 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (p: Product) => {
    setBanner(null);
    try {
      const res = await api.duplicateShopProduct(shopId, p.id, 0);
      setBanner({
        type: 'success',
        msg: `Duplicated "${p.sku}" → "${res.product.sku}" (offline, stock 0 — review and add stock when ready).`,
      });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to duplicate product.' });
    }
  };

  const handleArchive = async (p: Product | { id: string; name: string }) => {
    setBanner(null);
    try {
      await api.archiveShopProduct(shopId, p.id, 'Archived via Product Master');
      setBanner({ type: 'success', msg: `Archived "${p.name}". Historical invoices and movements remain intact.` });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to archive product.' });
    }
  };

  const handleRestore = async (p: Product) => {
    setBanner(null);
    try {
      await api.restoreShopProduct(shopId, p.id);
      setBanner({ type: 'success', msg: `Restored "${p.name}" from archive.` });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to restore product.' });
    }
  };

  const handleDelete = async (p: Product) => {
    setBanner(null);
    try {
      await api.deleteShopProduct(shopId, p.id);
      setBanner({ type: 'success', msg: `Permanently deleted "${p.name}".` });
      await loadData();
    } catch (err: any) {
      setBanner({
        type: 'error',
        msg: err.message || 'Cannot delete this product.',
        archiveProductId: err?.payload?.canArchive ? p.id : undefined,
      });
    }
  };

  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (statusFilter === 'archived') {
      list = list.filter((p) => p.isArchived || p.status === 'archived');
    } else {
      list = list.filter((p) => !p.isArchived && p.status !== 'archived');
      if (statusFilter === 'low_stock') {
        list = list.filter((p) => p.stockCount > 0 && p.stockCount <= (p.lowStockThreshold ?? 2));
      } else if (statusFilter === 'out_of_stock') {
        list = list.filter((p) => p.stockCount === 0);
      } else if (statusFilter !== 'all') {
        list = list.filter((p) => p.status === statusFilter);
      }
    }

    if (activeCategory !== 'all') {
      list = list.filter((p) => p.category.toLowerCase() === activeCategory.toLowerCase());
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q) ||
          (p.huid || '').toLowerCase().includes(q) ||
          (p.subcategory || '').toLowerCase().includes(q)
      );
    }

    switch (sortBy) {
      case 'name':
        list.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'sku':
        list.sort((a, b) => a.sku.localeCompare(b.sku));
        break;
      case 'stock_asc':
        list.sort((a, b) => a.stockCount - b.stockCount);
        break;
      case 'stock_desc':
        list.sort((a, b) => b.stockCount - a.stockCount);
        break;
      case 'price_desc':
        list.sort((a, b) => (b.sellingPrice || 0) - (a.sellingPrice || 0));
        break;
      case 'weight_desc':
        list.sort((a, b) => (b.grossWeight || 0) - (a.grossWeight || 0));
        break;
      default:
        list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    }
    return list;
  }, [products, activeCategory, statusFilter, searchQuery, sortBy]);

  const isPreciousMetal = (cat: string) => ['gold', 'silver', 'platinum', 'diamond', 'gemstone', 'coins'].includes(cat);
  const isStoneCategory = (cat: string) => ['diamond', 'gemstone'].includes(cat);
  const isFixedPriceCategory = (cat: string) => ['one_gram', 'imitation', 'other'].includes(cat);
  const showHuidField = (cat: string) => ['gold', 'silver', 'platinum', 'diamond', 'gemstone'].includes(cat);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      {/* Premium SONAR Obsidian Header */}
      <div className="bg-[#0B0B0D] border border-[#282830] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-[#FAF7F0]">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#D4AF37]">
            SONAR · Jewellery Catalog Master
          </div>
          <h1 className="text-xl sm:text-2xl font-bold font-display text-[#FAF7F0] mt-0.5 tracking-tight">
            Product Master &amp; Barcode Catalog
          </h1>
          <p className="text-xs text-[#9A948A] mt-0.5">
            {currentShop?.name || 'New Tehare Jewellers'} · {products.filter((p) => !p.isArchived).length} active SKUs
            {products.some((p) => p.isArchived) ? ` · ${products.filter((p) => p.isArchived).length} archived` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowScanner(true)}
            className="px-3 py-2 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#282830] text-[#E6C667] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            <span>Scan Barcode</span>
          </button>

          {canExport && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await api.downloadInventoryCsv(shopId, statusFilter === 'archived');
                } catch (err: any) {
                  setBanner({ type: 'error', msg: err.message || 'CSV export failed.' });
                }
              }}
              className="px-3 py-2 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#282830] text-[#FAF7F0] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Export CSV</span>
            </button>
          )}

          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => setShowBulkImport(true)}
                className="px-3 py-2 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#282830] text-[#FAF7F0] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Import CSV</span>
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E6C667] text-[#050506] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Product</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`p-3.5 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2 border ${
            banner.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
              : 'bg-rose-950/90 border-rose-500/40 text-rose-100'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{banner.msg}</span>
          </span>
          <div className="flex items-center gap-2">
            {banner.archiveProductId && canEdit && (
              <button
                type="button"
                onClick={() => handleArchive({ id: banner.archiveProductId!, name: 'product' })}
                className="px-2.5 py-1 rounded bg-[#D4AF37] text-[#050506] font-bold cursor-pointer"
              >
                Archive Instead
              </button>
            )}
            <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Filters Panel */}
      <div className="bg-[#0D0D10] border border-[#282830] rounded-2xl p-4 space-y-3 text-[#FAF7F0]">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#9A948A]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by product name, SKU, barcode, HUID, or subcategory..."
              className="w-full pl-9 pr-3 py-2 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg text-xs text-[#FAF7F0] outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 text-xs text-[#FAF7F0] outline-none"
          >
            <option value="all">All Active</option>
            <option value="available">Available</option>
            <option value="low_stock">Low Stock Alerts</option>
            <option value="out_of_stock">Out of Stock</option>
            <option value="reserved">Reserved</option>
            <option value="with_karigar">With Karigar</option>
            <option value="under_repair">Under Repair</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 text-xs text-[#FAF7F0] outline-none"
          >
            <option value="newest">Sort: Recently Added</option>
            <option value="name">Sort: Name (A–Z)</option>
            <option value="sku">Sort: SKU</option>
            <option value="stock_asc">Sort: Stock (Low → High)</option>
            <option value="stock_desc">Sort: Stock (High → Low)</option>
            <option value="price_desc">Sort: Price (High → Low)</option>
            <option value="weight_desc">Sort: Weight (High → Low)</option>
          </select>
        </div>

        {/* Category Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`px-3 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              activeCategory === 'all'
                ? 'bg-[#D4AF37] text-[#050506]'
                : 'bg-[#17171C] text-[#C8C2B8] border border-[#282830] hover:border-[#D4AF37]/40'
            }`}
          >
            All Categories
          </button>
          {categoryChoices.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => setActiveCategory(cat.slug)}
              className={`px-3 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                activeCategory === cat.slug
                  ? 'bg-[#D4AF37] text-[#050506]'
                  : 'bg-[#17171C] text-[#C8C2B8] border border-[#282830] hover:border-[#D4AF37]/40'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Product Table (Desktop) / Cards (Mobile) */}
      <div className="bg-[#0D0D10] border border-[#282830] rounded-2xl overflow-hidden text-[#FAF7F0]">
        {loading ? (
          <div className="py-16 text-center text-xs text-[#9A948A]">Loading jewellery catalog...</div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <Gem className="w-8 h-8 text-[#D4AF37]/60 mx-auto" />
            <div className="text-sm font-semibold text-[#FAF7F0]">No matching products found</div>
            <p className="text-xs text-[#9A948A] max-w-sm mx-auto">
              Adjust your filters or add a new jewellery piece to your shop catalog.
            </p>
            {canEdit && (
              <button
                type="button"
                onClick={openAddModal}
                className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E6C667] text-[#050506] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Add First Product
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#141418] border-b border-[#282830] text-[10px] font-mono uppercase tracking-wider text-[#9A948A]">
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-3">Category / Purity</th>
                    <th className="py-3 px-3 text-right">Weight (G / N)</th>
                    {canViewCosts && <th className="py-3 px-3 text-right">Purchase Cost</th>}
                    <th className="py-3 px-3 text-right">Selling Price</th>
                    <th className="py-3 px-3 text-center">Stock</th>
                    <th className="py-3 px-3 text-center">Online</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E1E26]">
                  {filteredProducts.map((p) => {
                    const isLow = !p.isArchived && p.stockCount > 0 && p.stockCount <= (p.lowStockThreshold ?? 2);
                    const isOut = !p.isArchived && p.stockCount === 0;
                    const galleryCount = Array.isArray(p.galleryImages) ? p.galleryImages.length : p.imageUrl ? 1 : 0;

                    return (
                      <tr key={p.id} className="hover:bg-[#141418]/80 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-lg bg-[#17171C] border border-[#282830] overflow-hidden flex items-center justify-center shrink-0 relative">
                              {p.imageUrl ? (
                                <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              ) : (
                                <Gem className="w-4 h-4 text-[#D4AF37]/60" />
                              )}
                              {galleryCount > 1 && (
                                <span className="absolute bottom-0 right-0 bg-black/80 text-[9px] font-mono px-1 text-[#E6C667]">
                                  +{galleryCount - 1}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-[#FAF7F0] truncate max-w-[230px]">{p.name}</div>
                              <div className="text-[11px] font-mono text-[#9A948A] flex items-center gap-2">
                                <span className="text-[#E6C667]">{p.sku}</span>
                                {p.huid && <span>· HUID {p.huid}</span>}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="text-[#FAF7F0] font-medium">{getCategoryLabel(p.category, categories)}</div>
                          <div className="text-[10px] font-mono text-[#9A948A]">
                            {p.purity} · {p.subcategory || 'custom'}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          <div className="text-[#FAF7F0]">{Number(p.grossWeight).toFixed(2)}g</div>
                          <div className="text-[10px] text-[#9A948A]">Net {Number(p.netWeight).toFixed(2)}g</div>
                        </td>

                        {canViewCosts && (
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#C8C2B8]">
                            ₹{Math.round(Number(p.purchaseCost) || 0).toLocaleString('en-IN')}
                          </td>
                        )}

                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#E6C667]">
                          ₹{Math.round(Number(p.sellingPrice) || 0).toLocaleString('en-IN')}
                        </td>

                        <td className="py-3 px-3 text-center">
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span
                              className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${
                                p.isArchived
                                  ? 'bg-stone-800 text-stone-400'
                                  : isOut
                                  ? 'bg-rose-950 text-rose-300 border border-rose-500/40'
                                  : isLow
                                  ? 'bg-amber-950 text-amber-300 border border-amber-500/40'
                                  : 'bg-emerald-950 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              {p.stockCount} pcs
                            </span>
                            {isLow && (
                              <span className="text-[9px] font-mono text-amber-400 flex items-center gap-0.5">
                                <AlertTriangle className="w-2.5 h-2.5" /> Low
                              </span>
                            )}
                            {isOut && <span className="text-[9px] font-mono text-rose-400">Out</span>}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-center">
                          {p.isArchived ? (
                            <span className="text-[10px] font-mono text-stone-500">Archived</span>
                          ) : p.showOnline ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400">
                              <Eye className="w-3 h-3" /> Live
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#9A948A]">
                              <EyeOff className="w-3 h-3" /> Hidden
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setBarcodeProduct(p)}
                              title="Barcode Tag"
                              className="p-1.5 rounded hover:bg-[#22222A] text-[#E6C667] cursor-pointer"
                            >
                              <Barcode className="w-3.5 h-3.5" />
                            </button>
                            {canEdit && !p.isArchived && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(p)}
                                  title="Edit Product"
                                  className="p-1.5 rounded hover:bg-[#22222A] text-[#FAF7F0] cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDuplicate(p)}
                                  title="Duplicate Product"
                                  className="p-1.5 rounded hover:bg-[#22222A] text-[#C8C2B8] cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleArchive(p)}
                                  title="Archive Product"
                                  className="p-1.5 rounded hover:bg-[#22222A] text-amber-400 cursor-pointer"
                                >
                                  <Archive className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(p)}
                                  title="Delete (only if unreferenced)"
                                  className="p-1.5 rounded hover:bg-rose-950/60 text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {canEdit && p.isArchived && (
                              <button
                                type="button"
                                onClick={() => handleRestore(p)}
                                title="Restore from Archive"
                                className="px-2 py-1 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#E6C667] text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" /> Restore
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#1E1E26]">
              {filteredProducts.map((p) => (
                <div key={p.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-lg bg-[#17171C] border border-[#282830] overflow-hidden flex items-center justify-center shrink-0">
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <Gem className="w-5 h-5 text-[#D4AF37]/60" />
                        )}
                      </div>
                      <div>
                        <div className="font-semibold text-[#FAF7F0] text-xs">{p.name}</div>
                        <div className="text-[11px] font-mono text-[#E6C667]">{p.sku}</div>
                        <div className="text-[10px] text-[#9A948A]">
                          {getCategoryLabel(p.category, categories)} · {p.purity} · {Number(p.netWeight).toFixed(2)}g net
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#FAF7F0] bg-[#17171C] border border-[#282830] px-2 py-0.5 rounded">
                      {p.stockCount} pcs
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-mono text-sm font-bold text-[#E6C667]">
                      ₹{Math.round(Number(p.sellingPrice) || 0).toLocaleString('en-IN')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBarcodeProduct(p)}
                        className="p-1.5 rounded bg-[#17171C] border border-[#282830] text-[#E6C667]"
                      >
                        <Barcode className="w-3.5 h-3.5" />
                      </button>
                      {canEdit && !p.isArchived && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="p-1.5 rounded bg-[#17171C] border border-[#282830] text-[#FAF7F0]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(p)}
                            className="p-1.5 rounded bg-[#17171C] border border-[#282830] text-[#C8C2B8]"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArchive(p)}
                            className="p-1.5 rounded bg-[#17171C] border border-[#282830] text-amber-400"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {showEditor && editingProduct && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <form
            onSubmit={handleSaveProduct}
            className="bg-[#0D0D10] border border-[#D4AF37]/35 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] overflow-hidden flex flex-col text-[#FAF7F0]"
          >
            <div className="px-6 py-4 border-b border-[#282830] flex items-center justify-between bg-[#0B0B0D]">
              <div>
                <h2 className="font-display text-lg font-bold text-[#E6C667]">
                  {editingProduct.id.startsWith('new_') ? 'Add New Jewellery Product' : `Edit ${editingProduct.sku}`}
                </h2>
                <p className="text-[11px] text-[#9A948A]">
                  Fields adapt automatically for {getCategoryLabel(editingProduct.category, categories)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowEditor(false);
                  setEditingProduct(null);
                }}
                className="p-1.5 rounded-lg text-[#9A948A] hover:text-[#FAF7F0] hover:bg-[#17171C] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-500/40 text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Section 1: Basic Identification */}
              <div className="space-y-3">
                <h3 className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#D4AF37] border-b border-[#282830] pb-1.5">
                  1 · Identification &amp; Category
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Product Name *</label>
                    <input
                      required
                      value={editingProduct.name}
                      onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                      placeholder="e.g. Royal Kundan Bridal Necklace"
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Unique SKU / Product ID *</label>
                    <input
                      required
                      value={editingProduct.sku}
                      onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value.toUpperCase() })}
                      placeholder="e.g. GLD-NK-22K-101"
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg font-mono outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Category *</label>
                    <select
                      value={editingProduct.category}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg outline-none"
                    >
                      {categoryChoices.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Subcategory</label>
                    {subcategoriesForSelected.length > 0 ? (
                      <select
                        value={editingProduct.subcategory}
                        onChange={(e) => setEditingProduct({ ...editingProduct, subcategory: e.target.value })}
                        className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg outline-none"
                      >
                        <option value="custom">General / Custom</option>
                        {subcategoriesForSelected.map((s: any) => (
                          <option key={s.id} value={s.slug}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        value={editingProduct.subcategory}
                        onChange={(e) => setEditingProduct({ ...editingProduct, subcategory: e.target.value })}
                        placeholder="necklace, ring, bangle..."
                        className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg outline-none"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Purity / Carat / Finish *</label>
                    <input
                      list="purity-presets"
                      required
                      value={editingProduct.purity}
                      onChange={(e) => setEditingProduct({ ...editingProduct, purity: e.target.value })}
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg font-mono outline-none"
                    />
                    <datalist id="purity-presets">
                      {(PURITY_PRESETS[editingProduct.category] || ['22K', '18K', '925']).map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Barcode (auto-generated if blank)</label>
                    <input
                      value={editingProduct.barcode}
                      onChange={(e) => setEditingProduct({ ...editingProduct, barcode: e.target.value })}
                      placeholder="Leave blank to auto-generate"
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                    />
                  </div>

                  {showHuidField(editingProduct.category) && (
                    <div>
                      <label className="block text-[11px] text-[#C8C2B8] mb-1">HUID / BIS Hallmark</label>
                      <input
                        value={editingProduct.huid || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, huid: e.target.value.toUpperCase() })}
                        placeholder="6-char HUID (optional)"
                        className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">HSN Code</label>
                    <input
                      value={editingProduct.hsnCode || getDefaultHsnCode(editingProduct.category)}
                      onChange={(e) => setEditingProduct({ ...editingProduct, hsnCode: e.target.value })}
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Conditional Weights & Stone Details */}
              <div className="space-y-3">
                <h3 className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#D4AF37] border-b border-[#282830] pb-1.5">
                  2 · Weights {isStoneCategory(editingProduct.category) ? '& Stone Details' : '& Specifications'}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">
                      Gross Weight (g) {isPreciousMetal(editingProduct.category) ? '*' : '(opt)'}
                    </label>
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      value={editingProduct.grossWeight}
                      onChange={(e) => setEditingProduct({ ...editingProduct, grossWeight: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Stone Weight (g)</label>
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      value={editingProduct.stoneWeight}
                      onChange={(e) => setEditingProduct({ ...editingProduct, stoneWeight: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Net Metal Wt (g)</label>
                    <div className="px-3 py-2 bg-[#17171C] border border-[#282830] rounded-lg font-mono text-[#E6C667]">
                      {livePriceCalc?.netWeight.toFixed(3)} g
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Fine Weight (g)</label>
                    <div className="px-3 py-2 bg-[#17171C] border border-[#282830] rounded-lg font-mono text-[#C8C2B8]">
                      {livePriceCalc?.fineWeight.toFixed(3)} g
                    </div>
                  </div>
                </div>

                {(!isFixedPriceCategory(editingProduct.category) || isStoneCategory(editingProduct.category)) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#C8C2B8] mb-1">Stone Charges (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={editingProduct.stoneCharges}
                        onChange={(e) => setEditingProduct({ ...editingProduct, stoneCharges: Number(e.target.value) })}
                        className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-[#C8C2B8] mb-1">
                        Stone Details {isStoneCategory(editingProduct.category) ? '(carat, clarity, color, certificate)' : '(optional)'}
                      </label>
                      <input
                        value={editingProduct.stoneDetails || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, stoneDetails: e.target.value })}
                        placeholder="e.g. 0.75ct VVS1 F-color Round, IGI Cert #LG12345"
                        className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Section 3: Pricing, Making Charges & Stock */}
              <div className="space-y-3">
                <h3 className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#D4AF37] border-b border-[#282830] pb-1.5">
                  3 · Pricing, Making Charges &amp; Stock Control
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {!isFixedPriceCategory(editingProduct.category) && (
                    <>
                      <div>
                        <label className="block text-[11px] text-[#C8C2B8] mb-1">Making Charge Type</label>
                        <select
                          value={editingProduct.makingChargeType}
                          onChange={(e) =>
                            setEditingProduct({
                              ...editingProduct,
                              makingChargeType: e.target.value as 'per_gram' | 'percentage' | 'fixed',
                            })
                          }
                          className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg outline-none"
                        >
                          <option value="per_gram">Per Gram (₹/g)</option>
                          <option value="percentage">Percentage (%)</option>
                          <option value="fixed">Fixed Flat (₹)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#C8C2B8] mb-1">Making Charge Value</label>
                        <input
                          type="number"
                          min="0"
                          value={editingProduct.makingChargeValue}
                          onChange={(e) =>
                            setEditingProduct({ ...editingProduct, makingChargeValue: Number(e.target.value) })
                          }
                          className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#C8C2B8] mb-1">Wastage (%)</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="50"
                          value={editingProduct.wastagePercent}
                          onChange={(e) =>
                            setEditingProduct({ ...editingProduct, wastagePercent: Number(e.target.value) })
                          }
                          className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                        />
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Purchase Cost (₹) · Private</label>
                    <input
                      type="number"
                      min="0"
                      value={editingProduct.purchaseCost}
                      onChange={(e) => setEditingProduct({ ...editingProduct, purchaseCost: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">
                      Selling Price (₹) {livePriceCalc && livePriceCalc.metalRate > 0 ? '· Auto' : '*'}
                    </label>
                    {livePriceCalc && livePriceCalc.metalRate > 0 ? (
                      <div className="px-3 py-2 bg-[#17171C] border border-[#D4AF37]/40 rounded-lg font-mono font-bold text-[#E6C667]">
                        ₹{livePriceCalc.totalSellingPrice.toLocaleString('en-IN')}
                      </div>
                    ) : (
                      <input
                        type="number"
                        min="0"
                        value={editingProduct.sellingPrice}
                        onChange={(e) => setEditingProduct({ ...editingProduct, sellingPrice: Number(e.target.value) })}
                        className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Current Stock Qty</label>
                    <input
                      type="number"
                      min="0"
                      value={editingProduct.stockCount}
                      onChange={(e) => setEditingProduct({ ...editingProduct, stockCount: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Low-Stock Alert Threshold</label>
                    <input
                      type="number"
                      min="0"
                      value={editingProduct.lowStockThreshold ?? 2}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, lowStockThreshold: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Storage Location</label>
                    <select
                      value={editingProduct.location}
                      onChange={(e) => setEditingProduct({ ...editingProduct, location: e.target.value as any })}
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg outline-none"
                    >
                      {LOCATION_OPTIONS.map((loc) => (
                        <option key={loc.value} value={loc.value}>
                          {loc.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">GST Rate (%)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="28"
                      value={editingProduct.taxRate ?? 3}
                      onChange={(e) => setEditingProduct({ ...editingProduct, taxRate: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                    />
                  </div>
                </div>

                {livePriceCalc && livePriceCalc.metalRate > 0 && (
                  <div className="bg-[#141418] border border-[#D4AF37]/25 rounded-lg p-3 flex flex-wrap gap-x-5 gap-y-1 text-[11px] font-mono text-[#C8C2B8]">
                    <span>Live Rate: <strong className="text-[#FAF7F0]">₹{livePriceCalc.metalRate}/g</strong></span>
                    <span>Metal: <strong className="text-[#FAF7F0]">₹{livePriceCalc.metalValue.toLocaleString('en-IN')}</strong></span>
                    <span>Making: <strong className="text-[#FAF7F0]">₹{livePriceCalc.makingCharges.toLocaleString('en-IN')}</strong></span>
                    <span>Stones: <strong className="text-[#FAF7F0]">₹{livePriceCalc.stoneCharges.toLocaleString('en-IN')}</strong></span>
                    <span>GST ({livePriceCalc.gstPercent}%): <strong className="text-[#FAF7F0]">₹{livePriceCalc.gstAmount.toLocaleString('en-IN')}</strong></span>
                  </div>
                )}
              </div>

              {/* Section 4: Image Gallery */}
              <div className="space-y-3">
                <h3 className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#D4AF37] border-b border-[#282830] pb-1.5">
                  4 · Product Image Gallery (up to 8 images)
                </h3>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={newGalleryUrl}
                    onChange={(e) => setNewGalleryUrl(e.target.value)}
                    placeholder="Paste https:// image URL..."
                    className="flex-1 px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddGalleryUrl}
                    className="px-3 py-2 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#282830] text-[#E6C667] font-semibold cursor-pointer"
                  >
                    Add URL
                  </button>
                  <button
                    type="button"
                    disabled={uploadingImg}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#D4AF37]/40 text-[#FAF7F0] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>{uploadingImg ? 'Uploading...' : 'Upload Photo'}</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleUploadImageFile}
                  />
                </div>

                {(editingProduct.galleryImages || []).length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                    {(editingProduct.galleryImages || []).map((url, idx) => {
                      const isPrimary = editingProduct.imageUrl === url || (!editingProduct.imageUrl && idx === 0);
                      return (
                        <div
                          key={`${url.slice(0, 32)}_${idx}`}
                          className={`relative aspect-square rounded-lg overflow-hidden border ${
                            isPrimary ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]/40' : 'border-[#282830]'
                          } bg-[#17171C] group`}
                        >
                          <img src={url} alt={`Preview ${idx + 1}`} className="w-full h-full object-cover" />
                          <div className="absolute inset-x-0 bottom-0 bg-black/75 p-1 flex items-center justify-between text-[9px]">
                            <button
                              type="button"
                              onClick={() => setEditingProduct({ ...editingProduct, imageUrl: url })}
                              className={`flex items-center gap-0.5 cursor-pointer ${
                                isPrimary ? 'text-[#E6C667] font-bold' : 'text-[#C8C2B8]'
                              }`}
                            >
                              <Star className="w-2.5 h-2.5" /> {isPrimary ? 'Main' : 'Set'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveGalleryImage(url)}
                              className="text-rose-400 hover:text-rose-200 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Section 5: Supplier / Karigar, Description & Private Notes */}
              <div className="space-y-3">
                <h3 className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#D4AF37] border-b border-[#282830] pb-1.5">
                  5 · Supplier / Karigar Reference &amp; Descriptions
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Supplier (Private)</label>
                    <select
                      value={editingProduct.supplierId || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, supplierId: e.target.value })}
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg outline-none"
                    >
                      <option value="">None / Direct Purchase</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.companyName || s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Karigar / Artisan (Private)</label>
                    <select
                      value={editingProduct.karigarId || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, karigarId: e.target.value })}
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg outline-none"
                    >
                      <option value="">None / Ready Stock</option>
                      {karigars.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Customer-Facing Description</label>
                    <textarea
                      rows={3}
                      value={editingProduct.description}
                      onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                      placeholder="Craftsmanship details shown on the online storefront..."
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Internal Shop Notes (Never shown online)</label>
                    <textarea
                      rows={3}
                      value={editingProduct.internalNotes || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, internalNotes: e.target.value })}
                      placeholder="Purchase bill ref, locker tray number, bargaining margin notes..."
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Section 6: Customer Storefront Visibility */}
              <div className="space-y-2">
                <h3 className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#D4AF37] border-b border-[#282830] pb-1.5">
                  6 · Customer Storefront Visibility
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
                  {[
                    { key: 'showOnline', label: 'Show Online' },
                    { key: 'allowBooking', label: 'Allow Booking' },
                    { key: 'showPriceOnline', label: 'Show Price Online' },
                    { key: 'showWeightOnline', label: 'Show Weight Online' },
                  ].map((opt) => (
                    <label
                      key={opt.key}
                      className="flex items-center gap-2 bg-[#141418] border border-[#282830] rounded-lg px-3 py-2 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean((editingProduct as any)[opt.key])}
                        onChange={(e) =>
                          setEditingProduct({ ...editingProduct, [opt.key]: e.target.checked })
                        }
                        className="accent-[#D4AF37]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#282830] bg-[#0B0B0D] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowEditor(false);
                  setEditingProduct(null);
                }}
                className="px-4 py-2 rounded-lg border border-[#282830] bg-[#17171C] hover:bg-[#22222A] text-xs font-semibold text-[#C8C2B8] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E6C667] disabled:bg-[#282830] text-[#050506] text-xs font-bold cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Barcode Tag Label Modal */}
      {barcodeProduct && (
        <BarcodeLabelModal
          product={barcodeProduct}
          shopName={currentShop?.name || 'New Tehare Jewellers'}
          onClose={() => setBarcodeProduct(null)}
        />
      )}

      {/* Barcode Scanner Modal */}
      {showScanner && (
        <BarcodeScannerModal
          shopId={shopId}
          onProductFound={(prod) => {
            setShowScanner(false);
            if (canEdit && !prod.isArchived) {
              openEditModal(prod);
            } else {
              setSearchQuery(prod.sku);
              setBanner({ type: 'success', msg: `Found ${prod.name} (${prod.sku}) · Stock: ${prod.stockCount} pcs.` });
            }
          }}
          onClose={() => setShowScanner(false)}
        />
      )}

      {/* Bulk CSV Import Modal */}
      {showBulkImport && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#F7F5F0] rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 relative border border-[#D4AF37]/40">
            <button
              type="button"
              onClick={() => setShowBulkImport(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-stone-200 hover:bg-stone-300 text-stone-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <DataMigrationView
              onImportComplete={() => {
                loadData();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
