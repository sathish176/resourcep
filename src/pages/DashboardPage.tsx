import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Award,
  Zap,
  Heart,
  History,
  Sparkles,
  Pencil,
  Check,
  Handshake,
  Phone,
  MessageCircle,
  ShoppingBag,
  Tag,
  Star,
  Wallet,
  ShieldAlert,
  Trash2,
  Scale,
  X,
  Megaphone,
  Crown,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEPARTMENTS, formatWhatsAppLink, isMainCreatorEmail } from '../data/mockData';
import ResourceCard from '../components/ResourceCard';
import PaymentCheckoutModal from '../components/PaymentCheckoutModal';
import MediationHub from '../components/MediationHub';
import type { AcademicYear, DepartmentCode, PaymentCheckoutRequest, PaymentMethod, ResourceItem } from '../types';

export default function DashboardPage({
  onSelectResource,
}: {
  onSelectResource: (item: ResourceItem) => void;
}) {
  const {
    user,
    isMainCreator,
    publicMetrics,
    leaderboard,
    resources,
    wishlist,
    recentlyViewed,
    transactions,
    negotiations,
    respondNegotiation,
    updateResourceStatus,
    deleteResource,
    confirmHandover,
    rejectHandover,
    confirmReturn,
    chargeDamageFine,
    updateAccountDetails,
    notifications,
    crossDepartmentMatches,
    recommendedForMyDept,
    recommendedAcrossCampus,
    setAuthModalOpen,
    showToast,
  } = useApp();

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const formatCountdown = (ms: number) => {
    const totalMinutes = Math.max(1, Math.floor(Math.abs(ms) / 60000));
    const hrs = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    if (hrs >= 24) {
      const days = Math.floor(hrs / 24);
      const remHrs = hrs % 24;
      return `${days}d ${remHrs}h`;
    }
    return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
  };

  const [params] = useSearchParams();
  const [editingProfile, setEditingProfile] = useState(params.get('edit') === '1');
  const [counterPriceMap, setCounterPriceMap] = useState<Record<string, number>>({});
  const [damageFineInputs, setDamageFineInputs] = useState<Record<string, { amount: number; note: string }>>({});
  const [finePaymentMap, setFinePaymentMap] = useState<Record<string, PaymentMethod>>({});
  const [historyTab, setHistoryTab] = useState<'buying' | 'selling'>('buying');
  const [checkoutRequest, setCheckoutRequest] = useState<PaymentCheckoutRequest | null>(null);
  const [mediationTxId, setMediationTxId] = useState<string | null>(null);
  const [mediationOpen, setMediationOpen] = useState(false);

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    regNo: user?.regNo || '',
    department: (user?.department || 'RAI') as DepartmentCode,
    academicYear: (user?.academicYear || '2nd Year') as AcademicYear,
    semester: user?.semester || 'Sem 4',
    phone: user?.phone || '',
    whatsapp: user?.whatsapp || '',
  });

  useEffect(() => {
    if (params.get('edit') === '1' && user) {
      setProfileForm({
        name: user.name,
        regNo: user.regNo,
        department: user.department,
        academicYear: user.academicYear,
        semester: user.semester,
        phone: user.phone || '',
        whatsapp: user.whatsapp || '',
      });
      setEditingProfile(true);
    }
  }, [params, user]);

  if (!user) {
    return (
      <div className="pt-32 pb-20 max-w-xl mx-auto px-4 text-center">
        <div className="glass-card-strong rounded-3xl p-8 space-y-4">
          <h1 className="text-2xl font-black text-white">Sign In to View Your Student Dashboard</h1>
          <p className="text-sm text-slate-400">
            Access your Buying &amp; Selling history, direct buyer/seller Phone &amp; WhatsApp contacts, wishlist alerts, and Green Points.
          </p>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="px-6 py-3 rounded-xl gradient-btn text-xs font-bold text-white"
          >
            Sign In with @psgitech.ac.in
          </button>
        </div>
      </div>
    );
  }

  const wishlistItems = resources.filter((r) => wishlist.includes(r.id));
  const viewedItems = resources.filter((r) => recentlyViewed.includes(r.id));
  const myUploads = resources.filter(
    (r) => r.sellerId === user.id || r.sellerEmail?.toLowerCase() === user.email.toLowerCase()
  );

  const buyingHistory = transactions.filter(
    (tx) => tx.buyerId === user.id || tx.buyerEmail?.toLowerCase() === user.email.toLowerCase()
  );

  const sellingHistory = transactions.filter(
    (tx) =>
      tx.sellerId === user.id ||
      tx.sellerEmail?.toLowerCase() === user.email.toLowerCase() ||
      myUploads.some((u) => u.id === tx.resourceId)
  );

  // Real member leaderboard from registered campus users
  const leaderboardMembers = (
    leaderboard.length > 0
      ? leaderboard
      : [
          {
            id: user.id,
            name: user.name,
            email: user.email,
            department: user.department,
            greenPoints: user.greenPoints,
            verified: user.verified,
          },
        ]
  )
    .slice()
    .sort((a, b) => b.greenPoints - a.greenPoints);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await updateAccountDetails(user.email, profileForm);
    if (ok) {
      setEditingProfile(false);
    }
  };

  return (
    <div className="pt-28 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
      {/* Top Profile & Green Points Card */}
      <div className="glass-card-strong rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl gradient-btn flex items-center justify-center text-2xl font-black text-white shrink-0">
            {user.name[0]}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black text-white">{user.name}</h1>
              {isMainCreatorEmail(user.email) && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-amber-500/20 border-amber-400/40 text-amber-200 inline-flex items-center gap-1">
                  <Crown className="w-3 h-3 text-amber-300" /> Main Creator
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setProfileForm({
                    name: user.name,
                    regNo: user.regNo,
                    department: user.department,
                    academicYear: user.academicYear,
                    semester: user.semester,
                    phone: user.phone || '',
                    whatsapp: user.whatsapp || '',
                  });
                  setEditingProfile(!editingProfile);
                }}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-purple-500/30 text-purple-200"
                title="Edit Profile & Contact Numbers"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-purple-300 mt-0.5">
              PSG iTech ({user.email}) · {user.department} · {user.academicYear} ({user.semester}) · Reg: {user.regNo}
            </p>
            <p className="text-xs text-teal-300 mt-1 flex flex-wrap gap-3 font-mono-num">
              <span className="inline-flex items-center gap-1">
                <Phone className="w-3 h-3" /> Ph: {user.phone || 'Not set'}
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <MessageCircle className="w-3 h-3" /> WA: {user.whatsapp || user.phone || 'Not set'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 font-mono-num">
          <div className="px-4 py-2.5 rounded-2xl bg-teal-500/15 border border-teal-400/30">
            <p className="text-[11px] text-teal-200 font-sans">Green Points</p>
            <p className="text-xl font-black text-white flex items-center gap-1">
              <Award className="w-4 h-4 text-teal-300" /> {user.greenPoints} GP
            </p>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-purple-500/15 border border-purple-400/30">
            <p className="text-[11px] text-purple-200 font-sans">Bought / Rented</p>
            <p className="text-xl font-black text-white">{buyingHistory.length}</p>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-pink-500/15 border border-pink-400/30">
            <p className="text-[11px] text-pink-200 font-sans">Listed / Sold</p>
            <p className="text-xl font-black text-white">{myUploads.length + sellingHistory.length}</p>
          </div>
        </div>
      </div>

      {editingProfile && (
        <form onSubmit={(e) => void saveProfile(e)} className="glass-card rounded-2xl p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input
            required
            value={profileForm.name}
            onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
            className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-white"
            placeholder="Full Name"
          />
          <input
            required
            value={profileForm.regNo}
            onChange={(e) => setProfileForm({ ...profileForm, regNo: e.target.value })}
            className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-white font-mono-num"
            placeholder="Reg. No (e.g. 7155...)"
          />
          <select
            value={profileForm.department}
            onChange={(e) => setProfileForm({ ...profileForm, department: e.target.value as DepartmentCode })}
            className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-white"
          >
            {DEPARTMENTS.map((d) => <option key={d.code} value={d.code}>{d.code} — {d.name}</option>)}
          </select>
          <select
            value={profileForm.academicYear}
            onChange={(e) => setProfileForm({ ...profileForm, academicYear: e.target.value as AcademicYear })}
            className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-white"
          >
            {(['1st Year', '2nd Year', '3rd Year', '4th Year'] as AcademicYear[]).map((y) => <option key={y}>{y}</option>)}
          </select>
          <select
            value={profileForm.semester}
            onChange={(e) => setProfileForm({ ...profileForm, semester: e.target.value })}
            className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-white"
          >
            {['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6', 'Sem 7', 'Sem 8'].map((s) => <option key={s}>{s}</option>)}
          </select>
          <input
            type="tel"
            required
            value={profileForm.phone}
            onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
            className="px-3 py-2 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white font-mono-num"
            placeholder="Phone Number"
          />
          <input
            type="tel"
            required
            value={profileForm.whatsapp}
            onChange={(e) => setProfileForm({ ...profileForm, whatsapp: e.target.value })}
            className="px-3 py-2 rounded-xl bg-[#0A081C] border border-teal-400/25 text-white font-mono-num"
            placeholder="WhatsApp Number"
          />
          <button type="submit" className="px-4 py-2 rounded-xl gradient-btn text-white font-bold flex items-center justify-center gap-1">
            <Check className="w-4 h-4" /> Save
          </button>
        </form>
      )}

      {/* Announcement: Online Payment Coming Soon */}
      <section className="glass-card rounded-3xl p-5 sm:p-6 border border-amber-400/35 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-300 shrink-0">
            <Megaphone className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-extrabold text-white">
              Online Payment is Coming Soon!
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Online payments are currently disabled across RE:SOURCE. Buyers and sellers settle every order directly via{' '}
              <strong className="text-teal-300">Cash on Campus Handover</strong> or{' '}
              <strong className="text-teal-300">Mutual Deal (Settle with Owner)</strong> using your verified Phone &amp; WhatsApp.
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-bold border bg-amber-500/20 border-amber-400/40 text-amber-200 shrink-0">
          Coming Soon
        </span>
      </section>

      {/* Live Campus Pulse (Online Now · Total Registered · Signed In Today) */}
      <section className="glass-card rounded-3xl p-5 border border-teal-400/25 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
          <div className="p-3 rounded-2xl bg-[#0A081C] border border-white/10">
            <p className="text-2xl font-black text-teal-300 font-mono-num">
              {publicMetrics.onlineNowUsers ?? publicMetrics.activeLoggedInUsers}
            </p>
            <p className="text-xs font-semibold text-white mt-0.5">Online Now</p>
            <p className="text-[10px] text-slate-400">Active within 90s (unique users)</p>
          </div>
          <div className="p-3 rounded-2xl bg-[#0A081C] border border-white/10">
            <p className="text-2xl font-black text-purple-300 font-mono-num">
              {publicMetrics.totalRegisteredUsers}
            </p>
            <p className="text-xs font-semibold text-white mt-0.5">Total Registered Users</p>
            <p className="text-[10px] text-slate-400">@psgitech.ac.in members</p>
          </div>
          <div className="p-3 rounded-2xl bg-[#0A081C] border border-white/10">
            <p className="text-2xl font-black text-cyan-300 font-mono-num">
              {publicMetrics.signedInTodayUsers ?? 0}
            </p>
            <p className="text-xs font-semibold text-white mt-0.5">Signed In Today</p>
            <p className="text-[10px] text-slate-400">Refreshes every 10s</p>
          </div>
        </div>
        {isMainCreator && publicMetrics.onlineUsers && publicMetrics.onlineUsers.length > 0 && (
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-amber-300 font-bold">Main Creator · Who&apos;s Online:</span>
            {publicMetrics.onlineUsers.map((u) => (
              <span
                key={u.email}
                className="px-2.5 py-0.5 rounded-full bg-teal-500/15 border border-teal-400/35 text-teal-200 font-medium"
              >
                {u.name} ({u.department})
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Buying & Selling History for Every User */}
      <section className="glass-card-strong rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-white flex items-center gap-2">
              <History className="w-5 h-5 text-teal-300" /> My Buying &amp; Selling History
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Track every purchase, rental, sale, payment verification status, and settle return damage fines mutually.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMediationTxId(null);
                setMediationOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/35 text-xs font-bold text-teal-200 flex items-center gap-1.5"
            >
              <Scale className="w-3.5 h-3.5" /> Open Mediation Hub
            </button>
            <div className="flex gap-2 bg-white/5 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setHistoryTab('buying')}
                className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  historyTab === 'buying' ? 'gradient-btn text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" /> Buying History ({buyingHistory.length})
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab('selling')}
                className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  historyTab === 'selling' ? 'gradient-btn text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Tag className="w-3.5 h-3.5" /> Selling History ({myUploads.length + sellingHistory.length})
              </button>
            </div>
          </div>
        </div>

        {historyTab === 'buying' ? (
          buyingHistory.length === 0 ? (
            <p className="text-xs text-slate-400">
              You haven&apos;t bought, rented, or requested any resources yet. Explore the Marketplace!
            </p>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {buyingHistory.map((tx) => {
                const matchedItem = resources.find((r) => r.id === tx.resourceId);
                return (
                  <div key={tx.id} className="p-4 rounded-2xl bg-[#0A081C] border border-purple-500/20 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/25 text-purple-200 font-bold">
                          {tx.type}
                        </span>
                        <h3 className="font-bold text-white text-sm mt-1">{tx.resourceName}</h3>
                        <p className="text-slate-400 mt-0.5">
                          {tx.type === 'Rent' ? 'Owner' : 'Seller'}:{' '}
                          <strong className="text-slate-200">{tx.sellerName || tx.counterpartName}</strong> ({tx.fromDept}) · {tx.date}
                          {tx.type === 'Rent' && tx.rentalDays ? ` · ${tx.rentalDays} Day(s)` : ''}
                        </p>
                        {tx.type === 'Rent' && tx.handoverStatus === 'Rented' && tx.rentalDueAtMs && (
                          <div className="mt-1.5">
                            {(() => {
                              const rem = tx.rentalDueAtMs - nowMs;
                              const isOverdue = rem <= 0;
                              const isUrgent = !isOverdue && rem <= 24 * 60 * 60 * 1000;
                              const dueFormatted = new Date(tx.rentalDueAtMs).toLocaleString('en-IN', {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              });
                              return (
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono-num font-bold ${
                                    isOverdue
                                      ? 'bg-rose-500/20 border-rose-400/45 text-rose-200'
                                      : isUrgent
                                      ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                                      : 'bg-cyan-500/15 border-cyan-400/35 text-cyan-200'
                                  }`}
                                >
                                  Due: {dueFormatted} ·{' '}
                                  {isOverdue ? `OVERDUE by ${formatCountdown(rem)}` : `${formatCountdown(rem)} left`}
                                </span>
                              );
                            })()}
                          </div>
                        )}
                        {tx.type === 'Rent' && tx.handoverStatus === 'Pending Handover' && (
                          <p className="text-[11px] text-amber-300 mt-1">
                            Reserved / Pending handover ({tx.rentalDays || 7} day(s) starts when seller confirms handover).
                          </p>
                        )}
                        {tx.note && (
                          <p className="text-[11px] text-amber-200/90 mt-0.5">
                            Mutual Terms: &ldquo;{tx.note}&rdquo;
                          </p>
                        )}
                        {tx.paymentMethod && (
                          <p className="text-[11px] text-teal-300 mt-1 flex flex-wrap items-center gap-1 font-mono-num">
                            <Wallet className="w-3 h-3" /> {tx.paymentMethod}
                            {tx.paymentReference ? ` · ${tx.paymentReference}` : ''}
                            {tx.paymentStatus ? ` · [${tx.paymentStatus}]` : ''}
                            {tx.settlementStatus ? ` · Settlement: ${tx.settlementStatus}` : ''}
                          </p>
                        )}
                      </div>
                      <div className="text-right font-mono-num shrink-0">
                        <span className="text-sm font-black text-teal-300">
                          {tx.amount > 0 ? `₹${tx.amount.toLocaleString('en-IN')}` : 'FREE'}
                        </span>
                        <p className="text-[11px] text-amber-200 font-sans mt-0.5">
                          {tx.handoverStatus === 'Pending Handover' ? 'Reserved / Pending handover' : tx.status}
                        </p>
                      </div>
                    </div>

                    {/* Seller Phone & WhatsApp + Mediation Hub */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {tx.sellerPhone && (
                        <a
                          href={`tel:${tx.sellerPhone.replace(/\s+/g, '')}`}
                          className="px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 text-purple-100 font-mono-num flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3" /> Call Seller: {tx.sellerPhone}
                        </a>
                      )}
                      {(tx.sellerWhatsapp || tx.sellerPhone) && (
                        <a
                          href={formatWhatsAppLink(
                            tx.sellerWhatsapp || tx.sellerPhone,
                            `Hi ${tx.sellerName || tx.counterpartName}, regarding "${tx.resourceName}" on RE:SOURCE.`
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 font-mono-num flex items-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3" /> WhatsApp Seller
                        </a>
                      )}
                      {(tx.type === 'Rent' || tx.type === 'Borrow') && (
                        <button
                          type="button"
                          onClick={() => {
                            setMediationTxId(tx.id);
                            setMediationOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 text-teal-200 font-bold flex items-center gap-1"
                        >
                          <Scale className="w-3 h-3" /> Mediation Hub
                        </button>
                      )}
                      {matchedItem && (
                        <button
                          type="button"
                          onClick={() => onSelectResource(matchedItem)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold flex items-center gap-1 ml-auto"
                        >
                          <Star className="w-3 h-3 fill-amber-300" /> Rate &amp; Review
                        </button>
                      )}
                    </div>

                    {tx.aiReturnCheck && (
                      <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-[11px] text-cyan-100">
                        <strong>AI Return Check:</strong> {tx.aiReturnCheck.verdict} ({tx.aiReturnCheck.similarityScore}% match) — {tx.aiReturnCheck.summary}
                      </div>
                    )}

                    {(tx.type === 'Rent' || tx.type === 'Borrow') && tx.damageFineStatus === 'Fine Charged' && (
                      <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 space-y-2">
                        <p className="font-bold text-rose-200 flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4 shrink-0" />
                          Damage Fine Due to Owner: ₹{tx.damageFineAmount}
                        </p>
                        <p className="text-slate-200">
                          Damage on Return: {tx.damageNote}. Buyer &amp; seller must contact each other directly and settle mutually — do not complain to the website or website creators.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <select
                            value={finePaymentMap[tx.id] || 'Mutual Deal (Settle with Owner)'}
                            onChange={(e) =>
                              setFinePaymentMap({ ...finePaymentMap, [tx.id]: e.target.value as PaymentMethod })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-[#0A081C] border border-white/15 text-white text-xs"
                          >
                            {(['Mutual Deal (Settle with Owner)', 'Cash on Campus Handover'] as PaymentMethod[]).map(
                              (m) => (
                                <option key={m}>{m}</option>
                              )
                            )}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setCheckoutRequest({
                                actionType: 'Fine',
                                resourceId: tx.resourceId,
                                resourceName: `Damage Settlement: ${tx.resourceName}`,
                                sellerName: tx.sellerName || tx.counterpartName,
                                sellerEmail: tx.sellerEmail,
                                sellerDepartment: tx.fromDept,
                                amountInr: tx.damageFineAmount || 0,
                                paymentMethod: finePaymentMap[tx.id] || 'Mutual Deal (Settle with Owner)',
                                fineTxId: tx.id,
                              })
                            }
                            className="px-3.5 py-1.5 rounded-lg gradient-btn text-white font-bold"
                          >
                            Confirm Fine ₹{tx.damageFineAmount} Settlement
                          </button>
                        </div>
                      </div>
                    )}

                    {(tx.type === 'Rent' || tx.type === 'Borrow') && tx.damageFineStatus === 'Paid by Buyer' && (
                      <p className="text-[11px] text-teal-300 font-mono-num">
                        Damage Fine Paid: ₹{tx.damageFineAmount} via {tx.damageFinePaymentMethod}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="space-y-4">
            {myUploads.length === 0 && sellingHistory.length === 0 ? (
              <p className="text-xs text-slate-400">
                You haven&apos;t listed or sold any resources yet.{' '}
                <Link to="/upload" className="text-teal-300 underline">List a resource now →</Link>
              </p>
            ) : (
              <>
                {sellingHistory.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-teal-300">
                      Buyer Orders &amp; Handover Requests ({sellingHistory.length})
                    </p>
                    <div className="grid md:grid-cols-2 gap-3">
                      {sellingHistory.map((tx) => {
                        const isSellerForTx =
                          tx.sellerId === user.id ||
                          (Boolean(tx.sellerEmail) && tx.sellerEmail!.toLowerCase() === user.email.toLowerCase());
                        const isPendingHandover =
                          (tx.type === 'Purchase' || tx.type === 'Rent') && tx.handoverStatus === 'Pending Handover';
                        const isActiveRented =
                          tx.type === 'Rent' &&
                          (tx.handoverStatus === 'Rented' ||
                            (!tx.handoverStatus && tx.borrowStatus !== 'Returned'));
                        const isBorrowActive = tx.type === 'Borrow' && tx.borrowStatus !== 'Returned';

                        return (
                          <div key={tx.id} className="p-4 rounded-2xl bg-[#0A081C] border border-teal-500/25 space-y-2 text-xs">
                            <div className="flex justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="font-bold text-white text-sm">{tx.resourceName}</p>
                                  <span
                                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                      isPendingHandover
                                        ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                                        : tx.handoverStatus === 'Rented'
                                        ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                                        : tx.handoverStatus === 'Completed'
                                        ? 'bg-rose-500/25 text-rose-200'
                                        : tx.handoverStatus === 'Cancelled'
                                        ? 'bg-slate-600/40 text-slate-300'
                                        : 'bg-teal-500/20 text-teal-200'
                                    }`}
                                  >
                                    {isPendingHandover
                                      ? 'Reserved / Pending handover'
                                      : tx.handoverStatus || tx.status}
                                  </span>
                                </div>
                                <p className="text-slate-400 mt-0.5">
                                  Buyer: <strong className="text-slate-200">{tx.buyerName || 'PSG iTech Student'}</strong> ({tx.toDept}) · {tx.date}
                                  {tx.type === 'Rent' && tx.rentalDays ? ` · ${tx.rentalDays} Day(s)` : ''}
                                  {tx.type === 'Rent' && tx.rentalDueAtMs
                                    ? ` · Due: ${new Date(tx.rentalDueAtMs).toLocaleString('en-IN', {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                      })}`
                                    : tx.type === 'Rent' && tx.returnDate
                                    ? ` · Est. Return: ${tx.returnDate}`
                                    : ''}
                                </p>
                                {tx.buyerEmail && <p className="text-[11px] text-purple-300">{tx.buyerEmail}</p>}
                                {tx.note && (
                                  <p className="text-[11px] text-amber-200/90 mt-0.5">
                                    Mutual Terms: &ldquo;{tx.note}&rdquo;
                                  </p>
                                )}
                                {tx.paymentMethod && (
                                  <p className="text-[11px] text-teal-300 mt-0.5 font-mono-num">
                                    {tx.paymentMethod} {tx.paymentReference ? `(${tx.paymentReference})` : ''}
                                    {tx.paymentStatus ? ` · [${tx.paymentStatus}]` : ''}
                                    {tx.settlementStatus ? ` · Settlement: ${tx.settlementStatus}` : ''}
                                  </p>
                                )}
                              </div>
                              <span className="font-mono-num font-black text-teal-300 shrink-0">
                                {tx.amount > 0 ? `₹${tx.amount}` : 'FREE'}
                              </span>
                            </div>

                            <div className="flex flex-wrap gap-2 pt-1">
                              {tx.buyerPhone && (
                                <a
                                  href={`tel:${tx.buyerPhone.replace(/\s+/g, '')}`}
                                  className="px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 text-purple-100 font-mono-num flex items-center gap-1"
                                >
                                  <Phone className="w-3 h-3" /> Call Buyer: {tx.buyerPhone}
                                </a>
                              )}
                              {(tx.buyerWhatsapp || tx.buyerPhone) && (
                                <a
                                  href={formatWhatsAppLink(
                                    tx.buyerWhatsapp || tx.buyerPhone,
                                    `Hi ${tx.buyerName || 'Student'}, regarding your RE:SOURCE order for "${tx.resourceName}".`
                                  )}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 font-mono-num flex items-center gap-1"
                                >
                                  <MessageCircle className="w-3 h-3" /> WhatsApp Buyer
                                </a>
                              )}
                              {(tx.type === 'Rent' || tx.type === 'Borrow') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMediationTxId(tx.id);
                                    setMediationOpen(true);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 text-teal-200 font-bold flex items-center gap-1"
                                >
                                  <Scale className="w-3 h-3" /> Mediation Hub
                                </button>
                              )}

                              {isSellerForTx && isPendingHandover && (
                                <div className="flex flex-wrap gap-2 ml-auto">
                                  <button
                                    type="button"
                                    onClick={() => void confirmHandover(tx.id)}
                                    className="px-3 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold"
                                  >
                                    {tx.type === 'Purchase'
                                      ? 'Confirm handover & mark as Sold'
                                      : 'Confirm Handover (Start Rental)'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void rejectHandover(tx.id)}
                                    className="px-3 py-1.5 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-rose-200 font-bold"
                                  >
                                    Reject / Cancel
                                  </button>
                                </div>
                              )}

                              {isSellerForTx && !isPendingHandover && (isActiveRented || isBorrowActive) && (
                                <button
                                  type="button"
                                  onClick={() => void confirmReturn(tx.id)}
                                  className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold ml-auto"
                                >
                                  Confirm return
                                </button>
                              )}
                            </div>

                          {tx.aiReturnCheck && (
                            <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-[11px] text-cyan-100">
                              <strong>AI Return Check:</strong> {tx.aiReturnCheck.verdict} ({tx.aiReturnCheck.similarityScore}% match) — {tx.aiReturnCheck.summary}
                            </div>
                          )}

                          {(tx.type === 'Rent' || tx.type === 'Borrow') && (
                            <div className="pt-2 border-t border-white/10 space-y-2">
                              <p className="text-[11px] text-slate-400">
                                Contact the buyer directly or open Mediation Hub to settle return fines mutually — do not complain to the website or website creators.
                              </p>
                              {tx.damageFineStatus === 'Paid by Buyer' ? (
                                <p className="text-teal-300 font-semibold font-mono-num">
                                  Damage Fine Paid by Buyer to Owner: ₹{tx.damageFineAmount} via {tx.damageFinePaymentMethod}
                                </p>
                              ) : tx.damageFineStatus === 'Fine Charged' ? (
                                <p className="text-amber-300 font-semibold font-mono-num">
                                  Return Damage Fine Charged: ₹{tx.damageFineAmount} ({tx.damageNote}) — Awaiting buyer payment to owner
                                </p>
                              ) : (
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="number"
                                    min={1}
                                    value={damageFineInputs[tx.id]?.amount ?? 300}
                                    onChange={(e) =>
                                      setDamageFineInputs({
                                        ...damageFineInputs,
                                        [tx.id]: {
                                          amount: Number(e.target.value),
                                          note: damageFineInputs[tx.id]?.note || '',
                                        },
                                      })
                                    }
                                    className="w-20 px-2 py-1 rounded-lg bg-white/5 border border-amber-400/30 text-white font-mono-num"
                                    placeholder="Fine ₹"
                                  />
                                  <input
                                    value={damageFineInputs[tx.id]?.note || ''}
                                    onChange={(e) =>
                                      setDamageFineInputs({
                                        ...damageFineInputs,
                                        [tx.id]: {
                                          amount: damageFineInputs[tx.id]?.amount ?? 300,
                                          note: e.target.value,
                                        },
                                      })
                                    }
                                    className="flex-1 min-w-[140px] px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-white"
                                    placeholder="Describe damage found on return to owner..."
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void chargeDamageFine(
                                        tx.id,
                                        damageFineInputs[tx.id]?.amount ?? 300,
                                        damageFineInputs[tx.id]?.note || ''
                                      )
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 text-amber-200 font-bold"
                                  >
                                    Report Return Damage Fine
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {myUploads.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-purple-300">
                      My Listed Products ({myUploads.length})
                    </p>
                    <div className="grid md:grid-cols-2 gap-3">
                      {myUploads.map((up) => (
                        <div key={up.id} className="p-4 rounded-2xl bg-[#0A081C] border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div>
                            <p className="font-bold text-white text-sm">{up.name}</p>
                            <p className="text-slate-400 font-mono-num mt-0.5">
                              {up.action} · {up.price === 0 ? 'FREE' : `₹${up.price}`} ·{' '}
                              <span
                                className={
                                  up.status === 'Sold'
                                    ? 'text-rose-400 font-bold'
                                    : up.status === 'Reserved'
                                    ? 'text-amber-300 font-bold'
                                    : up.status === 'Rented'
                                    ? 'text-cyan-300 font-bold'
                                    : 'text-teal-300'
                                }
                              >
                                {up.status === 'Reserved' ? 'Reserved / Pending handover' : up.status}
                              </span>
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Link
                              to={`/upload?edit=${encodeURIComponent(up.id)}`}
                              className="px-2.5 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 text-purple-200 font-bold flex items-center gap-1"
                            >
                              <Pencil className="w-3 h-3" /> Edit
                            </Link>
                            {up.status === 'Reserved' || up.status === 'Rented' ? (
                              <span className="px-2.5 py-1.5 rounded-lg bg-white/5 text-slate-300 font-semibold">
                                Use Order Controls Above
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void updateResourceStatus(up.id, up.status === 'Sold' ? 'Available' : 'Sold')}
                                className={`px-3 py-1.5 rounded-lg font-bold ${
                                  up.status === 'Sold'
                                    ? 'bg-amber-500/20 text-amber-200'
                                    : 'bg-rose-500/20 text-rose-200'
                                }`}
                              >
                                {up.status === 'Sold' ? 'Relist' : 'Mark Sold'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void deleteResource(up.id)}
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/25 text-rose-300"
                              title="Delete listing"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* Buyer-Seller Price Negotiations */}
      <section className="glass-card rounded-3xl p-6 border border-amber-400/25 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-amber-300 flex items-center gap-2">
            <Handshake className="w-5 h-5" /> Price Negotiations &amp; Agreed Price Checkouts ({negotiations.length})
          </h2>
          <span className="text-xs text-slate-400">
            Private to Buyer &amp; Seller · Multi-round offers &amp; agreed-price checkout
          </span>
        </div>
        {negotiations.length === 0 ? (
          <p className="text-xs text-slate-400">
            No active negotiation offers yet. Open any Buy or Rent listing to propose a price to the seller.
          </p>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {negotiations.map((n) => {
              const isBuyer =
                n.buyerId === user.id || n.buyerEmail?.toLowerCase() === user.email.toLowerCase();
              const isSeller =
                n.sellerId === user.id || n.sellerEmail?.toLowerCase() === user.email.toLowerCase();
              const matchedRes = resources.find((r) => r.id === n.resourceId);

              const canSellerRespond = isSeller && n.status === 'Pending' && !n.purchasedTxId;
              const canBuyerRespond = isBuyer && n.status === 'Countered' && !n.purchasedTxId;
              const canBuyerCheckout =
                isBuyer && n.status === 'Accepted' && Boolean(n.agreedPrice) && !n.purchasedTxId;

              return (
                <div key={n.id} className="p-4 rounded-2xl bg-[#0A081C] border border-white/10 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-white text-sm">{n.resourceName}</p>
                      <p className="text-slate-400 mt-0.5">
                        Buyer: <strong className="text-slate-200">{n.buyerName}</strong> ({n.buyerDept}) ↔ Seller:{' '}
                        <strong className="text-slate-200">{n.sellerName}</strong> ({n.sellerDept})
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold shrink-0 ${
                        n.status === 'Accepted'
                          ? 'bg-teal-500/20 text-teal-300'
                          : n.status === 'Declined'
                          ? 'bg-rose-500/20 text-rose-300'
                          : n.status === 'Countered'
                          ? 'bg-purple-500/20 text-purple-200'
                          : 'bg-amber-500/20 text-amber-200'
                      }`}
                    >
                      {n.purchasedTxId ? 'Purchased' : n.status}
                    </span>
                  </div>
                  <p className="text-slate-300 italic">&ldquo;{n.message}&rdquo;</p>
                  <div className="flex flex-wrap items-center gap-3 font-mono-num text-[11px]">
                    <span className="text-slate-400">Original: ₹{n.listedPrice}</span>
                    <span className="text-amber-300 font-bold">Buyer Offer: ₹{n.offeredPrice}</span>
                    {n.counterPrice && <span className="text-purple-300 font-bold">Seller Counter: ₹{n.counterPrice}</span>}
                    {n.agreedPrice && <span className="text-teal-300 font-bold">Agreed Price: ₹{n.agreedPrice}</span>}
                  </div>

                  {/* Full Negotiation History */}
                  {n.history && n.history.length > 0 && (
                    <div className="space-y-1 max-h-28 overflow-y-auto p-2 rounded-xl bg-white/5 border border-white/10">
                      {n.history.map((h) => (
                        <div key={h.id} className="flex justify-between gap-2 text-[11px] text-slate-300">
                          <span>
                            <strong className="text-white">{h.actorName}</strong> ({h.actorRole}): {h.action}
                            {h.price !== undefined ? ` ₹${h.price}` : ''}
                            {h.message ? ` — "${h.message}"` : ''}
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono-num shrink-0">{h.timestamp}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Mutual Contact Buttons */}
                  <div className="flex flex-wrap gap-2 text-[11px] font-mono-num">
                    {n.buyerPhone && (
                      <a
                        href={`tel:${n.buyerPhone.replace(/\s+/g, '')}`}
                        className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-purple-500/25 text-purple-200 inline-flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3" /> Buyer: {n.buyerPhone}
                      </a>
                    )}
                    {(n.buyerWhatsapp || n.buyerPhone) && (
                      <a
                        href={formatWhatsAppLink(n.buyerWhatsapp || n.buyerPhone)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-200 inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3 h-3" /> Buyer WA
                      </a>
                    )}
                    {n.sellerPhone && (
                      <a
                        href={`tel:${n.sellerPhone.replace(/\s+/g, '')}`}
                        className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-cyan-500/25 text-cyan-200 inline-flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3" /> Seller: {n.sellerPhone}
                      </a>
                    )}
                    {(n.sellerWhatsapp || n.sellerPhone) && (
                      <a
                        href={formatWhatsAppLink(n.sellerWhatsapp || n.sellerPhone)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-200 inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3 h-3" /> Seller WA
                      </a>
                    )}
                  </div>

                  {/* Role-aware Action Controls */}
                  {(canSellerRespond || canBuyerRespond) && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void respondNegotiation(n.id, 'Accepted')}
                        className="px-3 py-1.5 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 text-teal-200 font-bold"
                      >
                        {canBuyerRespond ? `Accept Counter ₹${n.counterPrice}` : `Accept Offer ₹${n.offeredPrice}`}
                      </button>
                      <input
                        type="number"
                        min={1}
                        placeholder={canBuyerRespond ? 'New offer ₹' : 'Counter ₹'}
                        value={counterPriceMap[n.id] ?? ''}
                        onChange={(e) =>
                          setCounterPriceMap({ ...counterPriceMap, [n.id]: Number(e.target.value) })
                        }
                        className="w-24 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/15 text-white font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val =
                            counterPriceMap[n.id] || Math.round((n.listedPrice + n.offeredPrice) / 2);
                          if (!val || val <= 0) {
                            showToast('Enter a positive price in ₹.', 'error');
                            return;
                          }
                          void respondNegotiation(n.id, 'Countered', val);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-purple-500/25 hover:bg-purple-500/40 text-purple-100 font-bold"
                      >
                        {canBuyerRespond ? 'Counter Back' : 'Counter-Offer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void respondNegotiation(n.id, 'Declined')}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-bold"
                      >
                        Decline
                      </button>
                    </div>
                  )}

                  {canBuyerCheckout && (
                    <button
                      type="button"
                      onClick={() =>
                        setCheckoutRequest({
                          actionType: matchedRes?.action === 'Rent' ? 'Rent' : 'Purchase',
                          resourceId: n.resourceId,
                          resourceName: n.resourceName,
                          sellerName: n.sellerName,
                          sellerEmail: n.sellerEmail,
                          sellerDepartment: n.sellerDept,
                          listedPriceInr: n.listedPrice,
                          amountInr: n.agreedPrice!,
                          paymentMethod:
                            matchedRes?.action === 'Rent' ? 'Mutual Deal (Settle with Owner)' : 'Cash on Campus Handover',
                          negotiationId: n.id,
                          buyerPhone: user.phone || n.buyerPhone || '',
                          buyerWhatsapp: user.whatsapp || n.buyerWhatsapp || user.phone || '',
                        })
                      }
                      className="w-full py-2.5 rounded-xl gradient-btn text-white font-bold"
                    >
                      Buy Now at Agreed Price ₹{n.agreedPrice!.toLocaleString('en-IN')}
                    </button>
                  )}

                  {n.purchasedTxId && (
                    <p className="text-[11px] text-teal-300 font-semibold">
                      Purchased at agreed price ₹{n.agreedPrice} (Tx: {n.purchasedTxId})
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Cross-Department Auto-Matches */}
      {crossDepartmentMatches.length > 0 && (
        <section className="glass-card rounded-3xl p-6 border border-teal-400/30">
          <h2 className="text-lg font-extrabold text-teal-300 flex items-center gap-2 mb-3">
            <Zap className="w-5 h-5" /> Smart Cross-Department Matches ({crossDepartmentMatches.length})
          </h2>
          <div className="grid md:grid-cols-2 gap-3">
            {crossDepartmentMatches.map((m) => (
              <button
                type="button"
                key={m.id}
                onClick={() => onSelectResource(m.resource)}
                className="text-left p-3.5 rounded-2xl bg-[#0A081C] border border-teal-500/25 hover:border-teal-400 text-xs text-slate-200 transition"
              >
                <span className="text-teal-300 font-bold">Match Detected: </span>
                {m.summary}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Dual Smart Recommendation Systems */}
      <section className="space-y-8">
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-purple-300" /> 1. Recommended for My Department ({user.department})
            </h2>
            <Link to={`/departments/${encodeURIComponent(user.department)}`} className="text-xs text-purple-300 hover:underline">
              Open {user.department} Hub →
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(recommendedForMyDept.length > 0 ? recommendedForMyDept : resources.slice(0, 4)).map((item) => (
              <ResourceCard key={item.id} item={item} onSelect={onSelectResource} />
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-teal-300" /> 2. Recommended Across All Departments
            </h2>
            <Link to="/marketplace" className="text-xs text-teal-300 hover:underline">
              Browse All 10 Departments →
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {recommendedAcrossCampus.map((item) => (
              <ResourceCard key={item.id} item={item} onSelect={onSelectResource} />
            ))}
          </div>
        </div>
      </section>

      {/* Wishlist, Recently Viewed & Real Member Leaderboard */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="glass-card rounded-2xl p-5">
          <h3 className="font-bold text-white flex items-center gap-2 mb-3">
            <Heart className="w-4 h-4 text-pink-400" /> Wishlist ({wishlistItems.length})
          </h3>
          <div className="space-y-2">
            {wishlistItems.length === 0 ? (
              <p className="text-xs text-slate-400">Save resources to track them here.</p>
            ) : (
              wishlistItems.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => onSelectResource(item)}
                  className="w-full text-left p-2.5 rounded-xl bg-white/5 hover:bg-purple-500/15 text-xs flex justify-between items-center"
                >
                  <span className="truncate pr-2 text-white">{item.name}</span>
                  <span className="text-teal-300 font-bold font-mono-num shrink-0">
                    {item.status === 'Sold' ? 'SOLD' : item.price === 0 ? 'FREE' : `₹${item.price}`}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <h3 className="font-bold text-white flex items-center gap-2 mb-3">
            <History className="w-4 h-4 text-cyan-300" /> Recently Viewed ({viewedItems.length})
          </h3>
          <div className="space-y-2">
            {viewedItems.length === 0 ? (
              <p className="text-xs text-slate-400">Viewed items will appear here.</p>
            ) : (
              viewedItems.map((v) => (
                <button
                  type="button"
                  key={v.id}
                  onClick={() => onSelectResource(v)}
                  className="w-full text-left p-2.5 rounded-xl bg-white/5 hover:bg-purple-500/15 text-xs flex justify-between items-center"
                >
                  <span className="truncate pr-2 text-purple-100">{v.name}</span>
                  <span className="text-slate-400 font-mono-num shrink-0">{v.department}</span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <h3 className="font-bold text-white flex items-center gap-2 mb-3">
            <Award className="w-4 h-4 text-amber-300" /> Active PSG iTech Green Leaderboard
          </h3>
          <div className="space-y-2 text-xs">
            {leaderboardMembers.map((entry, idx) => {
              const isMe = entry.email.toLowerCase() === user.email.toLowerCase();
              const isEntryMainCreator = isMainCreatorEmail(entry.email);
              return (
                <div key={entry.id} className="flex justify-between items-center gap-2 py-1.5 border-b border-white/5">
                  <span className="text-slate-200 flex flex-wrap items-center gap-1.5">
                    #{idx + 1} {entry.name} {isMe ? '(You)' : ''} ({entry.department})
                    {isEntryMainCreator && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold border bg-amber-500/20 border-amber-400/40 text-amber-200">
                        Main Creator
                      </span>
                    )}
                  </span>
                  <span className="text-teal-300 font-bold font-mono-num shrink-0">{entry.greenPoints} GP</span>
                </div>
              );
            })}
          </div>
          <div className="mt-3 pt-3 border-t border-white/10">
            <p className="text-[11px] text-slate-400">
              Latest Alert: {notifications[0]?.text || 'No recent alerts.'}
            </p>
          </div>
        </div>
      </div>

      {/* Mediation Hub Modal */}
      {mediationOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-5xl relative my-8">
            <button
              type="button"
              onClick={() => setMediationOpen(false)}
              className="absolute top-4 right-4 z-10 p-2 rounded-full bg-black/70 text-white hover:bg-purple-600 transition"
              aria-label="Close Mediation Hub"
            >
              <X className="w-4 h-4" />
            </button>
            <MediationHub
              initialTransactionId={mediationTxId}
              onPayAgreedFine={(req) => {
                setMediationOpen(false);
                setCheckoutRequest(req);
              }}
            />
          </div>
        </div>
      )}

      {/* Checkout Modal for Agreed Negotiations & Return Damage Fines */}
      <PaymentCheckoutModal
        request={checkoutRequest}
        onClose={() => setCheckoutRequest(null)}
        onSuccess={() => setCheckoutRequest(null)}
      />
    </div>
  );
}

