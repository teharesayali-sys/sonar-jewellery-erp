import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { KarigarJob, KarigarJobStatus, MetalCategory, KarigarProfile } from '../../types';
import {
  Scale,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Copy,
  X,
  MessageSquare,
  Send,
  Users,
  AlertCircle,
} from 'lucide-react';

export const KarigarView: React.FC = () => {
  const { currentShop, currentBranch, currentUser } = useAuth();
  const shopId = currentShop?.id || 'shop_tehare';
  const canEdit = currentUser.role === 'owner' || currentUser.role === 'manager' || currentUser.role === 'platform_admin';

  const [jobs, setJobs] = useState<KarigarJob[]>([]);
  const [profiles, setProfiles] = useState<KarigarProfile[]>([]);
  const [activeTab, setActiveTab] = useState<'jobs' | 'karigars'>('jobs');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showNewJobModal, setShowNewJobModal] = useState(false);
  const [showAddKarigarModal, setShowAddKarigarModal] = useState(false);
  const [activeJobForReceive, setActiveJobForReceive] = useState<KarigarJob | null>(null);
  const [messageModalJob, setMessageModalJob] = useState<KarigarJob | null>(null);

  const [kName, setKName] = useState('');
  const [kPhone, setKPhone] = useState('');
  const [kSpecialization, setKSpecialization] = useState('Gold Chain');
  const [kSkills, setKSkills] = useState('Machine Link, Laser Soldering');
  const [kExp, setKExp] = useState(10);
  const [kNotes, setKNotes] = useState('');

  const [designName, setDesignName] = useState('');
  const [selectedKarigarId, setSelectedKarigarId] = useState('');
  const [category, setCategory] = useState<MetalCategory>('gold');
  const [purity, setPurity] = useState('22K');
  const [issuedMetalWeight, setIssuedMetalWeight] = useState(38.5);
  const [wastageAllowedPercent, setWastageAllowedPercent] = useState(1.5);
  const [labourCharges, setLabourCharges] = useState(4500);
  const [dueDate, setDueDate] = useState('');
  const [instructions, setInstructions] = useState('');

  const [receiveFinishedWeight, setReceiveFinishedWeight] = useState<number>(37.5);
  const [receiveScrapWeight, setReceiveScrapWeight] = useState<number>(0.5);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [jobsRes, kRes] = await Promise.all([
        api.getShopKarigarJobs(shopId),
        api.getShopKarigars(shopId),
      ]);
      setJobs(jobsRes.jobs || []);
      const kList = kRes.karigars || [];
      setProfiles(kList);
      if (kList.length > 0 && !selectedKarigarId) {
        setSelectedKarigarId(kList[0].id);
      }
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to load karigar data.' });
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedProfile = profiles.find((p) => p.id === selectedKarigarId) || profiles[0];
  const expectedFinishedWeight = Number((issuedMetalWeight * (1 - wastageAllowedPercent / 100)).toFixed(2));

  const STATUS_FLOW: KarigarJobStatus[] = [
    'assigned',
    'message_ready',
    'message_sent',
    'work_received',
    'in_progress',
    'ready',
    'checked',
    'returned',
    'completed',
  ];

  const handleUpdateStatus = async (job: KarigarJob, nextStatus: KarigarJobStatus) => {
    if (!canEdit) return;
    try {
      await api.updateShopKarigarJob(shopId, job.id, { status: nextStatus });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to update job status.' });
    }
  };

  const handleCreateKarigar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kName.trim() || !kPhone.trim()) return;
    try {
      await api.createShopKarigar(shopId, {
        name: kName.trim(),
        phone: kPhone.trim(),
        specialization: [kSpecialization],
        workTypes: kSkills.split(',').map((s) => s.trim()).filter(Boolean),
        experienceYears: Number(kExp) || 0,
        notes: kNotes.trim(),
      });
      setShowAddKarigarModal(false);
      setKName('');
      setKPhone('');
      setKNotes('');
      setBanner({ type: 'success', msg: 'Karigar profile added.' });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to create karigar.' });
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!designName.trim() || !selectedProfile) return;
    try {
      const res = await api.createShopKarigarJob(shopId, {
        branchId: currentBranch.id || 'main',
        karigarId: selectedProfile.id,
        karigarName: selectedProfile.name,
        karigarPhone: selectedProfile.phone,
        designName: designName.trim(),
        category,
        purity,
        description: instructions.trim() || `Handcrafted ${purity} custom design.`,
        issuedMetalWeight,
        expectedFinishedWeight,
        wastageAllowedPercent,
        labourCharges,
        dueDate: dueDate || new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0],
        status: 'message_ready',
      });
      setShowNewJobModal(false);
      setDesignName('');
      setInstructions('');
      setMessageModalJob(res.job);
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to assign karigar work.' });
    }
  };

  const handleReceivePiece = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeJobForReceive) return;
    try {
      await api.updateShopKarigarJob(shopId, activeJobForReceive.id, {
        actualFinishedWeight: receiveFinishedWeight,
        scrapReturnedWeight: receiveScrapWeight,
        status: 'ready',
      });
      setActiveJobForReceive(null);
      setBanner({ type: 'success', msg: 'Finished piece weight verified & logged.' });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to record finished piece.' });
    }
  };

  const generateJobMessageText = (job: KarigarJob) => {
    return `Hello ${job.karigarName},

New work from ${currentShop?.name || 'New Tehare Jewellers'}.

Work Order: ${job.jobOrderNumber}
Work: ${job.designName}
Issued: ${job.issuedMetalWeight} g (${job.purity})
Target Weight: ${job.expectedFinishedWeight} g
Due Date: ${job.dueDate}

Please confirm after receiving the work.

Thank you.`;
  };

  const getWhatsAppHref = (job: KarigarJob) => {
    const rawPhone = (job.karigarPhone || '').replace(/[^0-9]/g, '');
    const phoneWithCountry = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
    return `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(generateJobMessageText(job))}`;
  };

  const karigarSummary = profiles.map((p) => {
    const kJobs = jobs.filter((j) => j.karigarName === p.name || j.karigarId === p.id);
    const totalIssued = kJobs.reduce((acc, j) => acc + (j.issuedMetalWeight || 0), 0);
    const totalFinished = kJobs.reduce((acc, j) => acc + (j.actualFinishedWeight || 0), 0);
    const totalScrap = kJobs.reduce((acc, j) => acc + (j.scrapReturnedWeight || 0), 0);
    const balanceHolding = totalIssued - totalFinished - totalScrap;
    const pendingJobsCount = kJobs.filter((j) => j.status !== 'completed' && j.status !== 'returned').length;
    const unpaidLabour = kJobs
      .filter((j) => j.status !== 'completed')
      .reduce((acc, j) => acc + (j.labourCharges || 0), 0);

    return {
      profile: p,
      name: p.name,
      phone: p.phone,
      totalIssued: Number(totalIssued.toFixed(2)),
      totalFinished: Number(totalFinished.toFixed(2)),
      totalScrap: Number(totalScrap.toFixed(2)),
      balanceHolding: Number(balanceHolding.toFixed(2)),
      pendingJobsCount,
      unpaidLabour,
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-stone-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-display text-stone-900 tracking-tight">
            Karigar Work &amp; Goldsmith Management
          </h1>
          <p className="text-xs text-stone-500">
            Assign work orders, track bullion custody &amp; metal wastage variance. (No login needed for karigars).
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowAddKarigarModal(true)}
              className="px-3 py-1.5 bg-white border border-stone-300 text-stone-700 hover:bg-stone-50 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>+ Add Karigar</span>
            </button>
            <button
              onClick={() => setShowNewJobModal(true)}
              className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Give Work to Karigar</span>
            </button>
          </div>
        )}
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center justify-between border ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {banner.msg}
          </span>
          <button onClick={() => setBanner(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 border-b border-stone-200 pb-2 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('jobs')}
          className={`px-3 py-1.5 rounded-lg cursor-pointer ${
            activeTab === 'jobs' ? 'bg-amber-600 text-white' : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          Active Job Orders ({jobs.length})
        </button>
        <button
          onClick={() => setActiveTab('karigars')}
          className={`px-3 py-1.5 rounded-lg cursor-pointer ${
            activeTab === 'karigars' ? 'bg-amber-600 text-white' : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          Karigar Bullion Balances ({profiles.length})
        </button>
      </div>

      {loading ? (
        <div className="py-10 text-center text-xs text-stone-400">Loading karigar register...</div>
      ) : activeTab === 'jobs' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {jobs.length === 0 ? (
            <div className="col-span-2 text-center py-12 text-stone-500 text-xs bg-white rounded-xl border border-stone-200">
              No karigar jobs recorded yet.
            </div>
          ) : (
            jobs.map((job) => (
              <div
                key={job.id}
                className={`bg-white rounded-xl border p-4 shadow-xs space-y-3 ${
                  job.hasAnomaly ? 'border-rose-300 bg-rose-50/20' : 'border-stone-200'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] font-mono text-stone-500 uppercase">{job.jobOrderNumber}</span>
                    <h4 className="text-sm font-bold text-stone-900 mt-0.5">{job.designName}</h4>
                    <div className="text-xs text-stone-600 mt-0.5 flex items-center gap-1.5">
                      <span>Karigar:</span>
                      <span className="font-semibold text-stone-900">{job.karigarName}</span>
                      <span className="text-stone-400 font-mono">({job.karigarPhone})</span>
                    </div>
                  </div>

                  <div className="text-right space-y-1">
                    <select
                      aria-label="Karigar job status"
                      disabled={!canEdit}
                      value={job.status}
                      onChange={(e) => handleUpdateStatus(job, e.target.value as KarigarJobStatus)}
                      className={`text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded border ${
                        job.status === 'ready' || job.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : job.hasAnomaly
                          ? 'bg-rose-100 text-rose-800 border-rose-300'
                          : 'bg-amber-100 text-amber-800 border-amber-300'
                      }`}
                    >
                      {STATUS_FLOW.map((s) => (
                        <option key={s} value={s}>
                          {s.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                    <div className="text-[10px] text-stone-500 font-mono">Due: {job.dueDate}</div>
                  </div>
                </div>

                <div className="bg-stone-50 p-2.5 rounded-lg border border-stone-200 grid grid-cols-3 gap-2 text-center text-xs font-mono">
                  <div>
                    <span className="text-[10px] text-stone-500 block">Issued Metal</span>
                    <span className="font-bold text-stone-900">{job.issuedMetalWeight}g</span>
                    <span className="text-[9px] text-stone-400 block">{job.purity}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-stone-500 block">Finished Piece</span>
                    <span className="font-bold text-amber-800">
                      {job.actualFinishedWeight ? `${job.actualFinishedWeight}g` : `~${job.expectedFinishedWeight}g`}
                    </span>
                    <span className="text-[9px] text-stone-400 block">
                      {job.actualFinishedWeight ? 'Received' : 'Target'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-stone-500 block">Allowed Ghat</span>
                    <span className="font-bold text-stone-700">{job.wastageAllowedPercent}%</span>
                    <span className="text-[9px] text-stone-400 block">
                      ~{((job.issuedMetalWeight * job.wastageAllowedPercent) / 100).toFixed(2)}g
                    </span>
                  </div>
                </div>

                {job.hasAnomaly && (
                  <div className="p-2.5 bg-rose-100/70 border border-rose-300 rounded-lg text-rose-900 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block">Ghat / Wastage Variance Flagged</span>
                      <p className="text-[11px] leading-snug mt-0.5">
                        Variance: {job.weightVariance}g. {job.anomalyNotes || 'Check scrap weight before settling.'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs">
                  <button
                    onClick={() => setMessageModalJob(job)}
                    className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded font-semibold text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <MessageSquare className="w-3 h-3 text-amber-600" />
                    <span>Work Slip</span>
                  </button>

                  {canEdit && job.status !== 'ready' && job.status !== 'completed' ? (
                    <button
                      onClick={() => {
                        setActiveJobForReceive(job);
                        setReceiveFinishedWeight(job.expectedFinishedWeight || job.issuedMetalWeight);
                        setReceiveScrapWeight(0.5);
                      }}
                      className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded font-semibold text-[11px] cursor-pointer"
                    >
                      Receive Finished Piece →
                    </button>
                  ) : (
                    <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{job.status === 'completed' ? 'Completed' : 'Ready'}</span>
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-stone-200 shadow-xs overflow-hidden">
          <div className="p-3.5 border-b border-stone-200 bg-stone-50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-amber-600" />
              <h3 className="text-xs font-bold text-stone-900 uppercase font-mono tracking-wider">
                Karigar Metal Custody &amp; Bullion Balances
              </h3>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50/60 text-stone-600 font-semibold font-mono text-[11px] uppercase">
                  <th className="py-2.5 px-3">Goldsmith / Karigar</th>
                  <th className="py-2.5 px-3">Phone &amp; Skills</th>
                  <th className="py-2.5 px-3 text-right">Total Issued</th>
                  <th className="py-2.5 px-3 text-right">Received</th>
                  <th className="py-2.5 px-3 text-right">Scrap</th>
                  <th className="py-2.5 px-3 text-right font-bold text-amber-900">Metal In Hand</th>
                  <th className="py-2.5 px-3 text-center">Active Jobs</th>
                  <th className="py-2.5 px-3 text-right">Labour Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {karigarSummary.map((k, idx) => (
                  <tr key={idx} className="hover:bg-amber-50/20">
                    <td className="py-3 px-3">
                      <div className="font-bold text-stone-900">{k.name}</div>
                      <div className="text-[10px] text-stone-400 font-mono">{k.profile.experienceYears} yrs exp</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-stone-700 font-mono">{k.phone}</div>
                      <div className="text-[10px] text-amber-800 font-medium">
                        {(k.profile.specialization || []).join(', ')}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-stone-700">{k.totalIssued}g</td>
                    <td className="py-3 px-3 text-right font-mono text-stone-700">{k.totalFinished}g</td>
                    <td className="py-3 px-3 text-right font-mono text-stone-700">{k.totalScrap}g</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-amber-800">{k.balanceHolding}g</td>
                    <td className="py-3 px-3 text-center">
                      <span className="text-[10px] px-2 py-0.5 rounded font-mono font-bold bg-stone-100 text-stone-800">
                        {k.pendingJobsCount} jobs
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-stone-900">
                      ₹{k.unpaidLabour.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showNewJobModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-5 space-y-4 border border-stone-200 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200">
              <h3 className="text-sm font-bold text-stone-900 uppercase font-mono tracking-wider">
                Give Work to Karigar
              </h3>
              <button onClick={() => setShowNewJobModal(false)} className="text-stone-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateJob} className="space-y-3">
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Choose Karigar *</label>
                <select
                  required
                  value={selectedKarigarId}
                  onChange={(e) => setSelectedKarigarId(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900 font-medium"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-stone-700 font-semibold mb-1">Work / Ornament Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 22K Antique Bridal Choker"
                  value={designName}
                  onChange={(e) => setDesignName(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900 font-medium"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as MetalCategory)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900"
                  >
                    <option value="gold">Gold</option>
                    <option value="silver">Silver</option>
                    <option value="diamond">Diamond</option>
                    <option value="platinum">Platinum</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Purity</label>
                  <select
                    value={purity}
                    onChange={(e) => setPurity(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900"
                  >
                    <option value="22K">22K</option>
                    <option value="18K">18K</option>
                    <option value="925">925 Silver</option>
                    <option value="950">950 Platinum</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Metal Issued (g) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={issuedMetalWeight}
                    onChange={(e) => setIssuedMetalWeight(Number(e.target.value))}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono text-stone-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Allowed Ghat (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={wastageAllowedPercent}
                    onChange={(e) => setWastageAllowedPercent(Number(e.target.value))}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Target Weight (g)</label>
                  <input
                    type="number"
                    readOnly
                    value={expectedFinishedWeight}
                    className="w-full bg-amber-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono text-amber-900 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Due Date *</label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-stone-700 font-semibold mb-1">Agreed Labour Charges (₹)</label>
                <input
                  type="number"
                  value={labourCharges}
                  onChange={(e) => setLabourCharges(Number(e.target.value) || 0)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono"
                />
              </div>

              <div>
                <label className="block text-stone-700 font-semibold mb-1">Instructions</label>
                <textarea
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 text-stone-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowNewJobModal(false)}
                  className="px-3 py-1.5 bg-stone-100 text-stone-700 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-amber-600 text-white rounded font-semibold hover:bg-amber-700 cursor-pointer"
                >
                  Create &amp; Draft Slip →
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddKarigarModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 border border-stone-200 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200">
              <h3 className="text-sm font-bold text-stone-900 uppercase font-mono">Add New Karigar Profile</h3>
              <button onClick={() => setShowAddKarigarModal(false)} className="text-stone-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateKarigar} className="space-y-3">
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Karigar Name *</label>
                <input
                  type="text"
                  required
                  value={kName}
                  onChange={(e) => setKName(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Phone Number *</label>
                <input
                  type="text"
                  required
                  value={kPhone}
                  onChange={(e) => setKPhone(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Specialization</label>
                  <select
                    value={kSpecialization}
                    onChange={(e) => setKSpecialization(e.target.value)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                  >
                    <option value="Gold Ring">Gold Ring</option>
                    <option value="Gold Chain">Gold Chain</option>
                    <option value="Bridal Jewellery">Bridal Jewellery</option>
                    <option value="Silver Jewellery">Silver Jewellery</option>
                    <option value="Stone Setting">Stone Setting</option>
                    <option value="Repair">Repair &amp; Sizing</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Experience (yrs)</label>
                  <input
                    type="number"
                    min={0}
                    value={kExp}
                    onChange={(e) => setKExp(Number(e.target.value) || 0)}
                    className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Skills</label>
                <input
                  type="text"
                  value={kSkills}
                  onChange={(e) => setKSkills(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-stone-700 font-semibold mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={kNotes}
                  onChange={(e) => setKNotes(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded px-2.5 py-1.5"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowAddKarigarModal(false)}
                  className="px-3 py-1.5 bg-stone-100 text-stone-700 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-1.5 bg-amber-600 text-white rounded font-semibold cursor-pointer">
                  Save Karigar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {messageModalJob && (
        <div className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 border border-stone-200 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200">
              <h3 className="text-sm font-bold text-stone-900 uppercase font-mono flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-emerald-600" />
                <span>Job Order Message for {messageModalJob.karigarName}</span>
              </h3>
              <button onClick={() => setMessageModalJob(null)} className="text-stone-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-stone-100 p-3.5 rounded-lg border border-stone-300 font-mono text-[11px] whitespace-pre-line text-stone-800 leading-relaxed">
              {generateJobMessageText(messageModalJob)}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={getWhatsAppHref(messageModalJob)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleUpdateStatus(messageModalJob, 'message_sent')}
                className="py-2 px-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold flex items-center justify-center gap-1 text-center"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Open WhatsApp</span>
              </a>

              <button
                onClick={() => {
                  navigator.clipboard?.writeText(generateJobMessageText(messageModalJob));
                  setCopiedId(messageModalJob.id);
                  setTimeout(() => setCopiedId(null), 2000);
                }}
                className="py-2 px-2 bg-stone-800 hover:bg-stone-900 text-white rounded-lg font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedId === messageModalJob.id ? 'Copied!' : 'Copy Slip'}</span>
              </button>
            </div>

            <div className="pt-2 border-t flex justify-end">
              <button
                onClick={() => setMessageModalJob(null)}
                className="px-4 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {activeJobForReceive && (
        <div className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 border border-stone-200 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200">
              <h3 className="text-sm font-bold font-display text-stone-900">
                Receive Ornament from {activeJobForReceive.karigarName}
              </h3>
              <button onClick={() => setActiveJobForReceive(null)} className="text-stone-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-amber-50 p-2.5 rounded-lg border border-amber-200 font-mono text-[11px] text-amber-900">
              <div>Job: {activeJobForReceive.jobOrderNumber} — {activeJobForReceive.designName}</div>
              <div>Issued Metal Weight: {activeJobForReceive.issuedMetalWeight}g ({activeJobForReceive.purity})</div>
              <div>Allowed Wastage: {activeJobForReceive.wastageAllowedPercent}%</div>
            </div>

            <form onSubmit={handleReceivePiece} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Finished Ornament Wt (g) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={receiveFinishedWeight}
                    onChange={(e) => setReceiveFinishedWeight(Number(e.target.value))}
                    className="w-full bg-white border border-stone-300 rounded px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 font-semibold mb-1">Scrap Returned (g) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={receiveScrapWeight}
                    onChange={(e) => setReceiveScrapWeight(Number(e.target.value))}
                    className="w-full bg-white border border-stone-300 rounded px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setActiveJobForReceive(null)}
                  className="px-3 py-1.5 bg-stone-100 text-stone-700 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-1.5 bg-amber-600 text-white rounded font-semibold cursor-pointer">
                  Verify &amp; Save Weight
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
