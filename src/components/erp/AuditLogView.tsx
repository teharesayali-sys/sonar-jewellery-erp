import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { History, ShieldCheck, Search, RefreshCw, AlertCircle } from 'lucide-react';

interface AuditRow {
  id: string;
  shopId?: string;
  timestamp: string;
  userId: string;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId: string;
  previousValue?: any;
  newValue?: any;
  ipAddress?: string;
  details: string;
}

export const AuditLogView: React.FC = () => {
  const { currentOrg } = useAuth();
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getShopAuditLogs(currentOrg.id);
      setLogs(res.logs || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [currentOrg.id]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const actions = Array.from(new Set(logs.map((l) => l.action))).sort();

  const filtered = logs.filter((l) => {
    if (actionFilter !== 'all' && l.action !== actionFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (l.details || '').toLowerCase().includes(q) ||
      (l.action || '').toLowerCase().includes(q) ||
      (l.userName || '').toLowerCase().includes(q) ||
      (l.entityType || '').toLowerCase().includes(q) ||
      (l.entityId || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-stone-200">
        <div>
          <h2 className="text-base sm:text-lg font-bold font-display text-stone-900 tracking-tight flex items-center gap-2">
            <History className="w-4 h-4 text-amber-600" />
            <span>Immutable Activity &amp; Audit Trail</span>
          </h2>
          <p className="text-xs text-stone-500">
            Append-only log of invoices, stock movements, metal rate updates, staff changes, and support grants.
          </p>
        </div>

        <button
          onClick={loadLogs}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg text-xs font-semibold cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-stone-200 shadow-xs overflow-hidden">
        <div className="p-3 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-stone-50/70">
          <div className="flex items-center gap-2 text-xs font-semibold text-stone-700">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Showing {filtered.length} of {logs.length} recorded events (Read-Only)</span>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="bg-white border border-stone-300 rounded px-2 py-1 text-xs text-stone-800"
            >
              <option value="all">All Actions</option>
              {actions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search user, action, invoice..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-56 bg-white border border-stone-300 rounded pl-8 pr-2.5 py-1 text-xs text-stone-900"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-stone-400">Loading audit events...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-stone-400">No audit records match your filter.</div>
        ) : (
          <div className="divide-y divide-stone-100 text-xs max-h-[520px] overflow-y-auto">
            {filtered.map((log) => (
              <div
                key={log.id}
                className="p-3.5 hover:bg-stone-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-stone-100 text-stone-800 uppercase border border-stone-200">
                      {log.action}
                    </span>
                    <span className="font-semibold text-stone-900">{log.details}</span>
                  </div>
                  <div className="text-[11px] text-stone-500 font-mono flex flex-wrap items-center gap-2">
                    <span>
                      User: {log.userName} ({log.userRole})
                    </span>
                    <span>·</span>
                    <span>
                      Entity: {log.entityType} ({log.entityId})
                    </span>
                  </div>
                </div>

                <div className="text-right font-mono text-[11px] text-stone-500 shrink-0">
                  {new Date(log.timestamp).toLocaleString('en-IN')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
