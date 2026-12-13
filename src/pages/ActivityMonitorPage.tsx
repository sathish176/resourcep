import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Crown,
  Users,
  ShieldAlert,
  RefreshCw,
  Search,
  Laptop,
  Pause,
  Play,
  ArrowLeft,
  Clock,
  Filter,
  Globe,
  LogIn,
  LogOut,
  AlertTriangle,
  UserPlus,
  X,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { MAIN_CREATOR, MAIN_CREATOR_EMAILS } from '../data/mockData';
import type { ActiveSessionInfo, LoginEvent, PublicMetrics, SiteActivityEvent } from '../types';

interface ActivityMonitorResponse {
  ok?: boolean;
  error?: string;
  metrics?: PublicMetrics;
  activeSessions?: ActiveSessionInfo[];
  loginEvents?: LoginEvent[];
  activityLogs?: SiteActivityEvent[];
  totalLoginEvents?: number;
  totalActivityEvents?: number;
  registeredUsers?: Array<{ email: string; name: string; department: string }>;
  lastSyncedAt?: string;
}

const ACTION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All Actions' },
  { value: 'login', label: 'Login' },
  { value: 'logout', label: 'Logout' },
  { value: 'failed_login', label: 'Failed Login Attempt' },
  { value: 'register', label: 'Registration' },
  { value: 'session_expired', label: 'Session Expired' },
  { value: 'resource_added', label: 'Resource Added' },
  { value: 'resource_edited', label: 'Resource Edited' },
  { value: 'resource_deleted', label: 'Resource Deleted' },
  { value: 'borrow_request', label: 'Borrow / Request' },
  { value: 'payment', label: 'Handover / Payment' },
  { value: 'negotiation', label: 'Negotiation' },
  { value: 'mediation_message', label: 'Mediation Message' },
  { value: 'post', label: 'Community Post' },
  { value: 'comment', label: 'Comment' },
  { value: 'report', label: 'Report' },
  { value: 'search', label: 'Search' },
  { value: 'admin_action', label: 'Main Creator Action' },
  { value: 'network_diagnostic', label: 'Network Diagnostic' },
];

function formatRelativeTime(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

function formatClock(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '';
  }
}

function getActionBadgeClass(action: string): string {
  switch (action) {
    case 'login':
      return 'bg-teal-500/20 border-teal-400/40 text-teal-200';
    case 'register':
      return 'bg-purple-500/20 border-purple-400/40 text-purple-200';
    case 'logout':
      return 'bg-amber-500/20 border-amber-400/40 text-amber-200';
    case 'failed_login':
    case 'report':
    case 'resource_deleted':
      return 'bg-rose-500/20 border-rose-400/40 text-rose-200';
    case 'resource_added':
    case 'resource_edited':
      return 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200';
    case 'payment':
    case 'negotiation':
    case 'borrow_request':
      return 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200';
    case 'mediation_message':
      return 'bg-orange-500/20 border-orange-400/40 text-orange-200';
    case 'admin_action':
      return 'bg-amber-500/25 border-amber-400/50 text-amber-100';
    case 'network_diagnostic':
      return 'bg-sky-500/20 border-sky-400/40 text-sky-200';
    default:
      return 'bg-white/10 border-white/20 text-slate-200';
  }
}

export default function ActivityMonitorPage() {
  const {
    user,
    isMainCreator,
    emailVerified,
    resendVerificationEmail,
    reloadAuthUser,
    setAuthModalOpen,
    publicMetrics,
  } = useApp();

  const [data, setData] = useState<ActivityMonitorResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [verifyingAction, setVerifyingAction] = useState(false);
  const [pollingActive, setPollingActive] = useState(true);

  const [userFilter, setUserFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'feed' | 'logins'>('all');

  const fetchMonitorData = useCallback(async () => {
    if (!user || !isMainCreator) return;
    if (!emailVerified) {
      setError('');
      setData({
        ok: true,
        metrics: publicMetrics,
        activeSessions: [],
        loginEvents: [],
        activityLogs: [],
        totalLoginEvents: 0,
        totalActivityEvents: 0,
        registeredUsers: [],
        lastSyncedAt: new Date().toISOString(),
      });
      return;
    }

    setLoading(true);
    let currentPath = 'users';
    try {
      currentPath = 'users';
      const usersSnap = await getDocs(query(collection(db, 'users'), limit(200)));
      currentPath = 'loginEvents';
      const loginsSnap = await getDocs(query(collection(db, 'loginEvents'), limit(200)));
      currentPath = 'activityLogs';
      const activitySnap = await getDocs(query(collection(db, 'activityLogs'), limit(200)));

      const registeredUsers = usersSnap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          email: String(raw.email || ''),
          name: String(raw.name || 'PSG iTech Student'),
          department: String(raw.department || 'CSE'),
        };
      });

      const allLogins = loginsSnap.docs
        .map((d) => d.data() as LoginEvent & { createdAtMs?: number })
        .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));

      const allActivity = activitySnap.docs
        .map((d) => d.data() as SiteActivityEvent)
        .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));

      const qLower = searchQuery.trim().toLowerCase();
      const userLower = userFilter.trim().toLowerCase();
      const dateStr = dateFilter.trim();

      const matchesDate = (ms?: number, ts?: string) => {
        if (!dateStr) return true;
        if (typeof ms === 'number' && ms > 0) {
          return new Date(ms).toISOString().slice(0, 10) === dateStr;
        }
        return String(ts || '').includes(dateStr);
      };

      const filteredActivity = allActivity.filter((ev) => {
        if (userLower && ev.actorEmail.toLowerCase() !== userLower) return false;
        if (actionFilter !== 'all' && ev.action !== actionFilter) return false;
        if (!matchesDate(ev.createdAtMs, ev.timestamp)) return false;
        if (qLower) {
          const hay = `${ev.actorName} ${ev.actorEmail} ${ev.action} ${ev.target || ''} ${ev.detail} ${ev.deviceLabel || ''}`.toLowerCase();
          if (!hay.includes(qLower)) return false;
        }
        return true;
      });

      const filteredLogins = allLogins.filter((ev) => {
        if (userLower && ev.email.toLowerCase() !== userLower) return false;
        if (actionFilter !== 'all') {
          const mappedAction = ev.event === 'expired' ? 'session_expired' : ev.event;
          if (mappedAction !== actionFilter) return false;
        }
        if (!matchesDate(ev.createdAtMs, ev.timestamp)) return false;
        if (qLower) {
          const hay = `${ev.name} ${ev.email} ${ev.event} ${ev.detail || ''} ${ev.deviceLabel || ''}`.toLowerCase();
          if (!hay.includes(qLower)) return false;
        }
        return true;
      });

      const activeSessions: ActiveSessionInfo[] = [
        {
          sessionId: user.id,
          userId: user.id,
          email: user.email,
          name: user.name,
          department: user.department,
          role: user.role,
          loginAt: 'Active Firebase Session',
          lastActiveAt: Date.now(),
          deviceLabel: 'Verified Main Creator Browser',
        },
      ];

      setError('');
      setData({
        ok: true,
        metrics: {
          ...publicMetrics,
          totalRegisteredUsers: registeredUsers.length || publicMetrics.totalRegisteredUsers,
        },
        activeSessions,
        loginEvents: filteredLogins,
        activityLogs: filteredActivity,
        totalLoginEvents: allLogins.length,
        totalActivityEvents: allActivity.length,
        registeredUsers,
        lastSyncedAt: new Date().toISOString(),
      });
    } catch (err) {
      setError('Unable to load live Firestore activity monitor logs.');
      handleFirestoreError(err, OperationType.LIST, currentPath);
    } finally {
      setLoading(false);
    }
  }, [user, isMainCreator, emailVerified, publicMetrics, userFilter, actionFilter, dateFilter, searchQuery]);

  useEffect(() => {
    void fetchMonitorData();
  }, [fetchMonitorData]);

  useEffect(() => {
    if (!pollingActive || !user || !isMainCreator || !emailVerified) return;
    const timer = window.setInterval(() => {
      void fetchMonitorData();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [pollingActive, user, isMainCreator, emailVerified, fetchMonitorData]);

  const activeSessions = data?.activeSessions || [];
  const loginEvents = data?.loginEvents || [];
  const activityLogs = data?.activityLogs || [];
  const registeredUsers = data?.registeredUsers || [];

  const failedLoginsCount = useMemo(
    () => loginEvents.filter((e) => e.event === 'failed_login').length,
    [loginEvents]
  );

  if (!user || !isMainCreator) {
    return (
      <div className="pt-32 pb-20 max-w-2xl mx-auto px-4 text-center">
        <div className="glass-card-strong rounded-3xl p-8 space-y-5 border border-rose-500/30">
          <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto" />
          <h1 className="text-2xl font-black text-white">403 · Main Creator Access Only</h1>
          <p className="text-sm text-slate-300">
            Live Activity Monitoring, IP/device telemetry, and security audit logs are strictly restricted to Main Creator{' '}
            <strong className="text-amber-300">{MAIN_CREATOR.name}</strong> (
            <code className="text-teal-300">{MAIN_CREATOR_EMAILS.join(' / ')}</code>).
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to="/"
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
            >
              Return Home
            </Link>
            {!user && (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-5 py-2.5 rounded-xl gradient-btn text-xs font-bold text-white"
              >
                Sign In as Main Creator
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const clearFilters = () => {
    setUserFilter('');
    setActionFilter('all');
    setDateFilter('');
    setSearchQuery('');
  };

  return (
    <div className="pt-28 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="glass-card-strong rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4 border border-amber-400/25">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/admin"
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-300 flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Admin Portal
            </Link>
            <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-[11px] font-bold text-amber-200 flex items-center gap-1">
              <Crown className="w-3.5 h-3.5 text-amber-300" /> Main Creator Exclusive
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white mt-2 flex items-center gap-2.5">
            <Activity className="w-7 h-7 text-teal-300" />
            Live Activity Monitor
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Firestore auto-refresh every 8s · Persistent campus audit logs · Zero passwords stored or displayed
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPollingActive((p) => !p)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition ${
              pollingActive
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                : 'bg-white/5 border-white/15 text-slate-300'
            }`}
          >
            {pollingActive ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <Pause className="w-3.5 h-3.5" /> Live Polling On
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" /> Polling Paused
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void fetchMonitorData()}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/35 text-xs font-bold text-teal-200 flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Now
          </button>

          {data?.lastSyncedAt && (
            <span className="text-[11px] text-slate-400 font-mono-num">
              Synced {new Date(data.lastSyncedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>

      {!emailVerified && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <p className="font-bold text-amber-200">Verify Your Main Creator Email to Unlock Live Activity Logs</p>
            <p className="text-slate-300">
              Firestore security rules require a verified Firebase email link before reading cross-user activity and login history.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={verifyingAction}
              onClick={async () => {
                setVerifyingAction(true);
                await resendVerificationEmail();
                setVerifyingAction(false);
              }}
              className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 disabled:opacity-60"
            >
              Send Verification Email
            </button>
            <button
              type="button"
              disabled={verifyingAction}
              onClick={async () => {
                setVerifyingAction(true);
                await reloadAuthUser();
                setVerifyingAction(false);
              }}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold disabled:opacity-60"
            >
              Refresh Verification Status
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">{error}</div>
      )}

      {/* KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 font-mono-num">
        {[
          { label: 'Online Users Now', value: data?.metrics?.activeLoggedInUsers ?? 0, accent: 'text-emerald-300' },
          { label: 'Active Sessions', value: activeSessions.length, accent: 'text-teal-300' },
          { label: 'Stored Site Events (Max 5K)', value: data?.totalActivityEvents ?? activityLogs.length, accent: 'text-purple-300' },
          { label: 'Login Events Logged', value: data?.totalLoginEvents ?? loginEvents.length, accent: 'text-sky-300' },
          { label: 'Failed Logins (Filtered)', value: failedLoginsCount, accent: 'text-rose-300' },
        ].map((k) => (
          <div key={k.label} className="glass-card rounded-2xl p-4">
            <p className={`text-2xl font-black ${k.accent}`}>{k.value}</p>
            <p className="text-xs text-slate-400 font-sans mt-1">{k.label}</p>
          </div>
        ))}
      </div>

      {/* Currently Logged-In Users */}
      <div className="glass-card rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-300" /> Currently Logged-In Users ({activeSessions.length} active sessions)
          </h2>
          <span className="text-[11px] text-emerald-300">
            Name, Email, Department, Login Time, Last Active &amp; Device/IP
          </span>
        </div>

        {activeSessions.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">No active user sessions at this moment.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-slate-400 uppercase text-[10px]">
                  <th className="py-2 pr-3">Member</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">Dept</th>
                  <th className="py-2 pr-3">Login Time</th>
                  <th className="py-2 pr-3">Last Active</th>
                  <th className="py-2">Device / IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {activeSessions.map((s) => (
                  <tr key={s.sessionId} className="hover:bg-white/5">
                    <td className="py-2.5 pr-3 font-bold text-white flex items-center gap-2 whitespace-nowrap">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                      {s.name}
                      {s.role === 'admin' && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] text-amber-200">
                          Main Creator
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-teal-300 font-mono-num">{s.email}</td>
                    <td className="py-2.5 pr-3 text-purple-200 font-semibold">{s.department}</td>
                    <td className="py-2.5 pr-3 text-slate-300 font-mono-num whitespace-nowrap">{s.loginAt}</td>
                    <td className="py-2.5 pr-3 text-emerald-300 font-mono-num whitespace-nowrap">
                      {formatClock(s.lastActiveAt)} ({formatRelativeTime(s.lastActiveAt)})
                    </td>
                    <td className="py-2.5 text-slate-400 font-mono-num whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Laptop className="w-3 h-3 text-purple-300" /> {s.deviceLabel || 'Browser'}
                        {s.ip ? ` · ${s.ip}` : ''}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Filters & Search Bar */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-purple-200 flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-teal-300" /> Filter Logs &amp; Live Activity
          </span>
          <div className="flex items-center gap-1.5 text-xs">
            {(
              [
                { id: 'all', label: 'Split View' },
                { id: 'feed', label: `Activity Feed (${activityLogs.length})` },
                { id: 'logins', label: `Login History (${loginEvents.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                  activeTab === t.id ? 'gradient-btn text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search user, resource, query, IP, or detail..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white placeholder-slate-500"
            />
          </div>

          <select
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white"
            aria-label="Filter by user"
          >
            <option value="">All Users</option>
            {registeredUsers.map((u) => (
              <option key={u.email} value={u.email}>
                {u.name} ({u.email})
              </option>
            ))}
          </select>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white"
            aria-label="Filter by action type"
          >
            {ACTION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="flex gap-1.5">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="flex-1 px-2.5 py-2 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white font-mono-num"
              aria-label="Filter by date"
            />
            {(userFilter || actionFilter !== 'all' || dateFilter || searchQuery) && (
              <button
                type="button"
                onClick={clearFilters}
                title="Reset Filters"
                className="px-2.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/35 text-rose-200 hover:bg-rose-500/30"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Feed + Login History Panels */}
      <div className={`grid gap-6 ${activeTab === 'all' ? 'lg:grid-cols-12' : 'grid-cols-1'}`}>
        {(activeTab === 'all' || activeTab === 'feed') && (
          <div className={`${activeTab === 'all' ? 'lg:col-span-7' : ''} glass-card rounded-3xl p-6 space-y-4`}>
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-teal-300" /> Live Site Activity Feed ({activityLogs.length})
              </h2>
              <span className="text-[11px] text-slate-400">
                Listings, borrows, payments, negotiations, mediations, posts, searches
              </span>
            </div>

            <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
              {activityLogs.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  No activity events match the active filters.
                </p>
              ) : (
                activityLogs.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3.5 rounded-2xl bg-[#0A081C] border border-white/10 hover:border-purple-400/35 transition space-y-1.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${getActionBadgeClass(
                            ev.action
                          )}`}
                        >
                          {ev.action.replace('_', ' ')}
                        </span>
                        <strong className="text-white">{ev.actorName}</strong>
                        {ev.actorDept && <span className="text-purple-300">({ev.actorDept})</span>}
                        <span className="text-teal-300 font-mono-num text-[11px]">{ev.actorEmail}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono-num flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {ev.timestamp}
                      </span>
                    </div>

                    <p className="text-slate-200 leading-relaxed">{ev.detail}</p>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 font-mono-num">
                      <span>{ev.target ? `Target: ${ev.target}` : ''}</span>
                      <span>
                        {ev.deviceLabel || 'Browser'}
                        {ev.ip ? ` · IP: ${ev.ip}` : ''}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {(activeTab === 'all' || activeTab === 'logins') && (
          <div className={`${activeTab === 'all' ? 'lg:col-span-5' : ''} glass-card rounded-3xl p-6 space-y-4`}>
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-white flex items-center gap-2">
                <LogIn className="w-4 h-4 text-amber-300" /> Full Authentication History ({loginEvents.length})
              </h2>
              <span className="text-[11px] text-slate-400">Logins, logouts, failed attempts, signups</span>
            </div>

            <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
              {loginEvents.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  No authentication events match the active filters.
                </p>
              ) : (
                loginEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className={`p-3 rounded-2xl bg-[#0A081C] border text-xs space-y-1 ${
                      ev.event === 'failed_login' ? 'border-rose-500/40' : 'border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase inline-flex items-center gap-1 ${getActionBadgeClass(
                          ev.event === 'expired' ? 'session_expired' : ev.event
                        )}`}
                      >
                        {ev.event === 'login' && <LogIn className="w-3 h-3" />}
                        {ev.event === 'logout' && <LogOut className="w-3 h-3" />}
                        {ev.event === 'register' && <UserPlus className="w-3 h-3" />}
                        {ev.event === 'failed_login' && <AlertTriangle className="w-3 h-3" />}
                        {ev.event.replace('_', ' ')}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono-num">{ev.timestamp}</span>
                    </div>
                    <p className="font-bold text-white">
                      {ev.name} <span className="text-purple-300 font-normal">({ev.department})</span>
                    </p>
                    <p className="text-teal-300 font-mono-num text-[11px]">{ev.email}</p>
                    {ev.detail && <p className="text-[11px] text-rose-200">{ev.detail}</p>}
                    <p className="text-[10px] text-slate-500 font-mono-num">
                      Device: {ev.deviceLabel || 'Web Browser'}
                      {ev.ip ? ` · IP: ${ev.ip}` : ''}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
