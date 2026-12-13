import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Shield,
  Globe,
  Activity,
  History,
  Crown,
  Play,
  Loader2,
  BookmarkPlus,
  FileDown,
  Lock,
  Gauge,
  Server,
  Radio,
  ArrowUpRight,
  ArrowDownLeft,
  Check,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import { useApp, readJsonSafe } from '../context/AppContext';
import {
  ALL_DNS_RECORD_TYPES,
  type DiagnosticStatus,
  type DnsPerformanceResult,
  type DnsRecordType,
  type DnsResolutionResult,
  type FirewallTestResult,
  type NetworkDashboardSummary,
  type SavedNetworkTestKind,
} from '../types/network';
import { AnimatedNumber, DiagnosticStatusBadge } from '../components/network/StatusBadge';
import {
  AnimatedNetworkTopology,
  DnsResolutionFlowDiagram,
} from '../components/network/DnsFlowTopology';
import { HistoryAndComparePanel } from '../components/network/HistoryAndComparePanel';
import { NetworkAdminPanel } from '../components/network/NetworkAdminPanel';
import { exportDiagnosticPdf } from '../utils/pdfReport';

type DiagnosticsTab = 'dashboard' | 'firewall' | 'dns' | 'history' | 'admin';

const TARGET_PRESETS = ['psgitech.ac.in', 'cloudflare.com', 'github.com', 'example.com'];

export default function NetworkSecurityPage({ initialTab }: { initialTab?: DiagnosticsTab }) {
  const { user, apiFetch, isMainCreator, showToast } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  const resolvedTab: DiagnosticsTab = useMemo(() => {
    if (initialTab) return initialTab;
    const p = location.pathname;
    if (p.endsWith('/firewall')) return 'firewall';
    if (p.endsWith('/dns')) return 'dns';
    if (p.endsWith('/history')) return 'history';
    if (p.endsWith('/admin') && isMainCreator) return 'admin';
    const qTab = new URLSearchParams(location.search).get('tab');
    if (qTab === 'firewall' || qTab === 'dns' || qTab === 'history') return qTab;
    if (qTab === 'admin' && isMainCreator) return 'admin';
    return 'dashboard';
  }, [initialTab, location.pathname, location.search, isMainCreator]);

  const [activeTab, setActiveTab] = useState<DiagnosticsTab>(resolvedTab);
  useEffect(() => {
    setActiveTab(resolvedTab);
  }, [resolvedTab]);

  const switchTab = (tab: DiagnosticsTab) => {
    setActiveTab(tab);
    const route =
      tab === 'dashboard' ? '/network-security' : `/network-security/${tab}`;
    navigate(route, { replace: false });
  };

  // Summary + Config
  const [summary, setSummary] = useState<NetworkDashboardSummary | null>(null);
  const [portCatalog, setPortCatalog] = useState<Record<number, string>>({});
  const [loadingSummary, setLoadingSummary] = useState(false);

  // Firewall Testing State
  const [fwTarget, setFwTarget] = useState('psgitech.ac.in');
  const [selectedPorts, setSelectedPorts] = useState<number[]>([443, 80, 53]);
  const [fwRunning, setFwRunning] = useState(false);
  const [fwError, setFwError] = useState('');
  const [fwResult, setFwResult] = useState<FirewallTestResult | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  // DNS Resolution + Performance State
  const [dnsDomain, setDnsDomain] = useState('psgitech.ac.in');
  const [selectedRecordTypes, setSelectedRecordTypes] = useState<DnsRecordType[]>([
    'A',
    'AAAA',
    'CNAME',
    'MX',
    'NS',
    'TXT',
    'SOA',
    'PTR',
  ]);
  const [primaryResolver, setPrimaryResolver] = useState<'cloudflare' | 'google' | 'quad9'>('cloudflare');
  const [perfRecordType, setPerfRecordType] = useState<DnsRecordType>('A');
  const [dnsRunning, setDnsRunning] = useState(false);
  const [perfRunning, setPerfRunning] = useState(false);
  const [dnsError, setDnsError] = useState('');
  const [dnsResult, setDnsResult] = useState<DnsResolutionResult | null>(null);
  const [perfResult, setPerfResult] = useState<DnsPerformanceResult | null>(null);

  const loadSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const resp = await apiFetch('/api/network/summary');
      const data = await readJsonSafe<{
        ok?: boolean;
        summary?: NetworkDashboardSummary;
        portCatalog?: Record<number, string>;
      }>(resp);
      if (resp.ok && data?.ok && data.summary) {
        setSummary(data.summary);
        if (data.portCatalog) setPortCatalog(data.portCatalog);
        setSavedIds(new Set(data.summary.history.map((h) => h.id)));
      }
    } catch {
      // Keep non-fatal fallback
    } finally {
      setLoadingSummary(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const maxPortsAllowed = summary?.config.maxPortsPerTest ?? 5;
  const allowedPortsList = summary?.config.allowedPorts ?? [80, 443, 53, 22, 25, 587, 993, 8080, 8443];

  const togglePortSelection = (port: number) => {
    if (selectedPorts.includes(port)) {
      if (selectedPorts.length === 1) return;
      setSelectedPorts(selectedPorts.filter((p) => p !== port));
    } else {
      if (selectedPorts.length >= maxPortsAllowed) {
        showToast(`Maximum ${maxPortsAllowed} service ports allowed per test.`, 'error');
        return;
      }
      setSelectedPorts([...selectedPorts, port].sort((a, b) => a - b));
    }
  };

  const toggleDnsRecordType = (rtype: DnsRecordType) => {
    if (selectedRecordTypes.includes(rtype)) {
      if (selectedRecordTypes.length === 1) return;
      setSelectedRecordTypes(selectedRecordTypes.filter((t) => t !== rtype));
    } else {
      setSelectedRecordTypes([...selectedRecordTypes, rtype]);
    }
  };

  const handleRunFirewallTest = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (fwRunning) return;
    setFwError('');
    setFwRunning(true);
    try {
      const resp = await apiFetch('/api/network/firewall-test', {
        method: 'POST',
        body: JSON.stringify({ target: fwTarget, ports: selectedPorts }),
      });
      const data = await readJsonSafe<{
        ok?: boolean;
        error?: string;
        result?: FirewallTestResult;
        summary?: NetworkDashboardSummary;
      }>(resp);
      if (!resp.ok || !data?.ok || !data.result) {
        const errText = data?.error || 'Firewall connectivity test failed.';
        setFwError(errText);
        showToast(errText, 'error');
      } else {
        setFwResult(data.result);
        if (data.summary) setSummary(data.summary);
        showToast(`Firewall test finished (${data.result.status})`);
      }
    } catch {
      setFwError('Unable to reach diagnostics server.');
    } finally {
      setFwRunning(false);
    }
  };

  const handleRunDnsLookup = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (dnsRunning) return;
    setDnsError('');
    setDnsRunning(true);
    try {
      const resp = await apiFetch('/api/network/dns-lookup', {
        method: 'POST',
        body: JSON.stringify({
          domain: dnsDomain,
          recordTypes: selectedRecordTypes,
          resolver: primaryResolver,
        }),
      });
      const data = await readJsonSafe<{
        ok?: boolean;
        error?: string;
        result?: DnsResolutionResult;
        summary?: NetworkDashboardSummary;
      }>(resp);
      if (!resp.ok || !data?.ok || !data.result) {
        const errText = data?.error || 'DNS resolution failed.';
        setDnsError(errText);
        showToast(errText, 'error');
      } else {
        setDnsResult(data.result);
        if (data.summary) setSummary(data.summary);
        showToast(`DNS lookup completed (${data.result.status})`);
      }
    } catch {
      setDnsError('Unable to execute DNS lookup.');
    } finally {
      setDnsRunning(false);
    }
  };

  const handleRunDnsPerformance = async () => {
    if (perfRunning) return;
    setDnsError('');
    setPerfRunning(true);
    try {
      const resp = await apiFetch('/api/network/dns-performance', {
        method: 'POST',
        body: JSON.stringify({
          domain: dnsDomain,
          recordType: perfRecordType,
        }),
      });
      const data = await readJsonSafe<{
        ok?: boolean;
        error?: string;
        result?: DnsPerformanceResult;
        summary?: NetworkDashboardSummary;
      }>(resp);
      if (!resp.ok || !data?.ok || !data.result) {
        const errText = data?.error || 'DNS performance test failed.';
        setDnsError(errText);
        showToast(errText, 'error');
      } else {
        setPerfResult(data.result);
        if (data.summary) setSummary(data.summary);
        showToast(`Multi-resolver benchmark finished (${data.result.status})`);
      }
    } catch {
      setDnsError('Unable to execute DNS speed benchmark.');
    } finally {
      setPerfRunning(false);
    }
  };

  const handleSaveToHistory = async (params: {
    id: string;
    kind: SavedNetworkTestKind;
    target: string;
    overallStatus: DiagnosticStatus;
    summaryMetric: string;
    latencyMs: number | null;
    payload: FirewallTestResult | DnsResolutionResult | DnsPerformanceResult;
  }) => {
    try {
      const resp = await apiFetch('/api/network/history', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      const data = await readJsonSafe<{
        ok?: boolean;
        error?: string;
        summary?: NetworkDashboardSummary;
      }>(resp);
      if (!resp.ok || !data?.ok) {
        showToast(data?.error || 'Failed to save test to history.', 'error');
        return;
      }
      if (data.summary) {
        setSummary(data.summary);
        setSavedIds(new Set(data.summary.history.map((h) => h.id)));
      } else {
        setSavedIds((prev) => new Set([...prev, params.id]));
      }
      showToast('Test result saved to history.');
    } catch {
      showToast('Network error saving test history.', 'error');
    }
  };

  const handleDeleteHistory = async (id: string) => {
    try {
      const resp = await apiFetch(`/api/network/history/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await readJsonSafe<{
        ok?: boolean;
        error?: string;
        summary?: NetworkDashboardSummary;
      }>(resp);
      if (!resp.ok || !data?.ok) {
        showToast(data?.error || 'Could not delete history entry.', 'error');
        return;
      }
      if (data.summary) {
        setSummary(data.summary);
        setSavedIds(new Set(data.summary.history.map((h) => h.id)));
      }
      showToast('Deleted test record from history.');
    } catch {
      showToast('Network error deleting history item.', 'error');
    }
  };

  const isAnyRunning = fwRunning || dnsRunning || perfRunning;

  // Derived KPI metrics from live results or persisted user summary
  const kpiFirewallStatus: DiagnosticStatus =
    fwResult?.status || summary?.stats.lastFirewallStatus || 'NOT TESTED';
  const kpiDnsStatus: DiagnosticStatus =
    dnsResult?.status || perfResult?.status || summary?.stats.lastDnsStatus || 'NOT TESTED';
  const kpiDnsMs =
    dnsResult?.totalTimeMs ?? perfResult?.avgLatencyMs ?? summary?.stats.lastDnsResponseMs ?? null;
  const kpiConnectivity: DiagnosticStatus =
    fwResult
      ? fwResult.status === 'BLOCKED'
        ? 'BLOCKED'
        : 'PASS'
      : summary?.stats.lastConnectivityStatus || 'NOT TESTED';
  const kpiLastTime =
    fwResult?.timestamp ||
    dnsResult?.timestamp ||
    perfResult?.timestamp ||
    summary?.stats.lastTestTime ||
    null;
  const kpiSuccess = summary?.stats.successfulTests ?? 0;
  const kpiFailed = summary?.stats.failedTests ?? 0;

  // Chart datasets
  const historyTimelineData = useMemo(() => {
    const list = (summary?.history || []).slice(0, 10).reverse();
    return list.map((h, i) => ({
      name: `${h.target.slice(0, 12)} #${i + 1}`,
      latency: h.latencyMs ?? 0,
      kind: h.kind,
    }));
  }, [summary?.history]);

  const statusBreakdownData = useMemo(() => {
    const passCount = summary?.stats.successfulTests ?? 0;
    const failCount = summary?.stats.failedTests ?? 0;
    const totalCount = summary?.stats.totalTests ?? 0;
    const warnCount = Math.max(0, totalCount - passCount - failCount);
    return [
      { name: 'PASS', value: passCount, color: '#10B981' },
      { name: 'WARNING', value: warnCount, color: '#F59E0B' },
      { name: 'BLOCKED', value: failCount, color: '#F43F5E' },
    ];
  }, [summary?.stats]);

  const resolverChartData = useMemo(() => {
    if (!perfResult) return [];
    return perfResult.resolvers.map((r) => ({
      name: r.resolverName.replace(' Public DNS', '').replace(' DNS', ''),
      latency: r.latencyMs ?? 0,
      status: r.status,
      color:
        r.resolverId === 'cloudflare'
          ? '#38BDF8'
          : r.resolverId === 'google'
          ? '#10B981'
          : '#A855F7',
    }));
  }, [perfResult]);

  return (
    <div className="min-h-screen pt-28 pb-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-6">
      {/* Cyber Ops Section Header */}
      <div className="rounded-3xl bg-gradient-to-br from-[#070E27] via-[#0B112D] to-[#120D2D] border border-sky-400/30 p-6 sm:p-7 relative overflow-hidden shadow-[0_24px_60px_rgba(3,7,24,0.75)]">
        <div className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-sky-500/15 blur-3xl pointer-events-none" />
        <div className="absolute -left-20 -bottom-24 w-72 h-72 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-mono-num font-bold uppercase tracking-[0.2em] text-emerald-300 flex items-center gap-2">
              <Shield className="w-4 h-4 text-sky-400" />
              NETWORK SECURITY &amp; DIAGNOSTICS
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              RE:SOURCE Cyber &amp; DNS Diagnostics Lab
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Non-invasive authorized firewall perimeter checks, multi-record DNS resolution tracing, and live resolver performance benchmarking for PSG iTech students.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-mono-num border ${
                isAnyRunning
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-[#09122B] border-sky-400/30 text-sky-200'
              }`}
            >
              <Radio className={`w-3.5 h-3.5 ${isAnyRunning ? 'text-emerald-400 animate-ping' : 'text-sky-400'}`} />
              {isAnyRunning ? 'ACTIVE DIAGNOSTIC PROBE' : 'DIAGNOSTICS READY'}
            </span>
            <button
              type="button"
              onClick={() => switchTab('firewall')}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 text-xs font-bold text-slate-950 hover:opacity-95 transition whitespace-nowrap cursor-pointer"
            >
              Run Firewall Test
            </button>
            <button
              type="button"
              onClick={() => switchTab('dns')}
              className="px-4 py-2 rounded-xl bg-purple-600/30 hover:bg-purple-600/45 border border-purple-400/45 text-xs font-bold text-purple-100 transition whitespace-nowrap cursor-pointer"
            >
              Inspect DNS Flow
            </button>
          </div>
        </div>

        {/* Module Sub-Navigation */}
        <div className="relative z-10 mt-6 pt-4 border-t border-white/10 flex flex-wrap gap-2">
          {(
            [
              { id: 'dashboard', label: 'Network Dashboard', icon: Activity },
              { id: 'firewall', label: 'Firewall Testing', icon: Shield },
              { id: 'dns', label: 'DNS & Performance', icon: Globe },
              { id: 'history', label: `Test History (${summary?.history.length ?? 0})`, icon: History },
              ...(isMainCreator ? [{ id: 'admin' as const, label: 'Admin Security', icon: Crown }] : []),
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-sky-500/25 border border-sky-400/60 text-white shadow-[0_0_18px_rgba(56,189,248,0.22)]'
                    : 'bg-[#080F26]/80 border border-white/10 text-slate-300 hover:text-white hover:border-purple-400/40'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-sky-300" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: ADVANCED NETWORK DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* 7 Required Live KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl bg-[#070D24]/90 border border-emerald-400/25 p-4 space-y-1.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Firewall Status</p>
              <div className="pt-1">
                <DiagnosticStatusBadge status={kpiFirewallStatus} size="md" />
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {fwResult ? fwResult.normalizedHost : 'Run Firewall Test for live status'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#070D24]/90 border border-sky-400/25 p-4 space-y-1.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">DNS Status</p>
              <div className="pt-1">
                <DiagnosticStatusBadge status={kpiDnsStatus} size="md" />
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {dnsResult ? `${dnsResult.domain} (${dnsResult.records.length} types)` : 'DoH Resolvers Ready'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#070D24]/90 border border-purple-400/25 p-4 space-y-1">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">DNS Response Time</p>
              <p className="text-2xl font-black text-sky-300">
                {kpiDnsMs !== null ? <AnimatedNumber value={kpiDnsMs} suffix=" ms" /> : <span className="font-mono-num text-slate-500">—</span>}
              </p>
              <p className="text-[11px] text-slate-400">Measured DoH query duration</p>
            </div>

            <div className="rounded-2xl bg-[#070D24]/90 border border-teal-400/25 p-4 space-y-1.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Network Connectivity</p>
              <div className="pt-1">
                <DiagnosticStatusBadge status={kpiConnectivity} size="md" />
              </div>
              <p className="text-[11px] text-slate-400">Server-to-target reachability</p>
            </div>

            <div className="rounded-2xl bg-[#070D24]/90 border border-white/10 p-4 space-y-1 sm:col-span-2 lg:col-span-2">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Last Test Time</p>
              <p className="text-base sm:text-lg font-bold font-mono-num text-white">
                {kpiLastTime ? new Date(kpiLastTime).toLocaleString() : 'No tests run yet in this account'}
              </p>
              <p className="text-[11px] text-slate-400">
                {loadingSummary ? 'Syncing telemetry...' : 'Synced to authenticated PSG iTech diagnostics store'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#070D24]/90 border border-emerald-400/25 p-4 space-y-1">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Successful Tests</p>
              <p className="text-2xl font-black text-emerald-300">
                <AnimatedNumber value={kpiSuccess} />
              </p>
              <p className="text-[11px] text-slate-400">PASS checks recorded</p>
            </div>

            <div className="rounded-2xl bg-[#070D24]/90 border border-rose-400/25 p-4 space-y-1">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Failed Tests</p>
              <p className="text-2xl font-black text-rose-300">
                <AnimatedNumber value={kpiFailed} />
              </p>
              <p className="text-[11px] text-slate-400">BLOCKED or unreachable targets</p>
            </div>
          </div>

          {/* Animated Network Topology */}
          <AnimatedNetworkTopology
            firewallStatus={kpiFirewallStatus}
            dnsStatus={kpiDnsStatus}
            connectivityStatus={kpiConnectivity}
            isTesting={isAnyRunning}
            lastTarget={fwResult?.normalizedHost || dnsResult?.domain || perfResult?.domain}
          />

          {/* Interactive Result Charts */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl bg-[#070C1F]/90 border border-sky-400/25 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Saved Diagnostic Latency Timeline (ms)</h3>
                <span className="text-[11px] font-mono-num text-sky-300">Real Measured RTT</span>
              </div>
              {historyTimelineData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-slate-400 border border-dashed border-white/10 rounded-xl">
                  Save diagnostic tests to visualize historical latency trends.
                </div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={historyTimelineData}>
                      <defs>
                        <linearGradient id="cyberLatencyGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.55} />
                          <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} />
                      <YAxis stroke="#94a3b8" fontSize={10} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0A1026',
                          border: '1px solid #38BDF8',
                          borderRadius: 10,
                          fontSize: 12,
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="latency"
                        stroke="#38BDF8"
                        strokeWidth={2}
                        fill="url(#cyberLatencyGrad)"
                        name="Latency (ms)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-[#070C1F]/90 border border-purple-400/25 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Diagnostic Outcome Distribution</h3>
                <span className="text-[11px] font-mono-num text-purple-300">
                  {summary?.stats.totalTests ?? 0} total runs
                </span>
              </div>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusBreakdownData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0A1026',
                        border: '1px solid #A855F7',
                        borderRadius: 10,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="value" radius={[8, 8, 0, 0]} name="Tests">
                      {statusBreakdownData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FIREWALL TESTING MODULE */}
      {activeTab === 'firewall' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleRunFirewallTest(e)}
            className="rounded-2xl bg-[#070C1F]/90 border border-emerald-400/30 p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-white flex items-center gap-2">
                  <Shield className="w-5 h-5 text-emerald-400" />
                  Authorized Firewall &amp; Connectivity Checker
                </h2>
                <p className="text-xs text-slate-300 mt-1">
                  Enter an authorized public hostname or domain. Only safe, non-invasive connectivity checks are executed; private/local IP ranges and port scanning are strictly blocked.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TARGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFwTarget(preset)}
                    className="px-2.5 py-1 rounded-lg bg-[#0C1430] hover:bg-sky-500/20 border border-sky-400/30 text-[11px] font-mono-num text-sky-200 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-6">
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Authorized Hostname or Domain
                </label>
                <input
                  required
                  value={fwTarget}
                  onChange={(e) => setFwTarget(e.target.value)}
                  placeholder="e.g. psgitech.ac.in or cloudflare.com"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#050919] border border-sky-400/35 text-sm font-mono-num text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div className="lg:col-span-4">
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Allowed Service Ports (max {maxPortsAllowed})
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {allowedPortsList.map((port) => {
                    const active = selectedPorts.includes(port);
                    return (
                      <button
                        key={port}
                        type="button"
                        onClick={() => togglePortSelection(port)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono-num border transition cursor-pointer ${
                          active
                            ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 font-bold'
                            : 'bg-[#091028] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {port}
                        {portCatalog[port] ? ` (${portCatalog[port]})` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-2">
                <button
                  type="submit"
                  disabled={fwRunning}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 text-xs font-black text-slate-950 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {fwRunning ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Probing...
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" /> Run Check
                    </>
                  )}
                </button>
              </div>
            </div>

            {fwError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{fwError}</span>
              </div>
            )}
          </form>

          {fwResult && (
            <div className="space-y-6">
              {/* Result Summary Header */}
              <div className="rounded-2xl bg-[#070C1F]/90 border border-sky-400/30 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <DiagnosticStatusBadge status={fwResult.status} size="md" />
                    <h3 className="text-lg font-black text-white font-mono-num">{fwResult.normalizedHost}</h3>
                    <span className="text-xs font-mono-num text-sky-300">
                      IPs: {fwResult.resolvedIps.join(', ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{fwResult.summary}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void handleSaveToHistory({
                        id: fwResult.id,
                        kind: 'firewall',
                        target: fwResult.normalizedHost,
                        overallStatus: fwResult.status,
                        summaryMetric: fwResult.summary,
                        latencyMs: fwResult.latencyMs,
                        payload: fwResult,
                      })
                    }
                    disabled={savedIds.has(fwResult.id)}
                    className="px-3.5 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/40 text-xs font-bold text-purple-100 flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    {savedIds.has(fwResult.id) ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" /> Saved
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-3.5 h-3.5" /> Save to History
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportDiagnosticPdf({
                        title: 'Firewall & Connectivity Diagnostic',
                        kind: 'firewall',
                        target: fwResult.normalizedHost,
                        status: fwResult.status,
                        timestamp: new Date(fwResult.timestamp).toLocaleString(),
                        studentName: user?.name,
                        studentEmail: user?.email,
                        payload: fwResult,
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-bold text-emerald-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" /> Export PDF
                  </button>
                </div>
              </div>

              {/* 7 Core Firewall & Connectivity Checks */}
              <div className="grid md:grid-cols-2 gap-3.5">
                {fwResult.checks.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl bg-[#070C1F]/90 border border-white/10 p-4 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono-num uppercase text-sky-300">{c.category}</span>
                        {c.latencyMs !== null && (
                          <span className="text-[10px] font-mono-num text-slate-400">· {c.latencyMs}ms</span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-white">{c.name}</p>
                      <p className="text-xs text-slate-300 leading-relaxed">{c.detail}</p>
                    </div>
                    <DiagnosticStatusBadge status={c.status} size="xs" />
                  </div>
                ))}
              </div>

              {/* Port Availability Checker + Inbound/Outbound Connectivity */}
              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 rounded-2xl bg-[#070C1F]/90 border border-sky-400/25 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Server className="w-4 h-4 text-sky-400" />
                    Port Availability Checker
                  </h3>
                  <div className="space-y-2">
                    {fwResult.portResults.map((p) => (
                      <div
                        key={p.port}
                        className="p-3 rounded-xl bg-[#0A1128] border border-white/10 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-mono-num font-bold text-white">
                            Port {p.port} · <span className="text-sky-300">{p.service}</span>
                          </p>
                          <p className="text-slate-400 mt-0.5">{p.detail}</p>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <DiagnosticStatusBadge status={p.status} size="xs" />
                          {p.latencyMs !== null && (
                            <p className="text-[10px] font-mono-num text-slate-400">{p.latencyMs}ms</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-6 rounded-2xl bg-[#070C1F]/90 border border-purple-400/25 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ArrowUpRight className="w-4 h-4 text-emerald-400" />
                    Inbound &amp; Outbound Connectivity Checks
                  </h3>
                  <div className="space-y-2">
                    {fwResult.inboundOutbound.map((io, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-[#0A1128] border border-white/10 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <p className="font-bold text-white flex items-center gap-1.5">
                            {io.direction === 'Outbound' ? (
                              <ArrowUpRight className="w-3.5 h-3.5 text-sky-400" />
                            ) : (
                              <ArrowDownLeft className="w-3.5 h-3.5 text-purple-300" />
                            )}
                            {io.direction}: {io.scope}
                          </p>
                          <p className="text-slate-300">{io.detail}</p>
                        </div>
                        <DiagnosticStatusBadge status={io.status} size="xs" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Security Configuration Overview */}
              <div className="rounded-2xl bg-[#070C1F]/90 border border-emerald-400/25 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Lock className="w-4 h-4 text-emerald-400" />
                    Security Configuration Overview (TLS &amp; HTTP Security Headers)
                  </h3>
                  <span className="text-xs font-mono-num text-slate-300">
                    TLS: {fwResult.securityOverview.tlsProtocol || 'Unavailable'} · CN:{' '}
                    {fwResult.securityOverview.certSubject || 'N/A'}
                  </span>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {fwResult.securityOverview.headers.map((h) => (
                    <div
                      key={h.name}
                      className="p-3 rounded-xl bg-[#0A1128] border border-white/10 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white truncate">{h.name}</span>
                        <DiagnosticStatusBadge status={h.status} size="xs" />
                      </div>
                      <p className="font-mono-num text-[11px] text-slate-400 break-all">{h.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DNS RESOLUTION & PERFORMANCE TESTING */}
      {activeTab === 'dns' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleRunDnsLookup(e)}
            className="rounded-2xl bg-[#070C1F]/90 border border-sky-400/30 p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-white flex items-center gap-2">
                  <Globe className="w-5 h-5 text-sky-400" />
                  Advanced DNS Resolution &amp; Performance Testing
                </h2>
                <p className="text-xs text-slate-300 mt-1">
                  Inspect A, AAAA, CNAME, MX, NS, TXT, SOA, and PTR records, visualize recursive resolution, and benchmark Google, Cloudflare, and Quad9 resolvers.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TARGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDnsDomain(preset)}
                    className="px-2.5 py-1 rounded-lg bg-[#0C1430] hover:bg-sky-500/20 border border-sky-400/30 text-[11px] font-mono-num text-sky-200 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-3.5 items-end">
              <div className="lg:col-span-5">
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Domain Name (or Public IP for PTR)
                </label>
                <input
                  required
                  value={dnsDomain}
                  onChange={(e) => setDnsDomain(e.target.value)}
                  placeholder="e.g. psgitech.ac.in or 8.8.8.8"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#050919] border border-sky-400/35 text-sm font-mono-num text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div className="lg:col-span-3">
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Primary DoH Resolver
                </label>
                <select
                  value={primaryResolver}
                  onChange={(e) =>
                    setPrimaryResolver(e.target.value as 'cloudflare' | 'google' | 'quad9')
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050919] border border-purple-400/35 text-xs text-white"
                >
                  <option value="cloudflare">Cloudflare DNS (1.1.1.1)</option>
                  <option value="google">Google Public DNS (8.8.8.8)</option>
                  <option value="quad9">Quad9 DNS (9.9.9.9)</option>
                </select>
              </div>

              <div className="lg:col-span-4 flex flex-wrap sm:flex-nowrap gap-2">
                <button
                  type="submit"
                  disabled={dnsRunning}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-purple-500 text-xs font-black text-white flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {dnsRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                  {dnsRunning ? 'Resolving...' : 'Resolve DNS'}
                </button>
                <button
                  type="button"
                  disabled={perfRunning}
                  onClick={() => void handleRunDnsPerformance()}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-xs font-bold text-emerald-200 flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {perfRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gauge className="w-4 h-4" />}
                  {perfRunning ? 'Benchmarking...' : 'Speed Compare'}
                </button>
              </div>
            </div>

            {/* 8 Record Type Toggles + Benchmark Record Selector */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400 mr-1">DNS Records:</span>
                {ALL_DNS_RECORD_TYPES.map((rtype) => {
                  const active = selectedRecordTypes.includes(rtype);
                  return (
                    <button
                      key={rtype}
                      type="button"
                      onClick={() => toggleDnsRecordType(rtype)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-num font-bold border transition cursor-pointer ${
                        active
                          ? 'bg-sky-500/25 border-sky-400/60 text-sky-200'
                          : 'bg-[#091028] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {rtype}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setSelectedRecordTypes([...ALL_DNS_RECORD_TYPES])}
                  className="px-2 py-1 text-[11px] text-purple-300 hover:underline cursor-pointer"
                >
                  Select All
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400 text-[11px]">Speed Benchmark Type:</span>
                <select
                  value={perfRecordType}
                  onChange={(e) => setPerfRecordType(e.target.value as DnsRecordType)}
                  className="px-2.5 py-1 rounded-lg bg-[#050919] border border-emerald-400/35 text-xs font-mono-num text-emerald-200"
                >
                  {ALL_DNS_RECORD_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {dnsError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{dnsError}</span>
              </div>
            )}
          </form>

          {/* Interactive DNS Resolution Flow Visualization */}
          <DnsResolutionFlowDiagram stages={dnsResult?.flowStages} isRunning={dnsRunning} />

          {/* DNS Record Resolution Table */}
          {dnsResult && (
            <div className="rounded-2xl bg-[#070C1F]/90 border border-sky-400/30 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <DiagnosticStatusBadge status={dnsResult.status} size="sm" />
                    <h3 className="text-base font-black text-white font-mono-num">{dnsResult.domain}</h3>
                    <span className="text-xs font-mono-num text-emerald-300">{dnsResult.totalTimeMs}ms total</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Resolver: {dnsResult.primaryResolver} · Authoritative NS:{' '}
                    {dnsResult.authoritativeServers.slice(0, 2).join(', ') || 'See NS record'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void handleSaveToHistory({
                        id: dnsResult.id,
                        kind: 'dns',
                        target: dnsResult.domain,
                        overallStatus: dnsResult.status,
                        summaryMetric: `${dnsResult.records.filter((r) => r.status === 'PASS').length}/${dnsResult.records.length} DNS records resolved via ${dnsResult.primaryResolver}`,
                        latencyMs: dnsResult.totalTimeMs,
                        payload: dnsResult,
                      })
                    }
                    disabled={savedIds.has(dnsResult.id)}
                    className="px-3.5 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/40 text-xs font-bold text-purple-100 flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    {savedIds.has(dnsResult.id) ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" /> Saved
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-3.5 h-3.5" /> Save DNS Result
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportDiagnosticPdf({
                        title: 'DNS Resolution Diagnostic',
                        kind: 'dns',
                        target: dnsResult.domain,
                        status: dnsResult.status,
                        timestamp: new Date(dnsResult.timestamp).toLocaleString(),
                        studentName: user?.name,
                        studentEmail: user?.email,
                        payload: dnsResult,
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-bold text-emerald-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" /> Export PDF
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0C1430] text-slate-300">
                    <tr>
                      <th className="py-2.5 px-3">Domain Name</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Resolved IP / Value</th>
                      <th className="py-2.5 px-3">DNS Resolver</th>
                      <th className="py-2.5 px-3">Query Time</th>
                      <th className="py-2.5 px-3">Response Status</th>
                      <th className="py-2.5 px-3">TTL</th>
                      <th className="py-2.5 px-3">Status &amp; Errors</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 bg-[#060B1D]">
                    {dnsResult.records.map((rec, idx) => (
                      <tr key={`${rec.type}-${idx}`} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-3 font-mono-num text-slate-200">{rec.domain}</td>
                        <td className="py-2.5 px-3 font-mono-num font-bold text-sky-300">{rec.type}</td>
                        <td className="py-2.5 px-3 font-mono-num text-white max-w-xs break-all">
                          {rec.value}
                        </td>
                        <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">{rec.resolver}</td>
                        <td className="py-2.5 px-3 font-mono-num text-emerald-300 whitespace-nowrap">
                          {rec.queryTimeMs}ms
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-slate-300 whitespace-nowrap">
                          {rec.responseStatus}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-purple-200 whitespace-nowrap">
                          {rec.ttl !== null ? `${rec.ttl}s` : '—'}
                        </td>
                        <td className="py-2.5 px-3 space-y-1">
                          <DiagnosticStatusBadge status={rec.status} size="xs" />
                          {rec.errorDetails && (
                            <p className="text-[10px] text-rose-300 max-w-[200px]">{rec.errorDetails}</p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* DNS Performance & Multi-Resolver Comparison */}
          {perfResult && (
            <div className="rounded-2xl bg-[#070C1F]/90 border border-purple-400/30 p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <DiagnosticStatusBadge status={perfResult.status} size="sm" />
                    <h3 className="text-base font-black text-white">
                      Multiple Resolver Comparison — {perfResult.domain} ({perfResult.recordType})
                    </h3>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    Propagation: <strong className="text-emerald-300">{perfResult.propagationStatus}</strong> ·{' '}
                    {perfResult.propagationSummary}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void handleSaveToHistory({
                        id: perfResult.id,
                        kind: 'dns-performance',
                        target: perfResult.domain,
                        overallStatus: perfResult.status,
                        summaryMetric: `Avg ${perfResult.avgLatencyMs ?? 'N/A'}ms · ${perfResult.availabilityPercent}% availability · ${perfResult.propagationStatus}`,
                        latencyMs: perfResult.avgLatencyMs,
                        payload: perfResult,
                      })
                    }
                    disabled={savedIds.has(perfResult.id)}
                    className="px-3.5 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/40 text-xs font-bold text-purple-100 flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    {savedIds.has(perfResult.id) ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" /> Saved
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-3.5 h-3.5" /> Save Benchmark
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportDiagnosticPdf({
                        title: 'Multi-Resolver DNS Performance Report',
                        kind: 'dns-performance',
                        target: perfResult.domain,
                        status: perfResult.status,
                        timestamp: new Date(perfResult.timestamp).toLocaleString(),
                        studentName: user?.name,
                        studentEmail: user?.email,
                        payload: perfResult,
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-bold text-emerald-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" /> Export PDF
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-[#0A1128] border border-white/10 p-3">
                  <p className="text-slate-400">Average Response Time</p>
                  <p className="text-xl font-black font-mono-num text-sky-300 mt-0.5">
                    {perfResult.avgLatencyMs !== null ? `${perfResult.avgLatencyMs} ms` : 'N/A'}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0A1128] border border-white/10 p-3">
                  <p className="text-slate-400">Fastest Resolver</p>
                  <p className="text-sm font-bold text-emerald-300 mt-1">
                    {perfResult.fastestResolver || 'Unavailable'}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0A1128] border border-white/10 p-3">
                  <p className="text-slate-400">DNS Availability</p>
                  <p className="text-xl font-black font-mono-num text-white mt-0.5">
                    {perfResult.availabilityPercent}%
                  </p>
                </div>
                <div className="rounded-xl bg-[#0A1128] border border-white/10 p-3">
                  <p className="text-slate-400">Propagation Check</p>
                  <p className="text-sm font-bold text-purple-300 mt-1">{perfResult.propagationStatus}</p>
                </div>
              </div>

              <div className="grid lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-7 space-y-2.5">
                  {perfResult.resolvers.map((res) => (
                    <div
                      key={res.resolverId}
                      className="p-3.5 rounded-xl bg-[#0A1128] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">{res.resolverName}</span>
                          <span className="font-mono-num text-sky-300">({res.resolverIp})</span>
                        </div>
                        <p className="font-mono-num text-slate-200 break-all">
                          {res.answers.length > 0 ? res.answers.join(' | ') : res.errorDetails || res.responseStatus}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {res.protocol} · Cache Hint: {res.cacheSignal}
                        </p>
                      </div>
                      <div className="text-left sm:text-right shrink-0 space-y-1">
                        <DiagnosticStatusBadge status={res.status} size="xs" />
                        <p className="font-mono-num font-bold text-emerald-300">
                          {res.latencyMs !== null ? `${res.latencyMs}ms` : 'Timeout'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="lg:col-span-5 h-60 rounded-xl bg-[#0A1128] border border-white/10 p-3">
                  <p className="text-xs font-bold text-slate-300 mb-2">Resolver Response Speed (ms)</p>
                  <ResponsiveContainer width="100%" height="88%">
                    <BarChart data={resolverChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                      <YAxis stroke="#94a3b8" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0A1026',
                          border: '1px solid #38BDF8',
                          borderRadius: 10,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="latency" radius={[6, 6, 0, 0]} name="Latency (ms)">
                        {resolverChartData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 border-t border-white/10 pt-3">
                {perfResult.cacheNote}
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TEST HISTORY & SIDE-BY-SIDE COMPARISON */}
      {activeTab === 'history' && (
        <HistoryAndComparePanel
          history={summary?.history || []}
          studentName={user?.name}
          studentEmail={user?.email}
          onDelete={handleDeleteHistory}
        />
      )}

      {/* TAB 5: MAIN CREATOR ADMIN ACCESS */}
      {activeTab === 'admin' && <NetworkAdminPanel onConfigSaved={() => void loadSummary()} />}
    </div>
  );
}
