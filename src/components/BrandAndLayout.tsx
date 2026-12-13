import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Heart,
  Bell,
  Menu,
  X,
  RefreshCw,
  LogOut,
  ShieldCheck,
  Sparkles,
  ChevronDown,
  CheckCircle2,
  AlertCircle,
  Lock,
  Mail,
  Eye,
  EyeOff,
  KeyRound,
  Wallet,
  Megaphone,
  Phone,
  ArrowRight,
  Crown,
  UserCheck,
  Award,
  Loader2,
  Activity,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DEPARTMENTS,
  COLLEGE_INFO,
  isPsgCollegeEmail,
  ALL_CREATORS,
  MAIN_CREATOR,
} from '../data/mockData';
import type { AcademicYear, DepartmentCode } from '../types';

export function BrandLogo({ size = 'md', compact = false }: { size?: 'md' | 'lg'; compact?: boolean }) {
  const box = size === 'lg' ? 'w-11 h-11' : compact ? 'w-7 h-7 sm:w-9 sm:h-9' : 'w-9 h-9';
  return (
    <div className="flex items-center gap-1.5 sm:gap-3 group select-none shrink-0 min-w-0">
      <div className={`relative ${box} rounded-xl gradient-btn flex items-center justify-center shadow-lg shrink-0`}>
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 18, ease: 'linear' }}
          className="absolute inset-0 rounded-xl border border-white/25"
        />
        <RefreshCw className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-white group-hover:rotate-180 transition-transform duration-500" />
      </div>
      <div className="min-w-0">
        <div
          className={`flex items-center font-display font-extrabold tracking-tight leading-none whitespace-nowrap ${
            compact ? 'text-sm sm:text-xl' : 'text-xl'
          }`}
        >
          <span className="text-white">RE:</span>
          <span className="gradient-text">SOURCE</span>
        </div>
        <p
          className={`text-[10px] tracking-[0.12em] uppercase text-teal-300/90 mt-0.5 whitespace-nowrap ${
            compact ? 'hidden sm:block xl:hidden 2xl:block' : ''
          }`}
        >
          {compact ? `${COLLEGE_INFO.shortName} · Campus Reuse` : `${COLLEGE_INFO.shortName} · Reuse. Reconnect. Restart.`}
        </p>
      </div>
    </div>
  );
}

export function Navbar() {
  const {
    user,
    isMainCreator,
    wishlist,
    notifications,
    transactions,
    announcement,
    setAuthModalOpen,
    logoutUser,
    markNotificationsRead,
    recordSearchLog,
  } = useApp();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [deptDropdown, setDeptDropdown] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setDeptDropdown(false);
    setNotifOpen(false);
    setAccountOpen(false);
  }, [location.pathname]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSearch.trim()) return;
    recordSearchLog(quickSearch.trim(), 'All', 'All');
    navigate(`/marketplace?q=${encodeURIComponent(quickSearch.trim())}`);
    setQuickSearch('');
  };

  const unreadCount = notifications.filter((n) => n.unread).length;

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

  // Strictly ONLY shown to the signed-in buyer whose active rental is <= 24h away or overdue
  const buyerRentalAlerts = user
    ? transactions.filter(
        (tx) =>
          tx.buyerEmail?.toLowerCase() === user.email.toLowerCase() &&
          tx.type === 'Rent' &&
          tx.handoverStatus === 'Rented' &&
          typeof tx.rentalDueAtMs === 'number' &&
          tx.rentalDueAtMs - nowMs <= 24 * 60 * 60 * 1000
      )
    : [];

  const navItems = [
    { label: 'Home', to: '/' },
    { label: 'Marketplace', to: '/marketplace' },
    { label: 'Sell', to: '/upload?action=Sell' },
    { label: 'Rent & Borrow', to: '/borrow' },
    { label: 'Exchange', to: '/exchange' },
    { label: 'Donate', to: '/donate' },
    { label: '3D Lab', to: '/3d-inspector' },
    { label: 'Security Lab', to: '/network-security' },
    { label: 'Community', to: '/community' },
    { label: 'Impact', to: '/impact' },
  ];

  const displayName = user?.name?.trim() || user?.email?.split('@')[0] || 'Account';

  return (
    <header className="fixed top-0 inset-x-0 z-50">
      {/* Slim Top Announcement Bar */}
      <div className="bg-gradient-to-r from-[#142B45] via-purple-900/95 to-[#16A6A1]/80 text-purple-50 text-xs py-1.5 px-4 text-center border-b border-purple-400/20 backdrop-blur-md">
        <span className="inline-flex items-center gap-2 font-medium truncate max-w-full">
          <Sparkles className="w-3.5 h-3.5 text-teal-300 shrink-0" />
          <span className="truncate">{announcement}</span>
        </span>
      </div>

      {/* Main Sticky Navigation */}
      <nav
        className={`transition-all duration-300 ${
          scrolled
            ? 'bg-[#08071A]/90 backdrop-blur-xl shadow-2xl shadow-purple-950/50 border-b border-purple-500/20'
            : 'bg-[#070615]/45 backdrop-blur-md'
        }`}
      >
        <div className="max-w-[1440px] w-full mx-auto px-2.5 sm:px-5 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
          <Link to="/" aria-label="RE:SOURCE Home" className="min-w-0 shrink">
            <BrandLogo compact />
          </Link>

          {/* Desktop Links */}
          <div className="hidden xl:flex items-center gap-0.5 min-w-0">
            {navItems.map((item) => {
              const itemPath = item.to.split('?')[0];
              const active =
                itemPath === '/' ? location.pathname === '/' : location.pathname.startsWith(itemPath);
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className={`px-2 py-1.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 relative ${
                    active ? 'text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-2 -bottom-0.5 h-0.5 rounded-full bg-gradient-to-r from-purple-400 to-teal-400" />
                  )}
                </Link>
              );
            })}

            {/* Departments Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setDeptDropdown(true)}
              onMouseLeave={() => setDeptDropdown(false)}
            >
              <button
                type="button"
                onClick={() => navigate('/departments')}
                className="px-2 py-1.5 rounded-lg text-[13px] font-medium text-slate-300 hover:text-white flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                Departments <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <AnimatePresence>
                {deptDropdown && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="absolute left-0 mt-1 w-80 glass-card-strong rounded-2xl p-3 grid grid-cols-1 gap-1 shadow-2xl"
                  >
                    <Link
                      to="/departments"
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-teal-300 hover:bg-purple-500/20"
                    >
                      View All 10 PSG iTech Dept Hubs →
                    </Link>
                    <div className="max-h-64 overflow-y-auto space-y-0.5">
                      {DEPARTMENTS.map((d) => (
                        <Link
                          key={d.code}
                          to={`/departments/${encodeURIComponent(d.code)}`}
                          className="flex items-center justify-between px-3 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-purple-500/20"
                        >
                          <span className="truncate pr-2">{d.name}</span>
                          <span className="text-[10px] font-mono-num font-bold text-purple-300">{d.code}</span>
                        </Link>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <form onSubmit={handleQuickSearch} className="hidden 2xl:flex items-center relative">
              <Search className="w-4 h-4 text-purple-300 absolute left-3" />
              <input
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search kits, tools..."
                className="w-32 pl-9 pr-3 py-1.5 rounded-full bg-white/5 border border-purple-400/25 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-purple-400"
              />
            </form>

            <Link
              to="/dashboard?tab=wishlist"
              className="hidden sm:inline-flex relative p-2 rounded-full bg-white/5 hover:bg-purple-500/20 border border-white/10 transition"
              title="Wishlist"
              aria-label="Wishlist"
            >
              <Heart className="w-4 h-4 text-pink-400" />
              {wishlist.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-pink-500 text-[10px] font-bold flex items-center justify-center font-mono-num">
                  {wishlist.length}
                </span>
              )}
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAccountOpen(false);
                  setNotifOpen(!notifOpen);
                  if (!notifOpen) markNotificationsRead();
                }}
                className="relative p-1.5 sm:p-2 rounded-full bg-white/5 hover:bg-purple-500/20 border border-white/10 transition"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4 text-purple-300" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-teal-500 text-slate-950 text-[10px] font-bold flex items-center justify-center font-mono-num">
                    {unreadCount}
                  </span>
                )}
              </button>
              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="fixed sm:absolute right-2 sm:right-0 left-2 sm:left-auto top-24 sm:top-auto sm:mt-2 w-auto sm:w-80 glass-card-strong rounded-2xl p-4 shadow-2xl z-50"
                  >
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-bold text-purple-200">PSG iTech Alerts &amp; Offers</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-slate-400 hover:text-white"
                      >
                        Close
                      </button>
                    </div>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="text-xs text-slate-400 py-3 text-center">
                          No notifications yet. Activity alerts will appear here.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <div key={n.id} className="p-2.5 rounded-xl bg-white/5 border border-purple-500/15 text-xs">
                            <p className="text-slate-200">{n.text}</p>
                            <span className="text-[10px] text-purple-300">{n.time}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {user ? (
              <div className="flex items-center gap-1 sm:gap-1.5 relative shrink-0">
                {isMainCreator && (
                  <>
                    <Link
                      to="/activity-monitor"
                      className="hidden sm:inline-flex items-center gap-1 px-2 py-1 sm:py-1.5 rounded-full text-[10px] sm:text-xs font-bold border bg-teal-500/15 border-teal-400/40 text-teal-200 hover:bg-teal-500/25 transition whitespace-nowrap shrink-0"
                      title="Live Activity Monitor (Main Creator Only)"
                    >
                      <Activity className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-teal-300 shrink-0" />
                      <span>Activity Monitor</span>
                    </Link>
                    <Link
                      to="/admin"
                      className="flex items-center gap-1 px-1.5 sm:px-2.5 py-1 sm:py-1.5 rounded-full text-[10px] sm:text-xs font-bold border bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/30 transition whitespace-nowrap shrink-0"
                      title="Main Creator Controls & Admin Portal"
                    >
                      <Crown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300 shrink-0" />
                      <span className="sm:hidden">Admin</span>
                      <span className="hidden sm:inline">Main Creator</span>
                    </Link>
                  </>
                )}

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      setAccountOpen(!accountOpen);
                    }}
                    className="flex items-center gap-1 sm:gap-2 pl-1 sm:pl-1.5 pr-1.5 sm:pr-2.5 py-1 rounded-full bg-purple-500/20 border border-purple-400/35 hover:bg-purple-500/30 transition whitespace-nowrap shrink-0"
                    title="Account Settings — Click for Account Details"
                    aria-label="Account Settings"
                  >
                    <div className="w-6 h-6 rounded-full gradient-btn flex items-center justify-center text-xs font-bold text-white shrink-0">
                      {displayName[0]}
                    </div>
                    <span className="hidden min-[380px]:inline text-[11px] sm:text-xs font-semibold text-white max-w-[54px] sm:max-w-[90px] truncate">
                      {displayName}
                    </span>
                    <span className="hidden md:inline text-[10px] text-teal-300 font-semibold">{user.department}</span>
                    <ChevronDown className="w-3 h-3 text-purple-200 shrink-0" />
                  </button>

                  <AnimatePresence>
                    {accountOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        className="fixed sm:absolute right-2 sm:right-0 left-2 sm:left-auto top-24 sm:top-auto sm:mt-2 w-auto sm:w-80 max-h-[calc(100vh-7rem)] overflow-y-auto glass-card-strong rounded-2xl p-4 shadow-2xl z-50 border border-purple-400/30 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/10">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-10 h-10 rounded-xl gradient-btn flex items-center justify-center text-sm font-black text-white shrink-0">
                              {displayName[0]}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-white truncate">{displayName}</p>
                              <p className="text-[11px] text-teal-300 font-mono-num truncate">{user.email}</p>
                            </div>
                          </div>
                          {isMainCreator ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold text-amber-200 shrink-0 flex items-center gap-1">
                              <Crown className="w-3 h-3" /> Main Creator
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-teal-500/20 border border-teal-400/40 text-[10px] font-bold text-teal-200 shrink-0 flex items-center gap-1">
                              <UserCheck className="w-3 h-3" /> Member
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[11px] bg-[#0A081C] p-3 rounded-xl border border-white/10">
                          <div>
                            <span className="text-slate-400 block">Reg. No</span>
                            <strong className="text-white font-mono-num">{user.regNo}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block">Dept &amp; Year</span>
                            <strong className="text-purple-200">
                              {user.department} · {user.academicYear}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block">Phone</span>
                            <strong className="text-white font-mono-num">{user.phone || 'Not set'}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400 block">WhatsApp</span>
                            <strong className="text-emerald-300 font-mono-num">
                              {user.whatsapp || user.phone || 'Not set'}
                            </strong>
                          </div>
                          <div className="col-span-2 pt-1 border-t border-white/5 flex items-center justify-between">
                            <span className="text-slate-400">Green Points</span>
                            <strong className="text-teal-300 font-mono-num flex items-center gap-1">
                              <Award className="w-3.5 h-3.5" /> {user.greenPoints} GP
                            </strong>
                          </div>
                        </div>

                        <div className="space-y-1.5 text-xs">
                          <Link
                            to="/dashboard?edit=1"
                            onClick={() => setAccountOpen(false)}
                            className="w-full py-2 px-3 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/30 text-purple-100 font-semibold flex items-center justify-between transition"
                          >
                            <span>Edit My Account Details</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                          <Link
                            to="/dashboard"
                            onClick={() => setAccountOpen(false)}
                            className="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-purple-500/30 text-white font-semibold flex items-center justify-between transition"
                          >
                            <span>Account Settings &amp; Buy/Sell History</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                          {isMainCreator && (
                            <>
                              <Link
                                to="/activity-monitor"
                                onClick={() => setAccountOpen(false)}
                                className="w-full py-2 px-3 rounded-xl bg-teal-500/20 hover:bg-teal-500/35 border border-teal-400/35 text-teal-200 font-bold flex items-center justify-between transition"
                              >
                                <span className="flex items-center gap-1.5">
                                  <Activity className="w-3.5 h-3.5" /> Activity Monitor (Live)
                                </span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                              <Link
                                to="/admin"
                                onClick={() => setAccountOpen(false)}
                                className="w-full py-2 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-amber-200 font-bold flex items-center justify-between transition"
                              >
                                <span className="flex items-center gap-1.5">
                                  <Crown className="w-3.5 h-3.5" /> Main Creator Admin Portal
                                </span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setAccountOpen(false);
                              logoutUser();
                            }}
                            className="w-full py-2 px-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/30 text-rose-200 font-semibold flex items-center justify-center gap-1.5 transition"
                          >
                            <LogOut className="w-3.5 h-3.5" /> Sign Out
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <button
                  type="button"
                  onClick={logoutUser}
                  className="hidden sm:inline-flex p-2 rounded-full bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-white/10"
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-2.5 sm:px-4 py-1.5 rounded-full gradient-btn text-[11px] sm:text-xs font-semibold text-white whitespace-nowrap shrink-0"
              >
                PSG Login
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="xl:hidden p-1.5 sm:p-2 rounded-lg bg-white/5 text-white shrink-0"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="xl:hidden bg-[#0C0A21]/95 backdrop-blur-xl border-b border-purple-500/25 px-4 py-4 space-y-2"
            >
              <div className="grid grid-cols-2 gap-2">
                {[
                  ...navItems,
                  { label: '10 Departments', to: '/departments' },
                  { label: 'Need It? Board', to: '/requests' },
                  { label: 'Wishlist', to: '/dashboard?tab=wishlist' },
                  { label: 'Dashboard', to: '/dashboard' },
                  ...(isMainCreator
                    ? [
                        { label: 'Main Creator Portal', to: '/admin' },
                        { label: 'Activity Monitor', to: '/activity-monitor' },
                      ]
                    : []),
                ].map((item) => (
                  <Link
                    key={item.label}
                    to={item.to}
                    className="px-3 py-2 rounded-xl bg-white/5 text-sm text-slate-200 hover:bg-purple-500/25"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
              {user && (
                <button
                  type="button"
                  onClick={logoutUser}
                  className="w-full py-2 rounded-xl bg-rose-500/20 border border-rose-400/30 text-xs font-semibold text-rose-200"
                >
                  Sign Out ({user.email})
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      {/* Buyer-Only Rental Expiry Banner (1 day before, 2 hours before, or overdue) */}
      {buyerRentalAlerts.length > 0 && (
        <div className="border-b border-amber-400/40 bg-[#140B29]/95 backdrop-blur-md px-3 sm:px-6 py-1.5">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-center sm:justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {buyerRentalAlerts.slice(0, 2).map((tx) => {
                const dueMs = tx.rentalDueAtMs!;
                const remaining = dueMs - nowMs;
                const dueText = new Date(dueMs).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                });
                const isOverdue = remaining <= 0;
                const isUrgent2h = !isOverdue && remaining <= 2 * 60 * 60 * 1000;
                return (
                  <span
                    key={tx.id}
                    className={`inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium ${
                      isOverdue
                        ? 'bg-rose-500/20 border-rose-400/50 text-rose-100'
                        : isUrgent2h
                        ? 'bg-orange-500/20 border-orange-400/50 text-orange-100'
                        : 'bg-amber-500/15 border-amber-400/40 text-amber-100'
                    }`}
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <strong className="text-white">{tx.resourceName}</strong>
                    <span>· Due {dueText}</span>
                    <span className="font-mono-num font-bold">
                      ({isOverdue ? `OVERDUE by ${formatCountdown(remaining)}` : `${formatCountdown(remaining)} left`})
                    </span>
                  </span>
                );
              })}
            </div>
            <Link
              to="/dashboard"
              className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-bold text-[11px] hover:bg-amber-300 transition shrink-0"
            >
              View My Rentals →
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

export function AuthFormCard({ onClose }: { onClose?: () => void }) {
  const {
    registerAccount,
    loginWithPassword,
    requestPasswordReset,
    totalRegisteredUsers,
    storageStatus,
  } = useApp();

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [errorMsg, setErrorMsg] = useState('');
  const [notRegisteredHint, setNotRegisteredHint] = useState(false);
  const [alreadyExistsHint, setAlreadyExistsHint] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Forgot-password state
  const [resetRequested, setResetRequested] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    regNo: '',
    phone: '',
    whatsapp: '',
    sameAsPhone: true,
    department: 'CSE' as DepartmentCode,
    academicYear: '2nd Year' as AcademicYear,
    semester: 'Sem 4',
    password: '',
    confirmPassword: '',
  });

  const emailInvalid = form.email.trim().length > 0 && !isPsgCollegeEmail(form.email);

  const switchMode = (nextMode: 'login' | 'register' | 'forgot') => {
    setMode(nextMode);
    setErrorMsg('');
    setNotRegisteredHint(false);
    setAlreadyExistsHint(false);
    setResetRequested(false);
  };

  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');
    setNotRegisteredHint(false);
    setAlreadyExistsHint(false);

    if (!isPsgCollegeEmail(form.email)) {
      setErrorMsg(
        `Access restricted to ${COLLEGE_INFO.name} users only. Please enter a valid ${COLLEGE_INFO.allowedEmailDomain} email address.`
      );
      return;
    }

    if (mode === 'login') {
      setSubmitting(true);
      const res = await loginWithPassword(form.email, form.password);
      setSubmitting(false);
      if (!res.ok && res.error) {
        setErrorMsg(res.error);
        setNotRegisteredHint(Boolean(res.notRegistered));
      }
      return;
    }

    if (mode === 'register') {
      if (form.password.length < 6) {
        setErrorMsg('Password must be at least 6 characters long.');
        return;
      }
      if (form.password !== form.confirmPassword) {
        setErrorMsg('Password and Confirm Password do not match.');
        return;
      }
      if (!form.phone.trim()) {
        setErrorMsg('Please enter your Phone Number for buyer/seller contact.');
        return;
      }
      setSubmitting(true);
      const res = await registerAccount({
        name: form.name,
        email: form.email,
        regNo: form.regNo,
        password: form.password,
        phone: form.phone,
        whatsapp: form.sameAsPhone ? form.phone : form.whatsapp || form.phone,
        department: form.department,
        academicYear: form.academicYear,
        semester: form.semester,
      });
      setSubmitting(false);
      if (!res.ok && res.error) {
        setErrorMsg(res.error);
        setAlreadyExistsHint(Boolean(res.alreadyExists));
      }
      return;
    }

    // mode === 'forgot'
    if (resetRequested) {
      switchMode('login');
      return;
    }
    setSubmitting(true);
    const res = await requestPasswordReset(form.email);
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to send password reset email.');
      return;
    }
    setResetRequested(true);
  };

  return (
    <div className="glass-card-strong rounded-3xl p-6 sm:p-7 relative border border-purple-400/30 shadow-2xl">
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 text-slate-300 hover:text-white"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <div className="mb-4">
        <p className="text-xs font-semibold text-teal-300 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" /> {COLLEGE_INFO.name} Only
        </p>
        <h3 className="text-xl font-black mt-1 text-white">
          {mode === 'login'
            ? 'Sign In with PSG iTech Mail'
            : mode === 'register'
            ? 'Create Account & Set Password'
            : 'Forgot / Reset Password'}
        </h3>
        <p className="text-xs text-slate-400 mt-1">
          Valid <strong className="text-purple-200">{COLLEGE_INFO.allowedEmailDomain}</strong> account &amp; password
          required to stay signed in across visits until you click Sign Out.
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="flex gap-1.5 mb-5 bg-white/5 p-1 rounded-xl">
        <button
          type="button"
          onClick={() => switchMode('login')}
          className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
            mode === 'login' ? 'gradient-btn text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => switchMode('register')}
          className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
            mode === 'register' ? 'gradient-btn text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          Set Password / Register
        </button>
        <button
          type="button"
          onClick={() => switchMode('forgot')}
          className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
            mode === 'forgot' ? 'gradient-btn text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          Forgot Password
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 text-sm">
        {/* Email field (all modes) */}
        <div>
          <label className="text-[11px] font-semibold text-slate-300 block mb-1">
            Sign In ID (PSG iTech Mail)
          </label>
          <input
            required
            type="email"
            placeholder="e.g. yourrollno@psgitech.ac.in"
            value={form.email}
            onChange={(e) => {
              setForm({ ...form, email: e.target.value });
              setErrorMsg('');
            }}
            className={`w-full px-3.5 py-2.5 rounded-xl bg-[#0A081C] border text-white text-xs ${
              emailInvalid || errorMsg ? 'border-rose-500' : 'border-purple-400/25'
            }`}
          />
          {emailInvalid && (
            <p className="text-[11px] text-rose-400 mt-1">
              Must end with {COLLEGE_INFO.allowedEmailDomain} — outside emails cannot open RE:SOURCE.
            </p>
          )}
        </div>

        {/* LOGIN MODE */}
        {mode === 'login' && (
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-[11px] font-semibold text-slate-300">Password</label>
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="text-[11px] text-teal-300 hover:underline font-semibold"
              >
                Forgot Password?
              </button>
            </div>
            <div className="relative">
              <input
                required
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={form.password}
                onChange={(e) => {
                  setForm({ ...form, password: e.target.value });
                  setErrorMsg('');
                }}
                className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white text-xs"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-white"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {totalRegisteredUsers === 0 && (
              <p className="text-[11px] text-amber-200/90 mt-2">
                First time on RE:SOURCE? Switch to{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="underline font-bold text-teal-300"
                >
                  Set Password / Register
                </button>{' '}
                to create your PSG iTech login.
              </p>
            )}
          </div>
        )}

        {/* REGISTER / SET PASSWORD MODE */}
        {mode === 'register' && (
          <>
            {storageStatus === 'not connected' && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span className="font-semibold">Database not connected. Accounts will not be saved.</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">Full Name</label>
                <input
                  required
                  placeholder="Your Name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">Reg. No</label>
                <input
                  required
                  placeholder="e.g. 7155..."
                  value={form.regNo}
                  onChange={(e) => setForm({ ...form, regNo: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white text-xs font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value as DepartmentCode })}
                className="sm:col-span-3 px-3 py-2 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white text-xs"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
              <select
                value={form.academicYear}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value as AcademicYear })}
                className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white text-xs"
              >
                {(['1st Year', '2nd Year', '3rd Year', '4th Year'] as AcademicYear[]).map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
              <select
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white text-xs"
              >
                {['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6', 'Sem 7', 'Sem 8'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                required
                type="tel"
                placeholder="Phone Number (+91 ...)"
                value={form.phone}
                onChange={(e) =>
                  setForm({
                    ...form,
                    phone: e.target.value,
                    whatsapp: form.sameAsPhone ? e.target.value : form.whatsapp,
                  })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white text-xs font-mono-num"
              />
              <input
                required={!form.sameAsPhone}
                disabled={form.sameAsPhone}
                type="tel"
                placeholder="WhatsApp Number"
                value={form.sameAsPhone ? form.phone : form.whatsapp}
                onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-[#0A081C] border border-teal-400/25 text-white text-xs font-mono-num disabled:opacity-60"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.sameAsPhone}
                onChange={(e) =>
                  setForm({
                    ...form,
                    sameAsPhone: e.target.checked,
                    whatsapp: e.target.checked ? form.phone : form.whatsapp,
                  })
                }
                className="accent-teal-400"
              />
              WhatsApp number is the same as my phone number
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Set Password (min 6 chars)
                </label>
                <div className="relative">
                  <input
                    required
                    minLength={6}
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Set password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full px-3.5 py-2 pr-9 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">Confirm Password</label>
                <input
                  required
                  minLength={6}
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Confirm password"
                  value={form.confirmPassword}
                  onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                  className={`w-full px-3.5 py-2 rounded-xl bg-[#0A081C] border text-white text-xs ${
                    form.confirmPassword.length > 0 && form.password !== form.confirmPassword
                      ? 'border-rose-500'
                      : 'border-purple-400/25'
                  }`}
                />
                {form.confirmPassword.length > 0 && form.password !== form.confirmPassword && (
                  <p className="text-[10px] text-rose-300 mt-1">Passwords do not match.</p>
                )}
              </div>
            </div>
          </>
        )}

        {/* FORGOT PASSWORD MODE */}
        {mode === 'forgot' && (
          <div className="space-y-3">
            {!resetRequested ? (
              <p className="text-xs text-slate-300 bg-white/5 p-3 rounded-xl border border-white/10">
                Enter your registered <code className="text-teal-300">@psgitech.ac.in</code> email ID above to receive a
                password reset link in your PSG iTech inbox.
              </p>
            ) : (
              <div className="p-3 rounded-xl bg-teal-500/15 border border-teal-400/35 text-xs text-teal-100 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" /> Reset Email Sent
                </p>
                <p>
                  We sent a password reset link to <strong>{form.email}</strong>. Open the link in your inbox to set a
                  new password, then return here to Sign In.
                </p>
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200 space-y-2">
            <p>{errorMsg}</p>
            {notRegisteredHint && mode === 'login' && isPsgCollegeEmail(form.email) && (
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-500/20 border border-teal-400/40 text-teal-200 font-bold hover:bg-teal-500/30 transition"
              >
                Create Account with {form.email.trim()} <ArrowRight className="w-3 h-3" />
              </button>
            )}
            {alreadyExistsHint && mode === 'register' && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-500/20 border border-teal-400/40 text-teal-200 font-bold hover:bg-teal-500/30 transition"
              >
                Go to Sign In <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        <p className="text-[11px] text-slate-400 leading-relaxed">
          Register once with your <code className="text-teal-300">@psgitech.ac.in</code> ID. Once signed in, your
          session stays active across page reloads and visits until you click Sign Out.
        </p>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 rounded-xl gradient-btn font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-65 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {mode === 'login'
                ? 'Signing In...'
                : mode === 'register'
                ? 'Creating Account...'
                : 'Sending Reset Link...'}
            </>
          ) : mode === 'login' ? (
            <>
              Sign In &amp; Enter Website <ArrowRight className="w-4 h-4" />
            </>
          ) : mode === 'register' ? (
            'Create Account & Set Password'
          ) : resetRequested ? (
            'Back to Sign In'
          ) : (
            'Send Password Reset Email'
          )}
        </button>
      </form>
    </div>
  );
}

export function PsgLoginGate() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#070615] text-slate-100 relative overflow-hidden">
      {/* Subtle Ambient Background */}
      <div className="absolute -top-36 -left-36 w-[520px] h-[520px] rounded-full bg-purple-700/20 blur-[140px] pointer-events-none" />
      <div className="absolute top-1/3 -right-32 w-[460px] h-[460px] rounded-full bg-teal-500/15 blur-[130px] pointer-events-none" />

      <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-10 pb-12 relative z-10 flex-1 flex flex-col justify-center">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <BrandLogo size="lg" />
          <span className="px-3.5 py-1.5 rounded-full bg-teal-500/15 border border-teal-400/35 text-xs font-bold text-teal-200 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" /> Exclusive to {COLLEGE_INFO.name} ({COLLEGE_INFO.allowedEmailDomain})
          </span>
        </div>

        <div className="mb-8 px-4 py-3 rounded-2xl bg-gradient-to-r from-amber-500/15 via-purple-600/20 to-teal-500/15 border border-amber-400/40 flex flex-wrap items-center gap-2.5 text-xs text-amber-100">
          <Megaphone className="w-4 h-4 text-amber-300 shrink-0" />
          <span>
            <strong className="text-amber-200">Announcement: Online Payment is Coming Soon!</strong> Right now, all campus buys, rentals, and deals settle directly via Cash on Campus Handover &amp; Mutual Deals.
          </span>
        </div>

        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Left Campus Overview */}
          <div className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-teal-300">
                One Campus · Ten Departments · Verified Access
              </p>
              <h1 className="text-4xl sm:text-5xl font-black text-white leading-[1.08] mt-2">
                Sign In with Your <span className="gradient-text">PSG iTech</span> Account to Enter
              </h1>
              <p className="text-sm sm:text-base text-slate-300 mt-4 leading-relaxed">
                RE:SOURCE opens exclusively to logged-in students and creators of{' '}
                <strong className="text-white">{COLLEGE_INFO.name}</strong> using an official{' '}
                <code className="text-teal-300">@psgitech.ac.in</code> email ID and personal password.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              {[
                {
                  icon: Wallet,
                  title: 'Campus Handover (Online Pay Coming Soon)',
                  desc: 'Online payment is coming soon! Currently reserve items and settle directly via Cash on Campus Handover.',
                },
                {
                  icon: Phone,
                  title: 'Mutual Phone & WhatsApp',
                  desc: 'Buyers and sellers exchange verified phone & WhatsApp contacts directly.',
                },
                {
                  icon: Sparkles,
                  title: 'Negotiate, Rent, Borrow, Swap',
                  desc: 'Affordable seller-set prices, price negotiation offers, and weekly/semester rentals.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Real Member Tracking',
                  desc: 'Live member visits, searches, and complete buying & selling history per account.',
                },
              ].map((feat) => (
                <div key={feat.title} className="glass-card rounded-2xl p-4 border border-purple-500/20">
                  <feat.icon className="w-4 h-4 text-teal-300 mb-2" />
                  <p className="font-bold text-white">{feat.title}</p>
                  <p className="text-slate-400 mt-1 leading-relaxed">{feat.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Right Auth Card */}
          <div className="lg:col-span-6">
            <AuthFormCard />
          </div>
        </div>
      </div>

      {/* Bottom Creator Credits & Main Creator Support */}
      <footer className="border-t border-purple-500/20 bg-[#050410] py-6 px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4 text-xs">
          <div>
            <p className="font-bold uppercase tracking-wider text-teal-300 mb-1.5">Website Created By</p>
            <ol className="flex flex-wrap gap-x-4 gap-y-1 text-slate-200 font-semibold">
              {ALL_CREATORS.map((c, idx) => (
                <li key={c.email} className="flex items-center gap-1">
                  <span className="text-purple-300 font-mono-num">{idx + 1}.</span>
                  <span>{c.name}</span>
                  {c.role === 'Main Creator' && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/30">
                      Main Creator
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </div>

          <div className="md:text-right">
            <p className="text-slate-400">
              Need login or marketplace help? Contact Main Creator{' '}
              <strong className="text-white">{MAIN_CREATOR.name}</strong>:
            </p>
            <a
              href={`mailto:${MAIN_CREATOR.email}?subject=${encodeURIComponent('RE:SOURCE PSG iTech Login / Support')}`}
              className="inline-flex items-center gap-1.5 mt-1 text-teal-300 font-bold hover:underline"
            >
              <Mail className="w-3.5 h-3.5" /> {MAIN_CREATOR.email}
            </a>
          </div>
        </div>
        <div className="max-w-6xl mx-auto mt-4 pt-3 border-t border-white/10 text-center text-[11px] text-slate-400">
          Activity on this site is logged for security and moderation.
        </div>
      </footer>
    </div>
  );
}

export function AuthModal() {
  const { authModalOpen, setAuthModalOpen } = useApp();
  if (!authModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-full max-w-lg my-6"
      >
        <AuthFormCard onClose={() => setAuthModalOpen(false)} />
      </motion.div>
    </div>
  );
}

export function ToastBanner() {
  const { toast } = useApp();
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl shadow-2xl border backdrop-blur-xl flex items-center gap-2.5 text-sm font-semibold max-w-md ${
            toast.type === 'error'
              ? 'bg-rose-950/95 border-rose-400/40 text-rose-100'
              : 'bg-[#121030]/95 border-teal-400/45 text-teal-100'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Footer() {
  const { isMainCreator } = useApp();
  return (
    <footer className="border-t border-purple-500/20 bg-[#050410] pt-14 pb-8 px-4 sm:px-6 lg:px-8 mt-20">
      <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-5 gap-8 pb-10 border-b border-white/10">
        <div className="col-span-2">
          <BrandLogo size="lg" />
          <p className="text-sm text-slate-400 mt-4 max-w-sm leading-relaxed">
            Built exclusively for <strong className="text-slate-200">{COLLEGE_INFO.name}</strong>. Buy at affordable
            negotiable prices, rent for a period, donate free, borrow, and exchange across all ten departments.
          </p>
          <p className="text-xs text-teal-300 mt-4 font-medium">
            {COLLEGE_INFO.shortName} Exclusive ({COLLEGE_INFO.allowedEmailDomain}) · Campus Handover &amp; Mutual Deals · Online Payment Coming Soon
          </p>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-purple-300 mb-3">Platform</h4>
          <ul className="space-y-2 text-sm text-slate-400">
            <li><Link to="/marketplace" className="hover:text-white">Marketplace</Link></li>
            <li><Link to="/departments" className="hover:text-white">Departments</Link></li>
            <li><Link to="/donate" className="hover:text-white">Donate (Pass It On)</Link></li>
            <li><Link to="/borrow" className="hover:text-white">Rent &amp; Borrow</Link></li>
            <li><Link to="/3d-inspector" className="hover:text-white">3D Kit Inspector</Link></li>
            <li><Link to="/network-security" className="hover:text-white">Network Security &amp; Diagnostics</Link></li>
            <li><Link to="/exchange" className="hover:text-white">Exchange (Swap It)</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-purple-300 mb-3">Community</h4>
          <ul className="space-y-2 text-sm text-slate-400">
            <li><Link to="/community" className="hover:text-white">Community</Link></li>
            <li><Link to="/requests" className="hover:text-white">Need It? Board</Link></li>
            <li><Link to="/network-security/firewall" className="hover:text-white">Firewall Testing</Link></li>
            <li><Link to="/network-security/dns" className="hover:text-white">DNS Resolution Lab</Link></li>
            <li><Link to="/impact" className="hover:text-white">How It Works &amp; Impact</Link></li>
            <li><Link to="/upload" className="hover:text-white">Share a Resource</Link></li>
            <li><Link to="/dashboard" className="hover:text-white">Student Dashboard</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-purple-300 mb-3">Campus &amp; Policy</h4>
          <ul className="space-y-2 text-sm text-slate-400">
            <li><Link to="/impact" className="hover:text-white">About Us</Link></li>
            <li><Link to="/community" className="hover:text-white">Help Centre &amp; Contact</Link></li>
            {isMainCreator && (
              <>
                <li><Link to="/admin" className="hover:text-amber-200 text-amber-300">Main Creator Portal</Link></li>
                <li><Link to="/activity-monitor" className="hover:text-teal-200 text-teal-300">Activity Monitor</Link></li>
              </>
            )}
            <li><Link to="/impact#policy" className="hover:text-white">Privacy Policy &amp; Terms</Link></li>
          </ul>
        </div>
      </div>

      {/* Website Creators & Main Creator Support Section */}
      <div className="max-w-7xl mx-auto py-6 border-b border-white/10 grid md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-7">
          <p className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-2">
            Website Created By
          </p>
          <ol className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-200 font-semibold">
            {ALL_CREATORS.map((c, idx) => (
              <li key={c.email} className="flex items-center gap-1.5">
                <span className="text-purple-300 font-mono-num">{idx + 1}.</span>
                <span>{c.name}</span>
                {c.role === 'Main Creator' && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/30">
                    Main Creator
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>

        <div className="md:col-span-5 md:text-right">
          <p className="text-xs text-slate-300">
            For website or login issues, contact Main Creator{' '}
            <strong className="text-white">{MAIN_CREATOR.name}</strong>. Return damage &amp; fine deals must be settled mutually between buyer and seller directly (do not complain to the website or creators):
          </p>
          <a
            href={`mailto:${MAIN_CREATOR.email}?subject=${encodeURIComponent('RE:SOURCE PSG iTech Login / Technical Support')}`}
            className="inline-flex items-center gap-1.5 mt-1.5 px-3.5 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/35 text-xs font-bold text-teal-300 transition"
          >
            <Mail className="w-3.5 h-3.5" /> {MAIN_CREATOR.email}
          </a>
        </div>
      </div>

      <div className="max-w-7xl mx-auto pt-5 flex flex-col sm:flex-row justify-between items-center gap-3 text-xs text-slate-500">
        <p>© {new Date().getFullYear()} RE:SOURCE · {COLLEGE_INFO.name}.</p>
        <p className="text-slate-400 text-center">Activity on this site is logged for security and moderation.</p>
        <p className="text-purple-300 font-semibold italic">&ldquo;Every Resource Deserves a Second Chance.&rdquo;</p>
      </div>
    </footer>
  );
}
