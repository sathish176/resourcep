import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Megaphone,
  CheckCircle2,
  Trash2,
  Plus,
  Users,
  Search,
  ShoppingBag,
  Crown,
  Wallet,
  Pencil,
  Check,
  X,
  RefreshCw,
  Activity,
  Laptop,
  Shield,
  Ban,
  MessageSquare,
  Scale,
  Eye,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { ALL_CREATORS, DEPARTMENTS, isMainCreatorEmail, MAIN_CREATOR, MAIN_CREATOR_EMAILS } from '../data/mockData';
import type {
  AcademicYear,
  ActiveSessionInfo,
  CampusTransaction,
  CommunityPost,
  DepartmentCode,
  LoginEvent,
  MediationCase,
  ModerationReport,
  PublicMetrics,
  RegisteredAccount,
  SearchLog,
  VisitorLog,
} from '../types';

interface AdminAnalyticsPayload {
  metrics: PublicMetrics;
  registeredAccounts: RegisteredAccount[];
  activeSessions: ActiveSessionInfo[];
  visitLogs: VisitorLog[];
  loginEvents: LoginEvent[];
  searchLogs: SearchLog[];
  transactions: CampusTransaction[];
  reports: ModerationReport[];
  mediationCases?: MediationCase[];
  posts?: CommunityPost[];
  pendingResets?: Array<{ email: string; code: string; requestedAt: string }>;
}

export default function AdminPage() {
  const {
    user,
    isMainCreator,
    emailVerified,
    resendVerificationEmail,
    reloadAuthUser,
    setAuthModalOpen,
    publicMetrics,
    resources,
    categories,
    addCategory,
    deleteCategory,
    transactions: contextTransactions,
    posts: contextPosts,
    mediationCases: contextMediations,
    resolveReport,
    announcement,
    updateAnnouncement,
    departmentStats,
    updateResourceStatus,
    deleteResource,
    updateAccountDetails,
    toggleBanUser,
    deleteUserAccount,
    adminUpdateTransaction,
    adminUpdateMediation,
    editPost,
    deletePost,
  } = useApp();

  const [analytics, setAnalytics] = useState<AdminAnalyticsPayload | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');
  const [verifyingAction, setVerifyingAction] = useState(false);
  const [newAnnounce, setNewAnnounce] = useState(announcement);
  const [newCategory, setNewCategory] = useState('');
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState<string | null>(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostForm, setEditPostForm] = useState<{ title: string; body: string }>({ title: '', body: '' });
  const [mediationDrafts, setMediationDrafts] = useState<Record<string, { status: MediationCase['status']; fine: string; note: string }>>({});
  const [editAccForm, setEditAccForm] = useState<{
    name: string;
    regNo: string;
    department: DepartmentCode;
    academicYear: AcademicYear;
    semester: string;
    phone: string;
    whatsapp: string;
    greenPoints: number;
    verified: boolean;
    bio: string;
  } | null>(null);

  useEffect(() => {
    setNewAnnounce(announcement);
  }, [announcement]);

  const fetchAnalytics = useCallback(async () => {
    if (!user || !isMainCreator) return;
    if (!emailVerified) {
      setAnalyticsError('');
      setAnalytics({
        metrics: publicMetrics,
        registeredAccounts: [],
        activeSessions: [],
        visitLogs: [],
        loginEvents: [],
        searchLogs: [],
        transactions: contextTransactions,
        reports: [],
        mediationCases: contextMediations,
        posts: contextPosts,
      });
      return;
    }

    setLoadingAnalytics(true);
    setAnalyticsError('');
    let currentPath = 'users';
    try {
      currentPath = 'users';
      const usersSnap = await getDocs(query(collection(db, 'users'), limit(200)));
      currentPath = 'visitLogs';
      const visitsSnap = await getDocs(query(collection(db, 'visitLogs'), limit(200)));
      currentPath = 'loginEvents';
      const loginsSnap = await getDocs(query(collection(db, 'loginEvents'), limit(200)));
      currentPath = 'searchLogs';
      const searchSnap = await getDocs(query(collection(db, 'searchLogs'), limit(200)));
      currentPath = 'reports';
      const reportsSnap = await getDocs(query(collection(db, 'reports'), limit(100)));

      const registeredAccounts: RegisteredAccount[] = usersSnap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: String(raw.uid || d.id),
          name: String(raw.name || 'PSG iTech Student'),
          email: String(raw.email || ''),
          regNo: String(raw.regNo || ''),
          phone: String(raw.phone || ''),
          whatsapp: String(raw.whatsapp || raw.phone || ''),
          department: (DEPARTMENTS.some((dept) => dept.code === raw.department)
            ? raw.department
            : 'CSE') as DepartmentCode,
          academicYear: (['1st Year', '2nd Year', '3rd Year', '4th Year'].includes(String(raw.academicYear))
            ? raw.academicYear
            : '2nd Year') as AcademicYear,
          semester: String(raw.semester || 'Sem 4'),
          role: isMainCreatorEmail(String(raw.email || '')) ? 'admin' : 'student',
          verified: Boolean(raw.verified),
          greenPoints: Number(raw.greenPoints || 0),
          bio: typeof raw.bio === 'string' ? raw.bio : '',
          banned: Boolean(raw.banned),
          banReason: typeof raw.banReason === 'string' ? raw.banReason : '',
          createdAt: String(raw.createdAt || ''),
        };
      });

      const visitLogs: VisitorLog[] = visitsSnap.docs
        .map((d) => d.data() as VisitorLog)
        .sort((a, b) => Number(b.visitCount || 0) - Number(a.visitCount || 0));

      const loginEvents: LoginEvent[] = loginsSnap.docs
        .map((d) => d.data() as LoginEvent & { createdAtMs?: number })
        .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));

      const searchLogs: SearchLog[] = searchSnap.docs
        .map((d) => d.data() as SearchLog & { createdAtMs?: number })
        .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));

      const reports: ModerationReport[] = reportsSnap.docs.map((d) => d.data() as ModerationReport);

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

      setAnalytics({
        metrics: {
          ...publicMetrics,
          totalRegisteredUsers: registeredAccounts.length || publicMetrics.totalRegisteredUsers,
        },
        registeredAccounts,
        activeSessions,
        visitLogs,
        loginEvents,
        searchLogs,
        transactions: contextTransactions,
        reports,
        mediationCases: contextMediations,
        posts: contextPosts,
      });
    } catch (err) {
      setAnalyticsError('Unable to load Firestore admin telemetry.');
      handleFirestoreError(err, OperationType.LIST, currentPath);
    } finally {
      setLoadingAnalytics(false);
    }
  }, [user, isMainCreator, emailVerified, publicMetrics, contextTransactions, contextMediations, contextPosts]);

  useEffect(() => {
    void fetchAnalytics();
  }, [fetchAnalytics]);

  const startEditAccount = (acc: RegisteredAccount) => {
    if (editingEmail === acc.email) {
      setEditingEmail(null);
      setEditAccForm(null);
      return;
    }
    setEditingEmail(acc.email);
    setEditAccForm({
      name: acc.name,
      regNo: acc.regNo,
      department: acc.department,
      academicYear: acc.academicYear,
      semester: acc.semester,
      phone: acc.phone,
      whatsapp: acc.whatsapp,
      greenPoints: acc.greenPoints,
      verified: acc.verified,
      bio: acc.bio || '',
    });
  };

  if (!user || !isMainCreator) {
    return (
      <div className="pt-32 pb-20 max-w-2xl mx-auto px-4 text-center">
        <div className="glass-card-strong rounded-3xl p-8 space-y-5">
          <Crown className="w-11 h-11 text-amber-300 mx-auto" />
          <h1 className="text-2xl font-black text-white">Main Creator Exclusive Portal</h1>
          <p className="text-sm text-slate-300">
            Access to view all-user login analytics, member visits, search logs, buy/sell activities, and modify the website is restricted
            exclusively to the Main Creator: <strong className="text-amber-300">{MAIN_CREATOR.name}</strong> (
            <code className="text-teal-300">{MAIN_CREATOR_EMAILS.join(' / ')}</code>).
          </p>
          <div className="p-4 rounded-2xl bg-[#0A081C] border border-white/10 text-left text-xs space-y-1.5">
            {ALL_CREATORS.map((c, idx) => (
              <div key={c.email} className="flex justify-between items-center py-1 border-b border-white/5 last:border-0">
                <span className="text-slate-200 font-semibold">
                  {idx + 1}. {c.name}{' '}
                  <span className={c.role === 'Main Creator' ? 'text-amber-300' : 'text-slate-400'}>
                    ({c.role})
                  </span>
                </span>
                <span className="font-mono-num text-purple-300">{c.email}</span>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="px-6 py-3 rounded-xl gradient-btn text-xs font-bold text-white"
          >
            Sign In as Main Creator ({MAIN_CREATOR.email})
          </button>
        </div>
      </div>
    );
  }

  const registeredAccounts = analytics?.registeredAccounts || [];
  const activeSessions = analytics?.activeSessions || [];
  const visitLogs = analytics?.visitLogs || [];
  const loginEvents = analytics?.loginEvents || [];
  const searchLogs = analytics?.searchLogs || [];
  const transactions = analytics?.transactions || contextTransactions;
  const reports = analytics?.reports || [];
  const mediationCases = analytics?.mediationCases || contextMediations;
  const communityPosts = analytics?.posts || contextPosts;
  const metrics = analytics?.metrics || publicMetrics;

  const totalVisits = visitLogs.reduce((acc, v) => acc + v.visitCount, 0);
  const soldCount = resources.filter((r) => r.status === 'Sold').length;

  return (
    <div className="pt-28 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="glass-card-strong rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
            <Crown className="w-4 h-4" />
            Main Creator Exclusive · {user.name} ({user.email})
          </p>
          <h1 className="text-3xl font-black text-white mt-1">Main Creator Insights &amp; Website Controls</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/activity-monitor"
            className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-xs font-bold text-amber-200 flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" /> Live Activity Monitor
          </Link>
          <Link
            to="/network-security/admin"
            className="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-xs font-bold text-sky-200 flex items-center gap-1.5"
          >
            <Shield className="w-3.5 h-3.5" /> Network Security Admin
          </Link>
          <button
            type="button"
            onClick={() => void fetchAnalytics()}
            disabled={loadingAnalytics}
            className="px-3.5 py-2 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/35 text-xs font-bold text-teal-200 flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingAnalytics ? 'animate-spin' : ''}`} />
            Refresh Live Analytics
          </button>
          <div className="px-4 py-2 rounded-2xl bg-[#0A081C] border border-amber-400/30 text-xs">
            <span className="text-amber-200 font-semibold">
              Live database telemetry unlocked
            </span>
          </div>
        </div>
      </div>

      {!emailVerified && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <p className="font-bold text-amber-200">Verify Your Main Creator Email to Unlock Live Firestore Telemetry</p>
            <p className="text-slate-300">
              Firestore security rules require a verified Firebase email link before reading cross-user logs and modifying campus records.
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

      {analyticsError && (
        <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
          {analyticsError}
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4 font-mono-num">
        {[
          { label: 'Total Registered Users', value: metrics.totalRegisteredUsers },
          { label: 'Active Signed-In Users', value: metrics.activeLoggedInUsers },
          { label: 'Active Device Sessions', value: metrics.totalActiveSessions },
          { label: 'Total Member Visits', value: totalVisits },
          { label: 'Live Searches Logged', value: searchLogs.length },
          { label: 'Sold / Total Txs', value: `${soldCount} / ${transactions.length}` },
        ].map((k) => (
          <div key={k.label} className="glass-card rounded-2xl p-5">
            <p className="text-2xl font-black text-white">{k.value}</p>
            <p className="text-xs text-slate-400 font-sans mt-1">{k.label}</p>
          </div>
        ))}
      </div>

      {/* Live Multi-User Sessions & Login/Logout Timeline */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-white flex items-center gap-2">
              <Laptop className="w-4 h-4 text-teal-300" /> Live Active Sessions Across Devices ({activeSessions.length})
            </h2>
            <span className="text-[11px] text-teal-300">{metrics.activeLoggedInUsers} unique users online</span>
          </div>
          <div className="space-y-2.5 max-h-72 overflow-y-auto">
            {activeSessions.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No active sessions right now.</p>
            ) : (
              activeSessions.map((s) => (
                <div
                  key={s.sessionId}
                  className="p-3 rounded-xl bg-[#0A081C] border border-teal-400/20 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-white flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-teal-400 inline-block" />
                      {s.name} ({s.department})
                    </p>
                    <p className="text-teal-300 font-mono-num">{s.email}</p>
                    <p className="text-[11px] text-slate-400">{s.deviceLabel || 'Web Browser'}</p>
                  </div>
                  <div className="text-right font-mono-num">
                    <span className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-200 font-bold text-[10px]">
                      ONLINE
                    </span>
                    <p className="text-[10px] text-slate-500 mt-1">In: {s.loginAt}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-300" /> Login, Logout &amp; Expiry Timeline ({loginEvents.length})
            </h2>
            <span className="text-[11px] text-slate-400">Every account &amp; device</span>
          </div>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {loginEvents.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No login/logout events logged yet.</p>
            ) : (
              loginEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-2.5 rounded-xl bg-[#0A081C] border border-white/10 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-white flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                          ev.event === 'login'
                            ? 'bg-teal-500/20 text-teal-300'
                            : ev.event === 'register'
                            ? 'bg-purple-500/20 text-purple-200'
                            : ev.event === 'logout'
                            ? 'bg-amber-500/20 text-amber-200'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {ev.event}
                      </span>
                      {ev.name} ({ev.department})
                    </p>
                    <p className="text-slate-400 text-[11px] font-mono-num">
                      {ev.email} {ev.deviceLabel ? `· ${ev.deviceLabel}` : ''}
                    </p>
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono-num shrink-0">{ev.timestamp}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Creator Analytics 1: Exact Members Visited with Mail IDs + Search Logs */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-300" /> Exact Members Logged In &amp; Visited ({visitLogs.length})
            </h2>
            <span className="text-[11px] text-slate-400">Visible to Main Creator only</span>
          </div>
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {visitLogs.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No member visits logged yet.</p>
            ) : (
              visitLogs.map((v) => (
                <div key={v.email} className="p-3 rounded-xl bg-[#0A081C] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-white flex flex-wrap items-center gap-1.5">
                      <span>{v.name}</span>
                      <span className="text-purple-300">({v.department})</span>
                      {isMainCreatorEmail(v.email) && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold border bg-amber-500/20 border-amber-400/40 text-amber-200 inline-flex items-center gap-1">
                          <Crown className="w-2.5 h-2.5" /> Main Creator
                        </span>
                      )}
                    </p>
                    <p className="text-teal-300 font-mono-num">{v.email}</p>
                    {(v.phone || v.whatsapp) && (
                      <p className="text-[11px] text-slate-400 font-mono-num">
                        Ph: {v.phone || '-'} · WA: {v.whatsapp || '-'}
                      </p>
                    )}
                  </div>
                  <div className="text-right font-mono-num">
                    <span className="px-2.5 py-1 rounded-lg bg-purple-500/20 text-purple-200 font-bold">
                      {v.visitCount} {v.visitCount === 1 ? 'visit' : 'visits'}
                    </span>
                    <p className="text-[10px] text-slate-500 mt-1">{v.lastVisitedAt}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-white flex items-center gap-2">
              <Search className="w-4 h-4 text-purple-300" /> Exact Member Search Logs ({searchLogs.length})
            </h2>
            <span className="text-[11px] text-slate-400">Live query tracking</span>
          </div>
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {searchLogs.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No searches recorded yet. Queries from logged-in PSG iTech members appear here in real time.
              </p>
            ) : (
              searchLogs.map((s) => (
                <div key={s.id} className="p-3 rounded-xl bg-[#0A081C] border border-white/10 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-white">&ldquo;{s.query}&rdquo;</p>
                    <p className="text-slate-400">
                      Searched by <strong className="text-teal-300">{s.userName}</strong> ({s.userEmail})
                    </p>
                    <p className="text-[11px] text-purple-300">
                      Dept: {s.department || 'All'} · Cat: {s.category || 'All'}
                    </p>
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono-num shrink-0">{s.timestamp}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Creator Analytics 2: Complete Buy & Sell Ledger */}

      <div className="glass-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-white flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-amber-300" /> Complete Campus Buy &amp; Sell Activity ({transactions.length})
          </h2>
          <span className="text-xs text-slate-400">Every item bought, sold, rented, swapped &amp; donated</span>
        </div>
        {transactions.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            No buy, sell, rent, borrow, or swap transactions yet.
          </p>
        ) : (
          <div className="grid md:grid-cols-2 gap-3 max-h-96 overflow-y-auto">
            {transactions.map((tx) => (
              <div key={tx.id} className="p-4 rounded-2xl bg-[#0A081C] border border-white/10 text-xs space-y-1.5">
                <div className="flex justify-between items-start gap-2">
                  <p className="font-bold text-white text-sm">
                    <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/25 text-purple-200 mr-2">{tx.type}</span>
                    {tx.resourceName}
                  </p>
                  <span className="font-mono-num font-black text-teal-300 shrink-0">
                    {tx.amount > 0 ? `₹${tx.amount}` : 'FREE'}
                  </span>
                </div>
                <p className="text-slate-300">
                  <strong>Buyer:</strong> {tx.buyerName || 'Student'} ({tx.buyerEmail || tx.toDept}) · Ph: {tx.buyerPhone || 'N/A'}
                </p>
                <p className="text-slate-300">
                  <strong>Seller:</strong> {tx.sellerName || tx.counterpartName} ({tx.sellerEmail || tx.fromDept}) · Ph: {tx.sellerPhone || 'N/A'}
                </p>
                {tx.paymentMethod && (
                  <p className="text-[11px] text-teal-300 flex flex-wrap items-center gap-1 font-mono-num">
                    <Wallet className="w-3 h-3" /> {tx.paymentMethod}{' '}
                    {tx.paymentStatus ? `· [${tx.paymentStatus}]` : ''}
                  </p>
                )}
                <div className="flex flex-wrap justify-between items-center gap-2 text-[11px] pt-1">
                  <span className="text-amber-200 font-semibold">{tx.status}</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await adminUpdateTransaction(tx.id, { status: 'Completed' });
                        if (ok) void fetchAnalytics();
                      }}
                      className="px-2 py-0.5 rounded bg-teal-500/20 hover:bg-teal-500/35 text-teal-200 font-semibold"
                    >
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await adminUpdateTransaction(tx.id, { status: 'Cancelled' });
                        if (ok) void fetchAnalytics();
                      }}
                      className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 font-semibold"
                    >
                      Cancel
                    </button>
                    {tx.damageFineStatus === 'Fine Charged' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await adminUpdateTransaction(tx.id, { damageFineStatus: 'None' });
                          if (ok) void fetchAnalytics();
                        }}
                        className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 font-semibold"
                      >
                        Clear Fine
                      </button>
                    )}
                    <span className="text-slate-500 font-mono-num">{tx.date}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main Creator Website Modification Controls */}
      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/35 text-xs text-amber-100 flex items-center gap-2">
        <Crown className="w-4 h-4 text-amber-300 shrink-0" />
        <span>
          <strong>Main Creator Modification Zone ({user.name}):</strong> Only authorized Main Creator IDs ({MAIN_CREATOR_EMAILS.join(', ')}) can edit site announcements, categories, student verifications, reports, and listings.
        </span>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-6 space-y-3">
          <h2 className="font-bold text-white flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-teal-300" /> Update Top Campus Announcement Bar
          </h2>
          <div className="flex gap-2">
            <input
              value={newAnnounce}
              onChange={(e) => setNewAnnounce(e.target.value)}
              className="flex-1 px-3 py-2.5 rounded-xl bg-[#0A081C] border border-purple-400/25 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => void updateAnnouncement(newAnnounce)}
              className="px-4 py-2.5 rounded-xl gradient-btn text-xs font-bold text-white whitespace-nowrap"
            >
              Update Banner
            </button>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-6 space-y-3">
          <h2 className="font-bold text-white">Category Management ({categories.length})</h2>
          <div className="flex gap-2">
            <input
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Add new campus resource category..."
              className="flex-1 px-3 py-2.5 rounded-xl bg-[#0A081C] border border-purple-400/25 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => {
                void addCategory(newCategory);
                setNewCategory('');
              }}
              className="px-4 py-2.5 rounded-xl bg-teal-500 text-slate-950 text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> Add
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {categories.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0A081C] border border-purple-400/25 text-[11px] text-slate-200"
              >
                {cat}
                {categories.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void deleteCategory(cat)}
                    title={`Delete ${cat}`}
                    className="text-rose-300 hover:text-rose-200"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-6 space-y-3">
          <h2 className="font-bold text-white">Registered PSG iTech Members ({registeredAccounts.length})</h2>
          {analytics?.pendingResets && analytics.pendingResets.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/35 text-xs space-y-1.5">
              <p className="font-bold text-amber-200">Pending Password Reset Requests ({analytics.pendingResets.length})</p>
              {analytics.pendingResets.map((pr) => (
                <div key={pr.email} className="flex flex-wrap items-center justify-between gap-2 text-slate-200 font-mono-num">
                  <span>{pr.email}</span>
                  <span className="px-2 py-0.5 rounded bg-black/40 text-amber-300 font-black">
                    Code: {pr.code}
                  </span>
                </div>
              ))}
            </div>
          )}
          {registeredAccounts.length === 0 ? (
            <p className="text-xs text-slate-400">No registered members yet.</p>
          ) : (
            registeredAccounts.map((acc) => {
              const isEditingThis = editingEmail === acc.email && editAccForm;
              const isMainAcc = isMainCreatorEmail(acc.email);
              const isConfirmingDelete = confirmDeleteEmail === acc.email;
              return (
                <div key={acc.email} className={`p-3 rounded-xl bg-[#0A081C] border space-y-3 text-xs ${acc.banned ? 'border-rose-500/40' : 'border-white/10'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-white flex flex-wrap items-center gap-1.5">
                        <span>
                          {acc.name} ({acc.department} · {acc.academicYear})
                        </span>
                        {isMainAcc && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold border bg-amber-500/20 border-amber-400/40 text-amber-200 inline-flex items-center gap-1">
                            <Crown className="w-2.5 h-2.5" /> Main Creator
                          </span>
                        )}
                        {acc.banned && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold border bg-rose-500/20 border-rose-400/40 text-rose-200">
                            BANNED
                          </span>
                        )}
                      </p>
                      <p className="text-slate-400 font-mono-num">
                        {acc.email} · Reg: {acc.regNo} · {acc.greenPoints} GP
                      </p>
                      <p className="text-[11px] text-teal-300 font-mono-num">
                        Ph: {acc.phone} · WA: {acc.whatsapp}
                      </p>
                      {acc.banned && acc.banReason && (
                        <p className="text-[11px] text-rose-300 mt-0.5">Reason: {acc.banReason}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditAccount(acc)}
                        className="px-2.5 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 text-purple-200 font-bold flex items-center gap-1"
                      >
                        {isEditingThis ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                        {isEditingThis ? 'Close' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await updateAccountDetails(acc.id || acc.email, { verified: !acc.verified });
                          if (ok) void fetchAnalytics();
                        }}
                        className={`px-2.5 py-1.5 rounded-lg font-bold ${
                          acc.verified ? 'bg-teal-500/20 text-teal-300' : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {acc.verified ? 'Verified' : 'Verify'}
                      </button>
                      {!isMainAcc && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await toggleBanUser(
                                acc.id || acc.email,
                                !acc.banned,
                                !acc.banned ? 'Suspended by Main Creator' : ''
                              );
                              if (ok) void fetchAnalytics();
                            }}
                            className={`px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 ${
                              acc.banned
                                ? 'bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200'
                                : 'bg-rose-500/20 hover:bg-rose-500/35 text-rose-200'
                            }`}
                          >
                            <Ban className="w-3 h-3" />
                            {acc.banned ? 'Unban' : 'Ban'}
                          </button>
                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await deleteUserAccount(acc.id || acc.email);
                                  setConfirmDeleteEmail(null);
                                  if (ok) void fetchAnalytics();
                                }}
                                className="px-2 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEmail(null)}
                                className="px-2 py-1.5 rounded-lg bg-white/10 text-slate-300"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteEmail(acc.email)}
                              title="Delete account"
                              className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {isEditingThis && editAccForm && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const ok = await updateAccountDetails(acc.id || acc.email, editAccForm);
                        if (ok) {
                          setEditingEmail(null);
                          setEditAccForm(null);
                          void fetchAnalytics();
                        }
                      }}
                      className="p-3 rounded-xl bg-white/5 border border-purple-400/30 space-y-2"
                    >
                      <p className="text-[11px] font-bold text-amber-300">
                        Editing Account Details for {acc.email}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          required
                          value={editAccForm.name}
                          onChange={(e) => setEditAccForm({ ...editAccForm, name: e.target.value })}
                          placeholder="Full Name"
                          className="px-2.5 py-1.5 rounded-lg bg-[#0A081C] border border-white/15 text-white"
                        />
                        <input
                          required
                          value={editAccForm.regNo}
                          onChange={(e) => setEditAccForm({ ...editAccForm, regNo: e.target.value })}
                          placeholder="Reg. No (e.g. 7155...)"
                          className="px-2.5 py-1.5 rounded-lg bg-[#0A081C] border border-white/15 text-white font-mono-num"
                        />
                        <select
                          value={editAccForm.department}
                          onChange={(e) =>
                            setEditAccForm({ ...editAccForm, department: e.target.value as DepartmentCode })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#0A081C] border border-white/15 text-white"
                        >
                          {DEPARTMENTS.map((d) => (
                            <option key={d.code} value={d.code}>
                              {d.code} — {d.name}
                            </option>
                          ))}
                        </select>
                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            value={editAccForm.academicYear}
                            onChange={(e) =>
                              setEditAccForm({ ...editAccForm, academicYear: e.target.value as AcademicYear })
                            }
                            className="px-2 py-1.5 rounded-lg bg-[#0A081C] border border-white/15 text-white"
                          >
                            {(['1st Year', '2nd Year', '3rd Year', '4th Year'] as AcademicYear[]).map((y) => (
                              <option key={y}>{y}</option>
                            ))}
                          </select>
                          <select
                            value={editAccForm.semester}
                            onChange={(e) => setEditAccForm({ ...editAccForm, semester: e.target.value })}
                            className="px-2 py-1.5 rounded-lg bg-[#0A081C] border border-white/15 text-white"
                          >
                            {['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6', 'Sem 7', 'Sem 8'].map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </div>
                        <input
                          required
                          type="tel"
                          value={editAccForm.phone}
                          onChange={(e) => setEditAccForm({ ...editAccForm, phone: e.target.value })}
                          placeholder="Phone Number"
                          className="px-2.5 py-1.5 rounded-lg bg-[#0A081C] border border-white/15 text-white font-mono-num"
                        />
                        <input
                          required
                          type="tel"
                          value={editAccForm.whatsapp}
                          onChange={(e) => setEditAccForm({ ...editAccForm, whatsapp: e.target.value })}
                          placeholder="WhatsApp Number"
                          className="px-2.5 py-1.5 rounded-lg bg-[#0A081C] border border-white/15 text-white font-mono-num"
                        />
                        <input
                          type="number"
                          min={0}
                          value={editAccForm.greenPoints}
                          onChange={(e) =>
                            setEditAccForm({ ...editAccForm, greenPoints: Number(e.target.value) })
                          }
                          placeholder="Green Points"
                          className="px-2.5 py-1.5 rounded-lg bg-[#0A081C] border border-white/15 text-white font-mono-num"
                        />
                        <input
                          value={editAccForm.bio}
                          onChange={(e) => setEditAccForm({ ...editAccForm, bio: e.target.value })}
                          placeholder="Student Bio (optional)"
                          className="px-2.5 py-1.5 rounded-lg bg-[#0A081C] border border-white/15 text-white"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editAccForm.verified}
                            onChange={(e) => setEditAccForm({ ...editAccForm, verified: e.target.checked })}
                            className="accent-teal-400"
                          />
                          Verified Member
                        </label>
                        <button
                          type="submit"
                          className="px-3.5 py-1.5 rounded-lg gradient-btn text-white font-bold flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Save Account Changes
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="glass-card rounded-2xl p-6 space-y-3">
          <h2 className="font-bold text-white">Report Moderation ({reports.length})</h2>
          {reports.length === 0 ? (
            <p className="text-xs text-slate-400">No open moderation reports.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="p-3 rounded-xl bg-[#0A081C] border border-white/10 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-white">{r.target}</p>
                  <p className="text-slate-400">{r.reason} · {r.status}</p>
                </div>
                {r.status === 'Open' ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await resolveReport(r.id);
                      void fetchAnalytics();
                    }}
                    className="px-3 py-1.5 rounded-lg gradient-btn text-white font-bold flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                  </button>
                ) : (
                  <span className="text-teal-300 font-bold">Resolved</span>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 glass-card rounded-2xl p-6">
          <h2 className="font-bold text-white mb-4">Department-wise Resource Distribution</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={departmentStats}>
                <XAxis dataKey="code" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#141132', border: '1px solid #7C3AED', borderRadius: 12 }} />
                <Bar dataKey="count" fill="#A855F7" radius={[6, 6, 0, 0]} name="Listings" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 glass-card rounded-2xl p-6">
          <h2 className="font-bold text-white mb-3">Listing Moderation ({resources.length})</h2>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {resources.map((r) => (
              <div key={r.id} className="p-2.5 rounded-xl bg-[#0A081C] border border-white/5 flex items-center justify-between gap-2 text-xs">
                <span className="truncate pr-2 text-slate-200">
                  [{r.department}] {r.name} — {r.status === 'Sold' ? 'SOLD' : r.price === 0 ? 'FREE' : `₹${r.price}`}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void updateResourceStatus(r.id, r.status === 'Sold' ? 'Available' : 'Sold')}
                    className="px-2 py-1 rounded bg-white/10 text-[11px] text-amber-200 hover:bg-white/20"
                  >
                    {r.status === 'Sold' ? 'Relist' : 'Mark Sold'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteResource(r.id)}
                    className="text-rose-400 hover:text-rose-300"
                    title="Remove listing"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Creator Mediation Cases & Community Posts Moderation */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-6 space-y-3">
          <h2 className="font-bold text-white flex items-center gap-2">
            <Scale className="w-4 h-4 text-amber-300" /> Mediation Cases Control ({mediationCases.length})
          </h2>
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {mediationCases.length === 0 ? (
              <p className="text-xs text-slate-400">No active or past mediation cases.</p>
            ) : (
              mediationCases.map((mc) => {
                const draft = mediationDrafts[mc.id] || {
                  status: mc.status,
                  fine: String(mc.agreedFineAmount ?? mc.proposedFineAmount ?? 0),
                  note: '',
                };
                return (
                  <div key={mc.id} className="p-3 rounded-xl bg-[#0A081C] border border-white/10 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-white">{mc.resourceName}</p>
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-bold text-[10px]">
                        {mc.status}
                      </span>
                    </div>
                    <p className="text-slate-400">
                      Buyer: {mc.buyerName} · Seller: {mc.sellerName} · Proposed: ₹{mc.proposedFineAmount ?? mc.agreedFineAmount ?? 0}
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setMediationDrafts((prev) => ({
                            ...prev,
                            [mc.id]: { ...draft, status: e.target.value as MediationCase['status'] },
                          }))
                        }
                        className="px-2 py-1 rounded-lg bg-white/5 border border-white/15 text-white"
                      >
                        {(['Open', 'Proposed', 'Agreed', 'Paid'] as MediationCase['status'][]).map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={draft.fine}
                        onChange={(e) =>
                          setMediationDrafts((prev) => ({
                            ...prev,
                            [mc.id]: { ...draft, fine: e.target.value },
                          }))
                        }
                        placeholder="Agreed ₹"
                        className="px-2 py-1 rounded-lg bg-white/5 border border-white/15 text-white font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await adminUpdateMediation(mc.id, {
                            status: draft.status,
                            agreedFineAmount: Number(draft.fine) || 0,
                            note: draft.note.trim() || undefined,
                          });
                          if (ok) void fetchAnalytics();
                        }}
                        className="px-2.5 py-1 rounded-lg gradient-btn text-white font-bold"
                      >
                        Update
                      </button>
                    </div>
                    <input
                      value={draft.note}
                      onChange={(e) =>
                        setMediationDrafts((prev) => ({
                          ...prev,
                          [mc.id]: { ...draft, note: e.target.value },
                        }))
                      }
                      placeholder="Optional Main Creator mediation note..."
                      className="w-full px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-200"
                    />
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-6 space-y-3">
          <h2 className="font-bold text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-purple-300" /> Community Posts Moderation ({communityPosts.length})
          </h2>
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {communityPosts.length === 0 ? (
              <p className="text-xs text-slate-400">No community posts yet.</p>
            ) : (
              communityPosts.map((p) => (
                <div key={p.id} className="p-3 rounded-xl bg-[#0A081C] border border-white/10 text-xs space-y-2">
                  {editingPostId === p.id ? (
                    <div className="space-y-2">
                      <input
                        value={editPostForm.title}
                        onChange={(e) => setEditPostForm((f) => ({ ...f, title: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white/5 border border-purple-400/35 text-white font-bold"
                      />
                      <textarea
                        rows={2}
                        value={editPostForm.body}
                        onChange={(e) => setEditPostForm((f) => ({ ...f, body: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white/5 border border-purple-400/35 text-slate-200"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await editPost(p.id, editPostForm);
                            if (ok) {
                              setEditingPostId(null);
                              void fetchAnalytics();
                            }
                          }}
                          className="px-3 py-1 rounded-lg gradient-btn text-white font-bold"
                        >
                          Save Post
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPostId(null)}
                          className="px-3 py-1 rounded-lg bg-white/10 text-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{p.title}</p>
                        <p className="text-[11px] text-slate-400">
                          {p.author} ({p.department}) · {p.channel} · {p.comments.length} comments
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPostId(p.id);
                            setEditPostForm({ title: p.title, body: p.body });
                          }}
                          className="p-1.5 rounded-lg bg-white/10 hover:bg-purple-500/25 text-purple-200"
                          title="Edit post"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await deletePost(p.id);
                            if (ok) void fetchAnalytics();
                          }}
                          className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300"
                          title="Delete post"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

