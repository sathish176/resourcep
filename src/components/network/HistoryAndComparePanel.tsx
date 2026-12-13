import React, { useMemo, useState } from 'react';
import {
  History,
  FileDown,
  Trash2,
  GitCompareArrows,
  Eye,
  X,
  ArrowRight,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import type {
  DnsPerformanceResult,
  DnsResolutionResult,
  FirewallTestResult,
  SavedNetworkTest,
  SavedNetworkTestKind,
} from '../../types/network';
import { DiagnosticStatusBadge } from './StatusBadge';
import { exportDiagnosticPdf } from '../../utils/pdfReport';

export function HistoryAndComparePanel({
  history,
  studentName,
  studentEmail,
  onDelete,
}: {
  history: SavedNetworkTest[];
  studentName?: string;
  studentEmail?: string;
  onDelete: (id: string) => Promise<void>;
}) {
  const [filterKind, setFilterKind] = useState<'all' | SavedNetworkTestKind>('all');
  const [inspectItem, setInspectItem] = useState<SavedNetworkTest | null>(null);
  const [compareLeftId, setCompareLeftId] = useState<string>('');
  const [compareRightId, setCompareRightId] = useState<string>('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredHistory = useMemo(() => {
    if (filterKind === 'all') return history;
    return history.filter((item) => item.kind === filterKind);
  }, [history, filterKind]);

  const dnsComparable = useMemo(
    () => history.filter((item) => item.kind === 'dns' || item.kind === 'dns-performance'),
    [history]
  );

  const leftTest = useMemo(
    () => dnsComparable.find((i) => i.id === compareLeftId) || dnsComparable[0] || null,
    [dnsComparable, compareLeftId]
  );
  const rightTest = useMemo(
    () =>
      dnsComparable.find((i) => i.id === compareRightId) ||
      (dnsComparable.length > 1 ? dnsComparable[1] : null),
    [dnsComparable, compareRightId]
  );

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    await onDelete(id);
    setDeletingId(null);
    if (inspectItem?.id === id) setInspectItem(null);
  };

  const renderCompareDiff = () => {
    if (!leftTest || !rightTest || leftTest.id === rightTest.id) {
      return (
        <p className="text-xs text-slate-400">
          Save at least two DNS or DNS Performance tests to compare query latency, resolved values, and TTL differences side-by-side.
        </p>
      );
    }

    const latencyDelta =
      leftTest.latencyMs !== null && rightTest.latencyMs !== null
        ? rightTest.latencyMs - leftTest.latencyMs
        : null;

    if (leftTest.kind === 'dns' && rightTest.kind === 'dns') {
      const a = leftTest.payload as DnsResolutionResult;
      const b = rightTest.payload as DnsResolutionResult;
      const allTypes = Array.from(new Set([...a.records.map((r) => r.type), ...b.records.map((r) => r.type)]));

      return (
        <div className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-[#0A1128] border border-sky-400/25 p-3">
              <p className="text-slate-400">Baseline Run A</p>
              <p className="font-bold text-white mt-0.5">{a.domain}</p>
              <p className="text-[11px] font-mono-num text-sky-300 mt-1">
                {a.totalTimeMs}ms · {a.primaryResolver}
              </p>
            </div>
            <div className="rounded-xl bg-[#0A1128] border border-purple-400/25 p-3">
              <p className="text-slate-400">Comparison Run B</p>
              <p className="font-bold text-white mt-0.5">{b.domain}</p>
              <p className="text-[11px] font-mono-num text-purple-300 mt-1">
                {b.totalTimeMs}ms · {b.primaryResolver}
              </p>
            </div>
            <div className="rounded-xl bg-[#0A1128] border border-emerald-400/25 p-3">
              <p className="text-slate-400">Latency Delta (B − A)</p>
              <p
                className={`text-lg font-black font-mono-num mt-0.5 ${
                  latencyDelta === null
                    ? 'text-slate-300'
                    : latencyDelta <= 0
                    ? 'text-emerald-300'
                    : 'text-amber-300'
                }`}
              >
                {latencyDelta === null ? 'N/A' : `${latencyDelta > 0 ? '+' : ''}${latencyDelta}ms`}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0C1430] text-slate-300">
                <tr>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Run A ({a.domain})</th>
                  <th className="py-2.5 px-3">Run B ({b.domain})</th>
                  <th className="py-2.5 px-3">Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 bg-[#070C1F]">
                {allTypes.map((rtype) => {
                  const recA = a.records.find((r) => r.type === rtype);
                  const recB = b.records.find((r) => r.type === rtype);
                  const matched = recA?.value === recB?.value && recA?.status === recB?.status;
                  return (
                    <tr key={rtype}>
                      <td className="py-2.5 px-3 font-mono-num font-bold text-sky-300">{rtype}</td>
                      <td className="py-2.5 px-3 text-slate-200 max-w-xs truncate">
                        {recA ? `${recA.value} (TTL ${recA.ttl ?? 'N/A'}s)` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-200 max-w-xs truncate">
                        {recB ? `${recB.value} (TTL ${recB.ttl ?? 'N/A'}s)` : '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        {matched ? (
                          <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Match
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                            <ShieldAlert className="w-3.5 h-3.5" /> Changed
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    // Fallback comparison when comparing DNS Performance runs or mixed DNS runs
    return (
      <div className="grid sm:grid-cols-2 gap-3 text-xs">
        {[leftTest, rightTest].map((item, idx) => (
          <div key={item.id} className="rounded-xl bg-[#0A1128] border border-sky-400/25 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-sky-300">
                {idx === 0 ? 'Run A' : 'Run B'} · {item.kind === 'dns-performance' ? 'DNS Perf' : 'DNS Lookup'}
              </span>
              <DiagnosticStatusBadge status={item.overallStatus} size="xs" />
            </div>
            <p className="text-sm font-bold text-white">{item.target}</p>
            <p className="text-slate-300">{item.summaryMetric}</p>
            <p className="font-mono-num text-[11px] text-slate-400">
              Latency: {item.latencyMs !== null ? `${item.latencyMs}ms` : 'N/A'} ·{' '}
              {new Date(item.createdAt).toLocaleString()}
            </p>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Side-by-Side DNS Result Comparison */}
      <div className="rounded-2xl bg-[#070C1F]/90 border border-purple-400/30 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <GitCompareArrows className="w-4 h-4 text-purple-300" />
              Compare Previous DNS Results
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Compare latency, TTLs, and resolved record values across any two saved DNS runs
            </p>
          </div>
          {dnsComparable.length >= 2 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={leftTest?.id || ''}
                onChange={(e) => setCompareLeftId(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-[#0B132C] border border-sky-400/30 text-white"
              >
                {dnsComparable.map((item) => (
                  <option key={item.id} value={item.id}>
                    A: {item.target} ({new Date(item.createdAt).toLocaleTimeString()})
                  </option>
                ))}
              </select>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={rightTest?.id || ''}
                onChange={(e) => setCompareRightId(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-[#0B132C] border border-purple-400/30 text-white"
              >
                {dnsComparable.map((item) => (
                  <option key={item.id} value={item.id}>
                    B: {item.target} ({new Date(item.createdAt).toLocaleTimeString()})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        {renderCompareDiff()}
      </div>

      {/* Saved Test History List */}
      <div className="rounded-2xl bg-[#070C1F]/90 border border-sky-400/25 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <History className="w-4 h-4 text-sky-400" />
            Saved Diagnostic History ({filteredHistory.length})
          </h2>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'firewall', label: 'Firewall' },
                { id: 'dns', label: 'DNS Lookup' },
                { id: 'dns-performance', label: 'DNS Speed' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterKind(f.id)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  filterKind === f.id
                    ? 'bg-sky-500/25 border border-sky-400/50 text-sky-200'
                    : 'bg-[#0B132C] border border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="rounded-xl bg-[#0A1128] border border-white/10 p-8 text-center text-xs text-slate-400">
            No saved diagnostic tests yet. Run a Firewall or DNS test and click &ldquo;Save to History&rdquo; to store, compare, or export PDF reports.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredHistory.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-[#0A1128] border border-white/10 hover:border-sky-400/35 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 transition"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <DiagnosticStatusBadge status={item.overallStatus} size="xs" />
                    <span className="text-[11px] font-mono-num uppercase text-purple-300 font-bold">
                      {item.kind === 'firewall' ? 'Firewall' : item.kind === 'dns' ? 'DNS Resolution' : 'DNS Performance'}
                    </span>
                    <span className="text-sm font-bold text-white truncate">{item.target}</span>
                  </div>
                  <p className="text-xs text-slate-300 truncate">{item.summaryMetric}</p>
                  <p className="text-[11px] font-mono-num text-slate-400">
                    {new Date(item.createdAt).toLocaleString()} ·{' '}
                    {item.latencyMs !== null ? `${item.latencyMs}ms` : 'N/A'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setInspectItem(item)}
                    className="px-3 py-1.5 rounded-lg bg-[#101B3E] hover:bg-sky-500/25 border border-sky-400/30 text-xs font-semibold text-sky-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" /> View
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportDiagnosticPdf({
                        title:
                          item.kind === 'firewall'
                            ? 'Firewall & Connectivity Diagnostic'
                            : item.kind === 'dns'
                            ? 'DNS Resolution Diagnostic'
                            : 'Multi-Resolver DNS Performance Report',
                        kind: item.kind,
                        target: item.target,
                        status: item.overallStatus,
                        timestamp: new Date(item.createdAt).toLocaleString(),
                        studentName,
                        studentEmail,
                        payload: item.payload,
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-xs font-semibold text-emerald-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" /> Export PDF
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === item.id}
                    onClick={() => void handleDelete(item.id)}
                    className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/30 text-rose-300 disabled:opacity-50 cursor-pointer"
                    title="Delete saved test"
                    aria-label="Delete saved test"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Inline Detail Drawer / Modal */}
      {inspectItem && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-2xl bg-[#070C1F] border border-sky-400/40 p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <DiagnosticStatusBadge status={inspectItem.overallStatus} size="sm" />
                  <h3 className="text-lg font-black text-white">{inspectItem.target}</h3>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Saved {new Date(inspectItem.createdAt).toLocaleString()} · {inspectItem.summaryMetric}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectItem(null)}
                className="p-1.5 rounded-lg bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {inspectItem.kind === 'firewall' && (
              <div className="space-y-3 text-xs">
                {(inspectItem.payload as FirewallTestResult).checks.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl bg-[#0B132C] border border-white/10 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-bold text-white">{c.name}</p>
                      <p className="text-slate-300 mt-0.5">{c.detail}</p>
                    </div>
                    <DiagnosticStatusBadge status={c.status} size="xs" />
                  </div>
                ))}
              </div>
            )}

            {inspectItem.kind === 'dns' && (
              <div className="space-y-2 text-xs">
                {(inspectItem.payload as DnsResolutionResult).records.map((r, i) => (
                  <div
                    key={`${r.type}-${i}`}
                    className="p-3 rounded-xl bg-[#0B132C] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="font-mono-num font-bold text-sky-300 mr-2">{r.type}</span>
                      <span className="text-white font-mono-num break-all">{r.value}</span>
                      <p className="text-slate-400 text-[11px] mt-0.5">
                        {r.resolver} · TTL {r.ttl ?? 'N/A'}s · {r.queryTimeMs}ms · {r.responseStatus}
                      </p>
                    </div>
                    <DiagnosticStatusBadge status={r.status} size="xs" />
                  </div>
                ))}
              </div>
            )}

            {inspectItem.kind === 'dns-performance' && (
              <div className="space-y-2 text-xs">
                {(inspectItem.payload as DnsPerformanceResult).resolvers.map((r) => (
                  <div
                    key={r.resolverId}
                    className="p-3 rounded-xl bg-[#0B132C] border border-white/10 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-bold text-white">
                        {r.resolverName} ({r.resolverIp})
                      </p>
                      <p className="text-slate-300 mt-0.5">
                        {r.answers.join(', ') || r.responseStatus} · {r.latencyMs ?? 'N/A'}ms · TTL {r.ttl ?? 'N/A'}s
                      </p>
                    </div>
                    <DiagnosticStatusBadge status={r.status} size="xs" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
