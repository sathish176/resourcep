import React, { useCallback, useEffect, useState } from 'react';
import {
  Crown,
  ShieldCheck,
  Sliders,
  Users,
  Activity,
  AlertTriangle,
  RefreshCw,
  Save,
} from 'lucide-react';
import { useApp, readJsonSafe } from '../../context/AppContext';
import type { NetworkAdminConfig, NetworkAdminOverview } from '../../types/network';
import { AnimatedNumber, DiagnosticStatusBadge } from './StatusBadge';

export function NetworkAdminPanel({ onConfigSaved }: { onConfigSaved?: () => void }) {
  const { apiFetch, isMainCreator, showToast } = useApp();
  const [overview, setOverview] = useState<NetworkAdminOverview | null>(null);
  const [portCatalog, setPortCatalog] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [draftConfig, setDraftConfig] = useState<NetworkAdminConfig | null>(null);

  const loadOverview = useCallback(async () => {
    if (!isMainCreator) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const resp = await apiFetch('/api/network/admin/overview');
      const data = await readJsonSafe<{
        ok?: boolean;
        error?: string;
        overview?: NetworkAdminOverview;
        portCatalog?: Record<number, string>;
      }>(resp);
      if (!resp.ok || !data?.ok || !data.overview) {
        setErrorMsg(data?.error || 'Unable to load Main Creator security telemetry.');
      } else {
        setOverview(data.overview);
        setDraftConfig(data.overview.config);
        setPortCatalog(data.portCatalog || {});
      }
    } catch {
      setErrorMsg('Network error loading admin telemetry.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, isMainCreator]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  if (!isMainCreator) {
    return (
      <div className="rounded-2xl bg-[#070C1F] border border-rose-500/35 p-8 text-center space-y-2">
        <ShieldCheck className="w-8 h-8 text-rose-400 mx-auto" />
        <h3 className="text-lg font-bold text-white">Restricted to Main Creator</h3>
        <p className="text-xs text-slate-400">
          Security event logs, user diagnostics telemetry, and scanner policy controls are restricted to authorized Main Creator administrators.
        </p>
      </div>
    );
  }

  const togglePort = (port: number) => {
    if (!draftConfig) return;
    const exists = draftConfig.allowedPorts.includes(port);
    const nextPorts = exists
      ? draftConfig.allowedPorts.filter((p) => p !== port)
      : [...draftConfig.allowedPorts, port].sort((a, b) => a - b);
    setDraftConfig({ ...draftConfig, allowedPorts: nextPorts });
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftConfig) return;
    setSavingConfig(true);
    try {
      const resp = await apiFetch('/api/network/admin/config', {
        method: 'PATCH',
        body: JSON.stringify(draftConfig),
      });
      const data = await readJsonSafe<{
        ok?: boolean;
        error?: string;
        overview?: NetworkAdminOverview;
        config?: NetworkAdminConfig;
      }>(resp);
      if (!resp.ok || !data?.ok) {
        showToast(data?.error || 'Failed to update security configuration.', 'error');
      } else {
        if (data.overview) setOverview(data.overview);
        if (data.config) setDraftConfig(data.config);
        showToast('Network security configuration saved.');
        onConfigSaved?.();
      }
    } catch {
      showToast('Failed to update configuration.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5" /> Main Creator Security Administration
          </p>
          <h2 className="text-xl font-black text-white mt-0.5">
            Platform Diagnostics Telemetry, Policy &amp; Audit Logs
          </h2>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-[#0C1430] hover:bg-sky-500/20 border border-sky-400/35 text-xs font-semibold text-sky-200 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh Telemetry
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {overview && (
        <>
          {/* Overall Stats Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Tests Run', value: overview.totals.totalTests, accent: 'text-white' },
              { label: 'Firewall Tests', value: overview.totals.firewallTests, accent: 'text-sky-300' },
              { label: 'DNS Lookups', value: overview.totals.dnsTests, accent: 'text-purple-300' },
              { label: 'Speed Benchmarks', value: overview.totals.performanceTests, accent: 'text-teal-300' },
              { label: 'Passed', value: overview.totals.passedTests, accent: 'text-emerald-300' },
              { label: 'Blocked / Failed', value: overview.totals.failedTests, accent: 'text-rose-300' },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl bg-[#070C1F]/90 border border-purple-400/25 p-4"
              >
                <p className="text-[11px] text-slate-400">{card.label}</p>
                <p className={`text-2xl font-black mt-1 ${card.accent}`}>
                  <AnimatedNumber value={card.value} />
                </p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Administrative Configuration */}
            {draftConfig && (
              <form
                onSubmit={handleSaveConfig}
                className="lg:col-span-5 rounded-2xl bg-[#070C1F]/90 border border-amber-400/30 p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-amber-300" />
                    Administrative Probe Configuration
                  </h3>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-2">
                    Allowlisted Non-Invasive Service Ports
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(portCatalog).map(([pStr, label]) => {
                      const port = Number(pStr);
                      const enabled = draftConfig.allowedPorts.includes(port);
                      return (
                        <button
                          key={port}
                          type="button"
                          onClick={() => togglePort(port)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-num border transition cursor-pointer ${
                            enabled
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : 'bg-[#0B132C] border-white/10 text-slate-400'
                          }`}
                        >
                          {port} · {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Timeout (ms)</label>
                    <input
                      type="number"
                      min={1000}
                      max={10000}
                      step={500}
                      value={draftConfig.probeTimeoutMs}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, probeTimeoutMs: Number(e.target.value) || 4000 })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0A1128] border border-white/15 text-white font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Max Ports / Run</label>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={draftConfig.maxPortsPerTest}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, maxPortsPerTest: Number(e.target.value) || 5 })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0A1128] border border-white/15 text-white font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Rate Limit / Min</label>
                    <input
                      type="number"
                      min={5}
                      max={120}
                      value={draftConfig.rateLimitPerMinute}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, rateLimitPerMinute: Number(e.target.value) || 24 })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0A1128] border border-white/15 text-white font-mono-num"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingConfig}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-purple-600 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingConfig ? 'Saving Policy...' : 'Save Security Policy'}
                </button>
              </form>
            )}

            {/* User Testing Activity */}
            <div className="lg:col-span-7 rounded-2xl bg-[#070C1F]/90 border border-sky-400/25 p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-400" />
                User Testing Activity ({overview.userActivity.length} operators)
              </h3>
              {overview.userActivity.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">No student diagnostic runs recorded yet.</p>
              ) : (
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-400 border-b border-white/10">
                      <tr>
                        <th className="py-2 pr-3">Operator</th>
                        <th className="py-2 pr-3">Total</th>
                        <th className="py-2 pr-3">FW / DNS / Perf</th>
                        <th className="py-2">Last Target</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {overview.userActivity.map((u) => (
                        <tr key={u.email}>
                          <td className="py-2.5 pr-3">
                            <p className="font-semibold text-white">{u.name}</p>
                            <p className="text-[11px] font-mono-num text-slate-400">{u.email}</p>
                          </td>
                          <td className="py-2.5 pr-3 font-mono-num font-bold text-sky-300">{u.totalTests}</td>
                          <td className="py-2.5 pr-3 font-mono-num text-slate-300">
                            {u.firewallTests} / {u.dnsTests} / {u.performanceTests}
                          </td>
                          <td className="py-2.5">
                            <p className="font-mono-num text-emerald-300">{u.lastTestedTarget}</p>
                            <p className="text-[10px] text-slate-400">
                              {new Date(u.lastTestedAt).toLocaleString()}
                            </p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Security Event Logs + Recent Global Runs */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl bg-[#070C1F]/90 border border-rose-400/25 p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-300" />
                Security Event Logs ({overview.securityEvents.length})
              </h3>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {overview.securityEvents.length === 0 ? (
                  <p className="text-xs text-slate-400">No security events logged yet.</p>
                ) : (
                  overview.securityEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3 rounded-xl bg-[#0A1128] border border-white/10 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-mono-num font-bold text-[10px] px-1.5 py-0.5 rounded ${
                              ev.severity === 'HIGH'
                                ? 'bg-rose-500/20 text-rose-300'
                                : ev.severity === 'MEDIUM'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-sky-500/20 text-sky-300'
                            }`}
                          >
                            {ev.eventType}
                          </span>
                          <span className="font-semibold text-white">{ev.target || '—'}</span>
                        </div>
                        <p className="text-slate-300 mt-1">{ev.detail}</p>
                        <p className="text-[10px] font-mono-num text-slate-400 mt-1">
                          {ev.userEmail} · {new Date(ev.timestamp).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-[#070C1F]/90 border border-purple-400/25 p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-purple-300" />
                Recent Diagnostic Executions
              </h3>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {overview.recentTests.length === 0 ? (
                  <p className="text-xs text-slate-400">No executions logged yet.</p>
                ) : (
                  overview.recentTests.map((t) => (
                    <div
                      key={t.id}
                      className="p-2.5 rounded-xl bg-[#0A1128] border border-white/10 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">
                          {t.target}{' '}
                          <span className="text-[10px] font-normal text-slate-400">({t.kind})</span>
                        </p>
                        <p className="text-[11px] font-mono-num text-slate-400 truncate">
                          {t.ownerEmail} · {t.latencyMs !== null ? `${t.latencyMs}ms` : 'N/A'}
                        </p>
                      </div>
                      <DiagnosticStatusBadge status={t.overallStatus} size="xs" />
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
