import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Category } from '../../types';
import {
  Plus,
  Trash2,
  X,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Edit3,
  Power,
  Layers,
  Save,
} from 'lucide-react';

const STANDARD_CATEGORIES = [
  { name: 'Gold Jewellery', slug: 'gold', gstPercent: 3, hsnCode: '7113', icon: 'Au' },
  { name: 'Silver Jewellery', slug: 'silver', gstPercent: 3, hsnCode: '7114', icon: 'Ag' },
  { name: 'Diamond Jewellery', slug: 'diamond', gstPercent: 3, hsnCode: '7113', icon: 'Dia' },
  { name: 'Platinum Jewellery', slug: 'platinum', gstPercent: 3, hsnCode: '7113', icon: 'Pt' },
  { name: 'Gemstone Jewellery', slug: 'gemstone', gstPercent: 3, hsnCode: '7113', icon: 'Gm' },
  { name: '1 Gram Jewellery', slug: 'one_gram', gstPercent: 3, hsnCode: '7117', icon: '1G' },
  { name: 'Coins and Bars', slug: 'coins', gstPercent: 3, hsnCode: '7118', icon: 'Cn' },
  { name: 'Artificial Jewellery', slug: 'imitation', gstPercent: 5, hsnCode: '7117', icon: 'Art' },
  { name: 'Other Jewellery Items', slug: 'other', gstPercent: 3, hsnCode: '7113', icon: 'Oth' },
];

export const CategoriesView: React.FC = () => {
  const { currentShop, currentUser } = useAuth();
  const shopId = currentShop?.id || 'shop_tehare';
  const canEdit =
    currentUser.role === 'owner' ||
    currentUser.role === 'manager' ||
    currentUser.role === 'platform_admin';

  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [showCatModal, setShowCatModal] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catIcon, setCatIcon] = useState('Au');
  const [catGst, setCatGst] = useState<number>(3);
  const [catHsn, setCatHsn] = useState<string>('7113');
  const [catOrder, setCatOrder] = useState<number>(0);

  const [newSubName, setNewSubName] = useState('');
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editingSubName, setEditingSubName] = useState('');

  const loadCategories = useCallback(
    async (keepSelectedId?: string) => {
      setLoading(true);
      try {
        const res = await api.getShopCategories(shopId);
        const list = (res.categories || []) as Category[];
        setCategories(list);
        const targetId = keepSelectedId || selectedCategory?.id;
        const match = list.find((c) => c.id === targetId);
        setSelectedCategory(match || list[0] || null);
      } catch (err: any) {
        setBanner({ type: 'error', msg: err.message || 'Failed to load categories.' });
      } finally {
        setLoading(false);
      }
    },
    [shopId, selectedCategory?.id]
  );

  useEffect(() => {
    loadCategories();
  }, [shopId]);

  const saveCategoryToServer = async (cat: any, selectId?: string, successMsg?: string) => {
    try {
      const res = await api.saveShopCategory(shopId, cat);
      await loadCategories(selectId || res.category?.id || cat.id);
      if (successMsg) setBanner({ type: 'success', msg: successMsg });
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to save category.' });
    }
  };

  const handleSeedMissingDefaults = async () => {
    if (!canEdit) return;
    const existingSlugs = new Set(categories.map((c) => c.slug.toLowerCase()));
    let added = 0;
    for (let i = 0; i < STANDARD_CATEGORIES.length; i++) {
      const def = STANDARD_CATEGORIES[i];
      if (existingSlugs.has(def.slug)) continue;
      await api.saveShopCategory(shopId, {
        ...def,
        displayOrder: categories.length + added + 1,
        showOnline: true,
        isActive: true,
        subcategories: [],
      });
      added++;
    }
    await loadCategories();
    setBanner({
      type: 'success',
      msg: added > 0 ? `Added ${added} missing standard jewellery categories.` : 'All 9 standard jewellery categories are already configured.',
    });
  };

  const openAddCategory = () => {
    setEditingCatId(null);
    setCatName('');
    setCatSlug('');
    setCatIcon('JW');
    setCatGst(3);
    setCatHsn('7113');
    setCatOrder(categories.length + 1);
    setShowCatModal(true);
  };

  const openEditCategory = (cat: any) => {
    setEditingCatId(cat.id);
    setCatName(cat.name);
    setCatSlug(cat.slug);
    setCatIcon(cat.icon || 'JW');
    setCatGst(cat.gstPercent ?? 3);
    setCatHsn(cat.hsnCode || '7113');
    setCatOrder(cat.displayOrder ?? 0);
    setShowCatModal(true);
  };

  const handleSubmitCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const slug = (catSlug || catName).toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    const existing = categories.find((c) => c.id === editingCatId);
    await saveCategoryToServer(
      {
        id: editingCatId || undefined,
        name: catName.trim(),
        slug,
        icon: catIcon.trim() || 'JW',
        displayOrder: Number(catOrder) || 0,
        showOnline: existing ? existing.showOnline : true,
        isActive: existing ? existing.isActive : true,
        gstPercent: Number(catGst),
        hsnCode: catHsn.trim() || '7113',
        subcategories: existing?.subcategories || [],
      },
      editingCatId || undefined,
      editingCatId ? `Updated "${catName.trim()}".` : `Created category "${catName.trim()}".`
    );
    setShowCatModal(false);
  };

  const handleDeleteCategory = async (cat: Category) => {
    if (!canEdit) return;
    try {
      await api.deleteShopCategory(shopId, cat.id);
      setBanner({ type: 'success', msg: `Deleted category "${cat.name}".` });
      await loadCategories();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Cannot delete category.' });
    }
  };

  const handleAddSub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCategory || !newSubName.trim() || !canEdit) return;
    const sub = {
      id: `sub_${Date.now()}`,
      name: newSubName.trim(),
      slug: newSubName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      showOnline: true,
      isActive: true,
      displayOrder: (selectedCategory.subcategories || []).length,
    };
    const updated = {
      ...selectedCategory,
      subcategories: [...(selectedCategory.subcategories || []), sub],
    };
    setNewSubName('');
    await saveCategoryToServer(updated, selectedCategory.id, `Added subcategory "${sub.name}".`);
  };

  const handleSaveSubRename = async (subId: string) => {
    if (!selectedCategory || !editingSubName.trim()) return;
    const updated = {
      ...selectedCategory,
      subcategories: (selectedCategory.subcategories || []).map((s: any) =>
        s.id === subId
          ? {
              ...s,
              name: editingSubName.trim(),
              slug: editingSubName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            }
          : s
      ),
    };
    setEditingSubId(null);
    await saveCategoryToServer(updated, selectedCategory.id, 'Subcategory updated.');
  };

  const handleToggleSubActive = async (subId: string) => {
    if (!selectedCategory || !canEdit) return;
    const updated = {
      ...selectedCategory,
      subcategories: (selectedCategory.subcategories || []).map((s: any) =>
        s.id === subId ? { ...s, isActive: s.isActive === false ? true : false } : s
      ),
    };
    await saveCategoryToServer(updated, selectedCategory.id);
  };

  const handleToggleSubOnline = async (subId: string) => {
    if (!selectedCategory || !canEdit) return;
    const updated = {
      ...selectedCategory,
      subcategories: (selectedCategory.subcategories || []).map((s: any) =>
        s.id === subId ? { ...s, showOnline: !s.showOnline } : s
      ),
    };
    await saveCategoryToServer(updated, selectedCategory.id);
  };

  const handleDeleteSub = async (subId: string) => {
    if (!selectedCategory || !canEdit) return;
    const updated = {
      ...selectedCategory,
      subcategories: (selectedCategory.subcategories || []).filter((s) => s.id !== subId),
    };
    await saveCategoryToServer(updated, selectedCategory.id, 'Subcategory removed.');
  };

  const missingDefaultsCount = STANDARD_CATEGORIES.filter(
    (d) => !categories.some((c) => c.slug.toLowerCase() === d.slug)
  ).length;

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      <div className="bg-[#0B0B0D] border border-[#282830] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[#FAF7F0]">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#D4AF37]">
            SONAR · Taxonomy &amp; GST Classification
          </div>
          <h1 className="text-xl sm:text-2xl font-bold font-display mt-0.5 tracking-tight">
            Categories &amp; Subcategories
          </h1>
          <p className="text-xs text-[#9A948A] mt-0.5">
            Organize Gold, Silver, Diamond, Platinum, Gemstone, 1-Gram, Coins, Artificial &amp; Other jewellery items.
          </p>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            {missingDefaultsCount > 0 && (
              <button
                type="button"
                onClick={handleSeedMissingDefaults}
                className="px-3 py-2 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#D4AF37]/40 text-[#E6C667] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                Add {missingDefaultsCount} Standard Categories
              </button>
            )}
            <button
              type="button"
              onClick={openAddCategory}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E6C667] text-[#050506] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Category
            </button>
          </div>
        )}
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center justify-between border ${
            banner.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
              : 'bg-rose-950/90 border-rose-500/40 text-rose-100'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400" />
            )}
            {banner.msg}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Category List */}
        <div className="bg-[#0D0D10] border border-[#282830] rounded-2xl p-4 space-y-3 text-[#FAF7F0]">
          <h2 className="text-[11px] font-mono uppercase tracking-wider text-[#9A948A] border-b border-[#282830] pb-2">
            Master Categories ({categories.length})
          </h2>

          {loading ? (
            <div className="py-10 text-center text-xs text-[#9A948A]">Loading categories...</div>
          ) : (
            <div className="space-y-1.5 max-h-[580px] overflow-y-auto">
              {categories.map((cat: any) => {
                const isSelected = selectedCategory?.id === cat.id;
                return (
                  <div
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-[#D4AF37]/12 border-[#D4AF37]/50'
                        : 'bg-[#141418] border-[#282830] hover:border-[#3C3C47]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-[#1C1C23] border border-[#282830] flex items-center justify-center text-[10px] font-mono font-bold text-[#E6C667] shrink-0">
                        {String(cat.icon || 'JW').slice(0, 3)}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#FAF7F0] truncate flex items-center gap-1.5">
                          <span>{cat.name}</span>
                          {!cat.isActive && (
                            <span className="text-[9px] font-mono bg-stone-800 text-stone-400 px-1.5 py-0.5 rounded">
                              Inactive
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-[#9A948A]">
                          {(cat.subcategories || []).length} sub · HSN {cat.hsnCode || '7113'} · {cat.gstPercent ?? 3}% GST
                        </div>
                      </div>
                    </div>

                    {canEdit && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          saveCategoryToServer({ ...cat, showOnline: !cat.showOnline }, cat.id);
                        }}
                        title={cat.showOnline ? 'Visible online' : 'Hidden online'}
                        className={`p-1.5 rounded cursor-pointer ${
                          cat.showOnline ? 'text-emerald-400 hover:bg-emerald-950/50' : 'text-[#6E6A63] hover:bg-[#1C1C23]'
                        }`}
                      >
                        {cat.showOnline ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Subcategory Management */}
        <div className="md:col-span-2 bg-[#0D0D10] border border-[#282830] rounded-2xl p-5 space-y-5 text-[#FAF7F0]">
          {selectedCategory ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#282830] pb-4">
                <div>
                  <h2 className="text-base font-bold font-display text-[#FAF7F0]">{selectedCategory.name}</h2>
                  <p className="text-[11px] font-mono text-[#9A948A]">
                    Slug: {selectedCategory.slug} · HSN {(selectedCategory as any).hsnCode || '7113'} · Default GST {(selectedCategory as any).gstPercent ?? 3}%
                  </p>
                </div>

                {canEdit && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditCategory(selectedCategory)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#282830] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#E6C667]" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        saveCategoryToServer(
                          { ...selectedCategory, isActive: !selectedCategory.isActive },
                          selectedCategory.id,
                          selectedCategory.isActive ? 'Category deactivated.' : 'Category activated.'
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#282830] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Power className="w-3.5 h-3.5 text-amber-400" />
                      {selectedCategory.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(selectedCategory)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-950/50 hover:bg-rose-900/50 border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                )}
              </div>

              {canEdit && (
                <form onSubmit={handleAddSub} className="flex gap-2">
                  <input
                    value={newSubName}
                    onChange={(e) => setNewSubName(e.target.value)}
                    placeholder="Add subcategory (e.g. Bridal Necklace, Daily Wear Ring, Antique Jhumka)..."
                    className="flex-1 px-3 py-2 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg text-xs outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E6C667] text-[#050506] text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </form>
              )}

              <div className="space-y-2">
                {(selectedCategory.subcategories || []).length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#9A948A] bg-[#141418] border border-dashed border-[#282830] rounded-xl">
                    No subcategories defined yet for {selectedCategory.name}.
                  </div>
                ) : (
                  (selectedCategory.subcategories || []).map((sub: any) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-2 bg-[#141418] border border-[#282830] rounded-xl px-3.5 py-2.5 text-xs"
                    >
                      {editingSubId === sub.id ? (
                        <div className="flex-1 flex items-center gap-2">
                          <input
                            value={editingSubName}
                            onChange={(e) => setEditingSubName(e.target.value)}
                            className="flex-1 px-2.5 py-1 bg-[#0B0B0D] border border-[#D4AF37] rounded text-xs outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveSubRename(sub.id)}
                            className="px-2.5 py-1 rounded bg-[#D4AF37] text-[#050506] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Save className="w-3 h-3" /> Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSubId(null)}
                            className="p-1 text-[#9A948A] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div>
                            <div className="font-semibold text-[#FAF7F0] flex items-center gap-2">
                              <span>{sub.name}</span>
                              {sub.isActive === false && (
                                <span className="text-[9px] font-mono bg-stone-800 text-stone-400 px-1.5 py-0.5 rounded">
                                  Inactive
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] font-mono text-[#9A948A]">{sub.slug}</div>
                          </div>

                          {canEdit && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleToggleSubOnline(sub.id)}
                                title={sub.showOnline ? 'Visible online' : 'Hidden online'}
                                className={`p-1.5 rounded cursor-pointer ${
                                  sub.showOnline ? 'text-emerald-400 hover:bg-emerald-950/50' : 'text-[#6E6A63]'
                                }`}
                              >
                                {sub.showOnline ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSubId(sub.id);
                                  setEditingSubName(sub.name);
                                }}
                                title="Edit Subcategory"
                                className="p-1.5 rounded hover:bg-[#22222A] text-[#FAF7F0] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleSubActive(sub.id)}
                                title={sub.isActive === false ? 'Activate' : 'Deactivate'}
                                className="p-1.5 rounded hover:bg-[#22222A] text-amber-400 cursor-pointer"
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSub(sub.id)}
                                title="Delete Subcategory"
                                className="p-1.5 rounded hover:bg-rose-950/60 text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-xs text-[#9A948A]">
              Select a category on the left to manage its subcategories.
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Category Modal */}
      {showCatModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitCategory}
            className="bg-[#0D0D10] border border-[#D4AF37]/35 rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4 text-[#FAF7F0]"
          >
            <div className="flex items-center justify-between border-b border-[#282830] pb-3">
              <h3 className="font-display text-base font-bold text-[#E6C667]">
                {editingCatId ? 'Edit Category' : 'Add Custom Category'}
              </h3>
              <button type="button" onClick={() => setShowCatModal(false)} className="text-[#9A948A] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] text-[#C8C2B8] mb-1">Category Name *</label>
                <input
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="e.g. Temple Jewellery"
                  className="w-full px-3 py-2 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#C8C2B8] mb-1">Badge Code</label>
                  <input
                    value={catIcon}
                    onChange={(e) => setCatIcon(e.target.value)}
                    maxLength={4}
                    className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#C8C2B8] mb-1">Display Order</label>
                  <input
                    type="number"
                    value={catOrder}
                    onChange={(e) => setCatOrder(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#C8C2B8] mb-1">GST (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="28"
                    value={catGst}
                    onChange={(e) => setCatGst(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#C8C2B8] mb-1">HSN Code</label>
                  <input
                    value={catHsn}
                    onChange={(e) => setCatHsn(e.target.value)}
                    className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCatModal(false)}
                className="px-4 py-2 rounded-lg bg-[#17171C] border border-[#282830] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E6C667] text-[#050506] text-xs font-bold cursor-pointer"
              >
                Save Category
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
