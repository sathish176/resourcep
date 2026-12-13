import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useInView } from 'motion/react';
import {
  ArrowRight,
  Cpu,
  Calculator,
  Wrench,
  Compass,
  FlaskConical,
  Palette,
  BookOpen,
  Layers,
  Tag,
  Repeat,
  Truck,
  Users,
  Search,
  Gift,
  ShoppingBag,
  Clock,
  CheckCircle2,
  Leaf,
  Award,
  Plus,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { useApp } from '../context/AppContext';
import {
  DEPARTMENTS,
  STARTER_PACKS,
  DEMO_IMPACT_MONTHLY,
  CATEGORY_IMAGES,
  getCreatorByEmail,
} from '../data/mockData';
import ResourceCard from '../components/ResourceCard';
import type { ResourceItem } from '../types';

function AnimatedCounter({
  target,
  prefix = '',
  suffix = '',
}: {
  target: number;
  prefix?: string;
  suffix?: string;
}) {
  const [val, setVal] = useState(0);
  const valRef = useRef(0);
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true });

  useEffect(() => {
    if (!inView) return;
    let start = valRef.current;
    if (start === target) {
      setVal(target);
      return;
    }
    const diff = target - start;
    const step = diff > 0 ? Math.max(1, diff / 35) : Math.min(-1, diff / 35);
    const id = window.setInterval(() => {
      start += step;
      if ((diff > 0 && start >= target) || (diff < 0 && start <= target)) {
        valRef.current = target;
        setVal(target);
        window.clearInterval(id);
      } else {
        const nextVal = Math.floor(start);
        valRef.current = nextVal;
        setVal(nextVal);
      }
    }, 18);
    return () => window.clearInterval(id);
  }, [inView, target]);

  return (
    <span ref={ref} className="font-mono-num">
      {prefix}
      {val.toLocaleString('en-IN')}
      {suffix}
    </span>
  );
}

export default function HomePage({
  onSelectResource,
}: {
  onSelectResource: (item: ResourceItem) => void;
}) {
  const {
    user,
    isMainCreator,
    publicMetrics,
    resources,
    requests,
    categories,
    departmentStats,
    crossDepartmentMatches,
    leaderboard,
    loggedInMembersCount,
    totalRegisteredUsers,
    transactions,
    posts,
    showToast,
    recordSearchLog,
  } = useApp();
  const navigate = useNavigate();

  const [searchQ, setSearchQ] = useState('');
  const [searchCat, setSearchCat] = useState('All');
  const [searchDept, setSearchDept] = useState('All');
  const [searchYear, setSearchYear] = useState('All');
  const [activeTab, setActiveTab] = useState('All Resources');

  const handleUniversalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    recordSearchLog(searchQ, searchDept, searchCat);
    const params = new URLSearchParams();
    if (searchQ) params.set('q', searchQ);
    if (searchCat !== 'All') params.set('cat', searchCat);
    if (searchDept !== 'All') params.set('dept', searchDept);
    if (searchYear !== 'All') params.set('year', searchYear);
    navigate(`/marketplace?${params.toString()}`);
  };

  const filteredTrending = resources
    .filter((r) => {
      if (activeTab === 'Free Donations') return r.action === 'Donate';
      if (activeTab === 'Available to Rent') return r.action === 'Rent';
      if (activeTab === 'Available to Borrow') return r.action === 'Borrow';
      if (activeTab === 'Best Deals') return r.action === 'Sell' && r.price <= 750;
      return true;
    })
    .sort((a, b) => {
      if (activeTab === 'Most Popular') return b.views - a.views;
      if (activeTab === 'Recently Added') return b.createdAt.localeCompare(a.createdAt);
      return 0;
    })
    .slice(0, 6);

  return (
    <div className="pt-20 overflow-hidden">
      {/* C. HERO SECTION */}
      <section className="relative min-h-[88vh] flex items-center py-12 px-4 sm:px-6 lg:px-8">
        {/* Ambient Radial Orbs */}
        <div className="pointer-events-none absolute -top-24 right-[-8%] w-[520px] h-[520px] rounded-full bg-gradient-to-br from-purple-600/35 via-fuchsia-500/20 to-transparent blur-3xl" />
        <div className="pointer-events-none absolute bottom-[-10%] left-[-8%] w-[440px] h-[440px] rounded-full bg-gradient-to-tr from-[#16A6A1]/25 via-indigo-700/20 to-transparent blur-3xl" />

        {/* Subtle Floating Background Academic Line Icons */}
        <div className="pointer-events-none hidden lg:block">
          <Cpu className="absolute top-28 left-[45%] w-8 h-8 text-purple-400/20 animate-float-slow" />
          <Compass className="absolute top-56 left-[41%] w-7 h-7 text-teal-400/20 animate-float-medium" />
          <FlaskConical className="absolute bottom-24 left-[47%] w-8 h-8 text-pink-400/20 animate-float-slow" />
        </div>

        <div className="max-w-7xl mx-auto w-full grid lg:grid-cols-12 gap-10 items-center relative z-10">
          {/* Left Hero Column */}
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
            className="lg:col-span-6 space-y-4 sm:space-y-6 min-w-0"
          >
            <p className="text-[11px] sm:text-xs font-semibold tracking-[0.12em] sm:tracking-[0.18em] uppercase text-teal-300 leading-relaxed">
              Exclusively for PSG Institute of Technology and Applied Research (@psgitech.ac.in)
            </p>

            <div>
              <p className="text-xs sm:text-base font-extrabold tracking-wide text-purple-200 mb-1.5 sm:mb-2">
                RE:<span className="gradient-text">SOURCE</span> · PSG iTech · One Campus. Ten Departments.
              </p>
              <h1 className="font-display text-[1.75rem] leading-[1.14] sm:text-5xl xl:text-6xl font-black tracking-tight sm:leading-[1.06] text-white text-balance">
                Your Unused Resources.{' '}
                <span className="block mt-1">
                  Someone Else&apos;s <span className="gradient-text">New Beginning.</span>
                </span>
              </h1>
            </div>

            <p className="text-slate-300 text-sm sm:text-lg max-w-xl leading-relaxed">
              Built exclusively for <strong className="text-white">PSG iTech students</strong>. Buy at{' '}
              <strong className="text-white">affordable seller-set prices and negotiate directly</strong>, rent kits for a
              week or semester, donate free, borrow, or exchange across all 10 departments.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3.5">
              <Link
                to="/marketplace"
                className="w-full sm:w-auto px-3.5 sm:px-7 py-3 sm:py-3.5 rounded-xl sm:rounded-2xl gradient-btn font-bold text-xs sm:text-sm text-white flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0"
              >
                EXPLORE RESOURCES <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </Link>
              <Link
                to="/upload"
                className="w-full sm:w-auto px-3.5 sm:px-6 py-3 sm:py-3.5 rounded-xl sm:rounded-2xl bg-white/5 hover:bg-purple-500/20 border border-purple-400/40 font-bold text-xs sm:text-sm text-white text-center transition whitespace-nowrap shrink-0"
              >
                SHARE A RESOURCE
              </Link>
              <a
                href="#how-it-works"
                className="col-span-2 text-center sm:text-left text-xs sm:text-sm font-semibold text-teal-300 hover:text-purple-200 transition px-2 py-1 sm:py-2 whitespace-nowrap"
              >
                Discover How It Works →
              </a>
            </div>

            {/* Trust Indicators */}
            <div className="flex flex-wrap sm:grid sm:grid-cols-3 gap-x-4 gap-y-2 sm:gap-3 pt-1 text-[11px] sm:text-xs font-semibold text-slate-300">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-400 shrink-0" />
                <span>Affordable Learning</span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <Leaf className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#72B77A] shrink-0" />
                <span>Sustainable Campus</span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-purple-300 shrink-0" />
                <span>Connected Community</span>
              </div>
            </div>

            {/* 4-Icon Feature Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-1 sm:pt-2">
              {[
                { icon: Tag, title: 'Negotiable Prices', sub: 'Seller-set & affordable' },
                { icon: Repeat, title: 'Rent by Period', sub: 'Weekly / semester rentals' },
                { icon: Truck, title: 'PSG iTech Only', sub: 'Verified @psgitech.ac.in' },
                { icon: Layers, title: '10 Dept Hubs', sub: 'Cross-dept sharing' },
              ].map((feat) => (
                <div
                  key={feat.title}
                  className="text-left group p-2.5 sm:p-0 rounded-xl sm:rounded-none bg-white/[0.03] sm:bg-transparent border border-white/10 sm:border-0"
                >
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-purple-950/80 border border-purple-400/35 flex items-center justify-center mb-1.5 sm:mb-2 group-hover:border-teal-400 transition">
                    <feat.icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-purple-300 group-hover:text-teal-300" />
                  </div>
                  <p className="text-xs font-bold text-white">{feat.title}</p>
                  <p className="text-[11px] text-slate-400 leading-snug">{feat.sub}</p>
                </div>
              ))}
            </div>

            {/* Bottom-Left Glassmorphic Split Banner */}
            <div className="glass-card-strong rounded-2xl p-3.5 sm:p-4 grid sm:grid-cols-2 gap-3 sm:gap-4 items-center">
              <div className="flex items-center gap-3 pb-2.5 sm:pb-0 border-b sm:border-b-0 sm:border-r border-purple-400/20 sm:pr-4">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl gradient-btn flex items-center justify-center shrink-0">
                  <RefreshCw className="w-4 h-4 sm:w-5 sm:h-5 text-white animate-orbit-slow" />
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-bold text-white">Negotiate, rent, donate &amp; swap.</p>
                  <p className="text-[11px] sm:text-xs text-purple-300">Sellers price freely &amp; keep deals affordable.</p>
                </div>
              </div>
              <div>
                <p className="text-xs sm:text-sm font-bold text-white">PSG iTech Exclusive.</p>
                <p className="text-[11px] sm:text-xs text-teal-300">Verified @psgitech.ac.in campus community.</p>
              </div>
            </div>
          </motion.div>

          {/* Right Hero Column: Interactive Resource Ecosystem Frame & Floating Cards */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="lg:col-span-6 relative"
          >
            {/* Floating Ecosystem Callouts */}
            <motion.div
              animate={{ y: [-5, 7, -5] }}
              transition={{ repeat: Infinity, duration: 5, ease: 'easeInOut' }}
              className="hidden sm:flex absolute -top-5 -left-3 z-20 px-3.5 py-2 rounded-xl glass-card-strong items-center gap-2 text-xs font-bold text-teal-300 shadow-xl"
            >
              <CheckCircle2 className="w-4 h-4" /> Resource Shared · Money Saved
            </motion.div>

            <motion.div
              animate={{ y: [7, -7, 7] }}
              transition={{ repeat: Infinity, duration: 6, ease: 'easeInOut' }}
              className="hidden sm:flex absolute -bottom-5 right-3 z-20 px-3.5 py-2 rounded-xl glass-card-strong items-center gap-2 text-xs font-bold text-pink-300 shadow-xl"
            >
              <Repeat className="w-4 h-4" /> Department Connected · ECE ↔ RAI
            </motion.div>

            {/* Interactive Laptop Preview */}
            <div className="glass-card-strong rounded-2xl sm:rounded-3xl p-2.5 sm:p-4 border border-purple-400/40 shadow-[0_25px_80px_rgba(124,58,237,0.32)] max-w-full overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-1.5 sm:px-3 pb-2.5 sm:pb-3 border-b border-white/10">
                <span className="text-[11px] sm:text-xs font-bold text-purple-200 whitespace-nowrap">
                  PSG iTech · RE:SOURCE
                </span>
                <div className="hidden sm:flex flex-1 mx-4 px-3 py-1 rounded-lg bg-white/5 text-[11px] text-slate-400 items-center gap-2 truncate">
                  <Search className="w-3 h-3 text-purple-400 shrink-0" />
                  <span className="truncate">Search drawing kits, calculators, sensors, rentals...</span>
                </div>
                <span className="text-[10px] font-bold text-teal-300 whitespace-nowrap">PSG iTECH</span>
              </div>

              <div className="grid grid-cols-12 gap-2.5 sm:gap-3 pt-2.5 sm:pt-3">
                {/* Mini Sidebar */}
                <div className="col-span-3 hidden sm:flex flex-col justify-between bg-[#0A081C] rounded-2xl p-2.5 border border-white/5">
                  <div className="space-y-1 text-[11px]">
                    {[
                      { label: 'Marketplace', to: '/marketplace' },
                      { label: '10 Dept Hubs', to: '/departments' },
                      { label: 'Pass It On', to: '/donate' },
                      { label: 'Rent & Borrow', to: '/borrow' },
                      { label: 'Swap It', to: '/exchange' },
                      { label: 'Need It?', to: '/requests' },
                    ].map((nav, i) => (
                      <Link
                        key={nav.label}
                        to={nav.to}
                        className={`block px-2.5 py-1.5 rounded-lg font-medium transition ${
                          i === 0 ? 'bg-purple-600/35 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {nav.label}
                      </Link>
                    ))}
                  </div>
                  <Link
                    to="/upload"
                    className="mt-4 py-1.5 px-2 rounded-xl gradient-btn text-[10px] font-bold text-center text-white flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Add Listing
                  </Link>
                </div>

                {/* Mini Main Canvas */}
                <div className="col-span-12 sm:col-span-9 space-y-2.5 sm:space-y-3">
                  <div className="rounded-xl sm:rounded-2xl bg-gradient-to-r from-[#142B45] via-purple-900/60 to-fuchsia-950/80 p-3 sm:p-3.5 border border-purple-400/25 flex items-center justify-between gap-2.5 sm:gap-3">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-white leading-tight">
                        PSG iTech Circular Campus
                        <span className="block text-[11px] sm:text-xs font-normal text-purple-200 mt-0.5">
                          Negotiable affordable deals, weekly rentals &amp; Free ₹0 Donations across 10 depts.
                        </span>
                      </p>
                      <Link
                        to="/marketplace"
                        className="inline-block mt-2 px-3 py-1 rounded-full gradient-btn text-[10px] font-bold text-white"
                      >
                        Browse All
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-1 sm:gap-1.5 shrink-0">
                      <div className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl bg-white/10"><Calculator className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-purple-300" /></div>
                      <div className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl bg-white/10"><Cpu className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-300" /></div>
                      <div className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl bg-white/10"><Wrench className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-300" /></div>
                      <div className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl bg-white/10"><Palette className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-pink-300" /></div>
                    </div>
                  </div>

                  {/* Floating Resource Cards Grid inside Preview */}
                  <div>
                    <div className="flex justify-between items-center gap-2 mb-1.5">
                      <span className="text-[10px] sm:text-[11px] font-bold text-slate-200 truncate">
                        Engineering Kits · Calculators · Tools · Design (INR ₹)
                      </span>
                      <Link to="/marketplace" className="text-[10px] text-teal-300 hover:underline shrink-0">
                        View all →
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {resources.length === 0 ? (
                        <div className="col-span-2 sm:col-span-3 p-3.5 sm:p-4 rounded-xl bg-[#0B091E] border border-dashed border-teal-400/35 text-center space-y-2">
                          <p className="text-xs font-bold text-white">No listings uploaded yet</p>
                          <p className="text-[11px] text-slate-400">
                            Be the first PSG iTech member to sell, rent, lend, or donate an item!
                          </p>
                          <Link
                            to="/upload"
                            className="inline-block px-3.5 py-1.5 rounded-lg gradient-btn text-[11px] font-bold text-white"
                          >
                            + Upload 1st Resource
                          </Link>
                        </div>
                      ) : (
                        resources.slice(0, 6).map((r) => (
                          <button
                            type="button"
                            key={r.id}
                            onClick={() => onSelectResource(r)}
                            className="text-left rounded-xl bg-[#0B091E] border border-purple-500/20 p-2 hover:border-teal-400 transition group"
                          >
                            {r.images[0] ? (
                              <img
                                src={r.images[0]}
                                alt={r.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-14 object-cover rounded-lg mb-1.5 group-hover:scale-105 transition-transform"
                              />
                            ) : (
                              <div className="w-full h-14 rounded-lg mb-1.5 bg-gradient-to-br from-[#142B45] via-[#1C1644] to-[#0B091D] flex items-center justify-center">
                                <Layers className="w-5 h-5 text-teal-400" />
                              </div>
                            )}
                            <p className="text-[10px] font-bold text-white truncate">{r.name}</p>
                            <div className="flex items-center justify-between mt-1 font-mono-num">
                              <span className="text-[10px] font-extrabold text-teal-300">
                                {r.price === 0 ? 'FREE' : `₹${r.price}`}
                              </span>
                              <span className="text-[9px] text-slate-400">{r.department}</span>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* D. LIVE CAMPUS STRIP (Exact Live PSG iTech Metrics · Refreshed Every 10s) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-16">
        <div className="glass-card-strong rounded-3xl p-6 space-y-4 relative">
          <span className="absolute -top-3 right-6 px-3 py-0.5 rounded-full bg-[#0D0B21] border border-teal-400/40 text-[11px] text-teal-200 font-semibold">
            Live PSG iTech Campus Metrics
          </span>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            {[
              {
                label: 'Online Now',
                value: publicMetrics.onlineNowUsers ?? loggedInMembersCount,
                suffix: '',
                sub: 'Active within last 90s (unique users)',
              },
              {
                label: 'Total Registered Users',
                value: publicMetrics.totalRegisteredUsers ?? totalRegisteredUsers,
                suffix: '',
                sub: 'Verified @psgitech.ac.in accounts',
              },
              {
                label: 'Signed In Today',
                value: publicMetrics.signedInTodayUsers ?? 0,
                suffix: '',
                sub: 'Unique campus members today',
              },
              {
                label: 'Active Catalog Listings',
                value: resources.length,
                suffix: '',
                sub: `${transactions.length} total campus orders`,
              },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="text-2xl sm:text-3xl font-black gradient-text">
                  <AnimatedCounter target={stat.value} suffix={stat.suffix} />
                </p>
                <p className="text-xs sm:text-sm text-slate-300 mt-1 font-medium">{stat.label}</p>
                <p className="text-[11px] text-teal-300/80 mt-0.5 font-mono-num">{stat.sub}</p>
              </div>
            ))}
          </div>

          {isMainCreator && publicMetrics.onlineUsers && publicMetrics.onlineUsers.length > 0 && (
            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="text-amber-300 font-bold">Main Creator View · Online Now:</span>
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
        </div>
      </section>

      {/* E. SMART UNIVERSAL SEARCH */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20">
        <div className="glass-card rounded-3xl p-6 sm:p-8 border border-purple-500/25">
          <div className="text-center mb-6">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">What Do You Need Today?</h2>
            <p className="text-sm text-slate-400 mt-1">
              Search across all 10 PSG iTech departments — buy at affordable negotiable prices, rent for a period, borrow, or swap.
            </p>
          </div>
          <form onSubmit={handleUniversalSearch} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 text-purple-300 absolute left-3.5 top-3.5" />
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search books, kits, calculators, tools, electronics, project materials..."
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#0B091D] border border-purple-400/25 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-purple-400"
              />
            </div>
            <select
              value={searchCat}
              onChange={(e) => setSearchCat(e.target.value)}
              className="md:col-span-3 px-3 py-3 rounded-xl bg-[#0B091D] border border-purple-400/25 text-xs text-slate-200"
            >
              <option value="All">All 14 Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={searchDept}
              onChange={(e) => setSearchDept(e.target.value)}
              className="md:col-span-2 px-3 py-3 rounded-xl bg-[#0B091D] border border-purple-400/25 text-xs text-slate-200"
            >
              <option value="All">All 10 Depts</option>
              {DEPARTMENTS.map((d) => (
                <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
              ))}
            </select>
            <select
              value={searchYear}
              onChange={(e) => setSearchYear(e.target.value)}
              className="md:col-span-1 px-2 py-3 rounded-xl bg-[#0B091D] border border-purple-400/25 text-xs text-slate-200"
            >
              <option value="All">Year</option>
              {['1st Year', '2nd Year', '3rd Year', '4th Year'].map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
            <button type="submit" className="md:col-span-1 py-3 px-4 rounded-xl gradient-btn font-bold text-xs text-white whitespace-nowrap">
              Search
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 mt-4">
            <span className="text-xs text-slate-400">Popular searches:</span>
            {['Calculator', 'Arduino', 'Vernier Caliper', 'Drafting Kit', 'FPGA', 'Markers', 'Multimeter'].map((tag) => (
              <button
                type="button"
                key={tag}
                onClick={() => {
                  recordSearchLog(tag, 'All', 'All');
                  navigate(`/marketplace?q=${encodeURIComponent(tag)}`);
                }}
                className="text-xs px-3 py-1 rounded-full bg-purple-500/15 hover:bg-purple-500/30 border border-purple-400/25 text-purple-200 transition"
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* F. EXPLORE ALL 10 DEPARTMENTS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-teal-300">Ten Hubs. One Community.</p>
            <h2 className="text-3xl sm:text-4xl font-black text-white mt-1">ONE CAMPUS. TEN DIFFERENT WORLDS.</h2>
          </div>
          <Link to="/departments" className="text-sm font-semibold text-purple-300 hover:text-white whitespace-nowrap">
            Explore Unified Department Map →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {departmentStats.map((dept, i) => (
            <motion.div
              key={dept.code}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.03 }}
              className="glass-card rounded-2xl p-4 neon-border-hover flex flex-col justify-between group"
            >
              <div>
                <div className="flex items-center justify-between mb-3 text-xs">
                  <span className={`px-2.5 py-1 rounded-lg bg-gradient-to-r ${dept.accent} font-black text-white`}>
                    {dept.code}
                  </span>
                  <span className="text-purple-300 font-semibold font-mono-num">{dept.count} items</span>
                </div>
                <h3 className="font-bold text-white text-sm leading-snug">{dept.name}</h3>
                <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">{dept.shortDesc}</p>
              </div>
              <Link
                to={`/departments/${encodeURIComponent(dept.code)}`}
                className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-teal-300 group-hover:text-pink-300"
              >
                Explore Department <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* G. RESOURCE CATEGORY EXPLORER (14 Clickable Categories with Images) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20">
        <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Resource Category Explorer</h2>
            <p className="text-sm text-slate-400 mt-1">
              All 14 academic, technical, laboratory, creative, and student resource categories.
            </p>
          </div>
          <Link to="/marketplace" className="text-xs font-semibold text-teal-300 hover:text-white whitespace-nowrap">
            View Full Catalog →
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7 gap-3.5">
          {categories.map((cat, idx) => {
            const catImg = CATEGORY_IMAGES[cat];
            const itemCount = resources.filter((r) => r.category === cat).length;
            return (
              <button
                type="button"
                key={cat}
                onClick={() => navigate(`/marketplace?cat=${encodeURIComponent(cat)}`)}
                className="glass-card rounded-2xl overflow-hidden text-left neon-border-hover flex flex-col group"
              >
                <div className="relative h-28 w-full overflow-hidden bg-[#0E0B24]">
                  {catImg ? (
                    <img
                      src={catImg}
                      alt={cat}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#142B45] via-[#1C1644] to-[#0B091D] flex items-center justify-center">
                      <Layers className="w-8 h-8 text-teal-300 group-hover:scale-110 transition-transform duration-300" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D0B21] via-[#0D0B21]/25 to-transparent" />
                  <span className="absolute top-2 left-2.5 text-[11px] font-bold text-teal-300 font-mono-num drop-shadow">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </div>
                <div className="p-3 flex-1 flex flex-col justify-between">
                  <span className="text-xs font-semibold text-slate-100 leading-snug group-hover:text-purple-200 transition-colors">
                    {cat}
                  </span>
                  <span className="text-[11px] text-slate-400 mt-2 font-mono-num">
                    {itemCount} {itemCount === 1 ? 'listing' : 'listings'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* H. DISCOVER TRENDING RESOURCES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Discover Trending Resources</h2>
            <p className="text-sm text-slate-400">
              Showing listings across all 10 departments in Indian Rupees (₹).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              'All Resources',
              'Recently Added',
              'Most Popular',
              'Best Deals',
              'Available to Rent',
              'Free Donations',
              'Available to Borrow',
            ].map((tab) => (
              <button
                type="button"
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  activeTab === tab
                    ? 'gradient-btn text-white'
                    : 'bg-white/5 text-slate-300 hover:bg-purple-500/20'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {filteredTrending.length === 0 ? (
          <div className="glass-card rounded-3xl p-10 text-center space-y-3">
            <p className="text-lg font-bold text-white">No resources uploaded yet</p>
            <p className="text-sm text-slate-400 max-w-lg mx-auto">
              Only real items uploaded by logged-in PSG iTech members appear here. Upload your first kit, calculator, textbook, or lab gear to start the campus marketplace!
            </p>
            <Link
              to="/upload"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl gradient-btn text-xs font-bold text-white"
            >
              <Plus className="w-4 h-4" /> Upload First Resource
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTrending.map((item) => (
              <ResourceCard key={item.id} item={item} onSelect={onSelectResource} />
            ))}
          </div>
        )}
      </section>

      {/* I. FOUR FEATURED ACTION CARDS */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              title: 'PASS IT ON',
              desc: 'Donate useful resources for ₹0 free & earn 2× Green Points.',
              to: '/donate',
              icon: Gift,
              bg: 'from-[#16A6A1]/20 to-[#142B45]/50 border-[#16A6A1]/40',
            },
            {
              title: 'FIND IT HERE',
              desc: 'Buy at seller-set affordable prices and send direct price negotiation offers.',
              to: '/marketplace',
              icon: ShoppingBag,
              bg: 'from-purple-500/25 to-indigo-950/50 border-purple-400/40',
            },
            {
              title: 'SWAP IT',
              desc: 'Exchange resources directly with PSG iTech peers without money.',
              to: '/exchange',
              icon: Repeat,
              bg: 'from-pink-500/20 to-purple-950/50 border-pink-400/40',
            },
            {
              title: 'BORROW & RENT',
              desc: 'Rent or borrow lab kits & instruments for a week, month, or full semester.',
              to: '/borrow',
              icon: Clock,
              bg: 'from-cyan-500/20 to-[#142B45]/50 border-cyan-400/40',
            },
          ].map((card) => (
            <Link
              key={card.title}
              to={card.to}
              className={`rounded-3xl p-6 bg-gradient-to-br ${card.bg} border backdrop-blur-xl neon-border-hover flex flex-col justify-between`}
            >
              <div>
                <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center mb-4">
                  <card.icon className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-xl font-black text-white">{card.title}</h3>
                <p className="text-sm text-slate-300 mt-2">{card.desc}</p>
              </div>
              <span className="mt-5 inline-flex items-center gap-1 text-xs font-bold text-white">
                Explore {card.title} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* J. CROSS-DEPARTMENT CONNECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20">
        <div className="glass-card-strong rounded-3xl p-6 sm:p-10">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-8">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-teal-300">
                Smart Cross-Department Resource Matching
              </p>
              <h2 className="text-2xl sm:text-4xl font-black text-white mt-1">
                BEYOND DEPARTMENTS. CONNECTED BY RESOURCES.
              </h2>
            </div>
            <Link
              to="/marketplace"
              className="px-5 py-2.5 rounded-xl gradient-btn text-xs font-bold text-white whitespace-nowrap shrink-0"
            >
              EXPLORE CROSS-DEPARTMENT RESOURCES
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                from: 'CE Senior',
                to: '1st-Yr CE / ME',
                text: 'A Civil student finds precision drafting instruments shared free by a 4th-year senior.',
              },
              {
                from: 'ECE',
                to: 'RAI',
                text: 'A Robotics student finds ultrasonic sensors & microcontrollers listed by an ECE student.',
              },
              {
                from: 'AI & DS',
                to: 'CSE',
                text: 'A CSE student discovers reference texts and computing tools uploaded by AI & DS seniors.',
              },
              {
                from: 'B.Design',
                to: 'RAI / CE',
                text: 'A B.Design student shares creative prototyping sheets and markers with hardware teams.',
              },
            ].map((story, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-[#0B091E] border border-purple-500/20 flex items-center gap-4"
              >
                <div className="shrink-0 px-3 py-2 rounded-xl bg-purple-500/20 text-xs font-extrabold text-purple-200 text-center min-w-[100px]">
                  {story.from} <span className="block text-teal-300">↓</span> {story.to}
                </div>
                <p className="text-sm text-slate-300">{story.text}</p>
              </div>
            ))}
          </div>

          {crossDepartmentMatches.length > 0 && (
            <div className="mt-6 pt-6 border-t border-white/10">
              <p className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-3">
                Auto-Detected Cross-Department Matches ({crossDepartmentMatches.length})
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                {crossDepartmentMatches.slice(0, 2).map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    onClick={() => onSelectResource(m.resource)}
                    className="text-left p-3.5 rounded-xl bg-teal-500/10 border border-teal-400/30 text-xs text-teal-100 hover:bg-teal-500/20 transition"
                  >
                    {m.summary} →
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* K. SEMESTER STARTER PACKS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20">
        <div className="mb-8">
          <p className="text-xs font-bold uppercase tracking-widest text-pink-300">Curated Bundles</p>
          <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
            EVERYTHING YOU NEED FOR YOUR NEXT SEMESTER.
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {STARTER_PACKS.map((pack) => (
            <div key={pack.id} className="glass-card rounded-2xl p-5 neon-border-hover flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-3 text-xs font-mono-num">
                  <span className="font-bold text-purple-200">
                    {pack.department} · {pack.semester}
                  </span>
                  <span className="font-bold text-teal-300">Save ₹{pack.savings.toLocaleString('en-IN')}</span>
                </div>
                <h3 className="text-lg font-bold text-white">{pack.name}</h3>
                <ul className="mt-3 space-y-1.5 text-xs text-slate-300">
                  {pack.items.map((it) => (
                    <li key={it} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-400 shrink-0" /> {it}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between">
                <div className="font-mono-num">
                  <span className="text-xl font-black text-white">₹{pack.price.toLocaleString('en-IN')}</span>
                  <span className="text-xs text-slate-500 line-through ml-2">₹{pack.mrp.toLocaleString('en-IN')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => showToast(`Simulated request placed for ${pack.name}.`)}
                  className="px-4 py-2 rounded-xl gradient-btn text-xs font-bold text-white whitespace-nowrap"
                >
                  Request Pack
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* L. NEED IT? BOARD + M. SENIOR CONNECT */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20 grid lg:grid-cols-2 gap-8">
        <div className="glass-card rounded-3xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-2xl font-black text-white">NEED IT? BOARD</h2>
              <p className="text-xs text-slate-400">Open student resource requests across all 10 departments</p>
            </div>
            <Link to="/requests" className="text-xs font-bold text-pink-300 hover:underline whitespace-nowrap">
              Post / View All →
            </Link>
          </div>
          <div className="space-y-3">
            {requests.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#0A081C] border border-dashed border-pink-400/30 text-center space-y-2">
                <p className="text-sm font-bold text-white">No resource requests posted yet</p>
                <p className="text-xs text-slate-400">Need a calculator, sensor, or book? Broadcast a request to all 10 departments.</p>
                <Link to="/requests" className="inline-block px-4 py-2 rounded-xl gradient-btn text-xs font-bold text-white">
                  + Post a Request
                </Link>
              </div>
            ) : (
              requests.slice(0, 4).map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-2xl bg-[#0A081C] border border-purple-500/20 flex justify-between gap-3"
                >
                  <div>
                    <p className="text-xs text-purple-200 font-semibold">
                      {req.department} · <span className="text-rose-300">{req.urgency}</span>
                    </p>
                    <h4 className="font-bold text-sm text-white mt-1">{req.title}</h4>
                    <p className="text-xs text-slate-400 mt-0.5 font-mono-num">
                      Budget: {req.budget === 0 ? 'Borrow / Free' : `≤ ₹${req.budget}`} · By {req.requesterName}
                    </p>
                  </div>
                  <Link
                    to="/requests"
                    className="self-center shrink-0 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-purple-600 text-xs font-semibold text-white transition"
                  >
                    Respond
                  </Link>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-card rounded-3xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-2xl font-black text-white">ACTIVE PSG ITECH MEMBERS</h2>
              <p className="text-xs text-slate-400">Verified @psgitech.ac.in members logged in &amp; using RE:SOURCE</p>
            </div>
            <Link to="/community" className="text-xs font-bold text-teal-300 hover:underline whitespace-nowrap">
              Community Feed →
            </Link>
          </div>
          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {leaderboard
              .slice()
              .sort((a, b) => b.greenPoints - a.greenPoints)
              .map((m) => {
                const creator = getCreatorByEmail(m.email);
                const isMe = Boolean(user && m.email.toLowerCase() === user.email.toLowerCase());
                return (
                  <div key={m.email} className="p-4 rounded-2xl bg-[#0A081C] border border-purple-500/20">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-full gradient-btn flex items-center justify-center font-bold text-xs shrink-0">
                          {m.name[0]}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-bold text-white truncate">{m.name}</p>
                            {creator && (creator.role === 'Main Creator' || isMe) && (
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                                  creator.role === 'Main Creator'
                                    ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                                    : 'bg-purple-500/20 border-purple-400/40 text-purple-200'
                                }`}
                              >
                                {creator.role}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-purple-300">
                            {m.department} · Verified PSG iTech Member
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-teal-300 flex items-center gap-1 font-mono-num shrink-0">
                        <Award className="w-3.5 h-3.5" /> {m.greenPoints} GP
                      </span>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </section>

      {/* N. SUSTAINABILITY IMPACT */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20">
        <div className="glass-card-strong rounded-3xl p-6 sm:p-10 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-bold text-teal-300 uppercase tracking-wider">
              Estimated Circular Campus Impact (Demo Estimates)
            </p>
            <h2 className="text-3xl font-black text-white">SMALL ACTIONS. BIGGER IMPACT.</h2>
            <p className="text-sm text-slate-300">
              Every reused calculator, donated drafting kit, and borrowed FPGA board prevents campus waste and saves
              students significant money every semester.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2 font-mono-num">
              {[
                { label: 'Resources Reused (Est.)', v: '2,450+' },
                { label: 'Free Donations (Est.)', v: '680+' },
                { label: 'Successful Swaps (Est.)', v: '510+' },
                { label: 'Borrow Return Rate (Est.)', v: '96%' },
              ].map((m) => (
                <div key={m.label} className="p-3 rounded-2xl bg-white/5 border border-white/10">
                  <p className="text-xl font-black text-purple-200">{m.v}</p>
                  <p className="text-[11px] text-slate-400 font-sans">{m.label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 h-72 bg-[#0B091D] rounded-2xl p-4 border border-purple-500/20">
            <p className="text-xs font-semibold text-slate-400 mb-2">
              Monthly Campus Reuse &amp; Student Savings Trend (Demo Estimates · ₹ Thousands)
            </p>
            <ResponsiveContainer width="100%" height="90%">
              <AreaChart data={DEMO_IMPACT_MONTHLY}>
                <defs>
                  <linearGradient id="purpleGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#A855F7" stopOpacity={0.55} />
                    <stop offset="95%" stopColor="#A855F7" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="tealGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#16A6A1" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#16A6A1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#141132',
                    border: '1px solid #7C3AED',
                    borderRadius: 12,
                    fontSize: '12px',
                  }}
                />
                <Area type="monotone" dataKey="reused" stroke="#A855F7" fill="url(#purpleGrad)" name="Items Reused" />
                <Area type="monotone" dataKey="savedK" stroke="#16A6A1" fill="url(#tealGrad)" name="Est. Saved (₹k)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* O. CAMPUS COMMUNITY HIGHLIGHTS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-20">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Campus Community Discussions</h2>
          <Link to="/community" className="text-xs text-teal-300 font-semibold hover:underline">
            Join Discussion →
          </Link>
        </div>
        {posts.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center space-y-2">
            <p className="text-sm font-bold text-white">No community discussions yet</p>
            <p className="text-xs text-slate-400">
              Start the first academic thread or collaboration call across all 10 PSG iTech departments.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-3 gap-5">
            {posts.slice(0, 3).map((post) => (
              <div key={post.id} className="glass-card rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] text-purple-300 font-semibold">
                    {post.channel} · {post.department}
                  </span>
                  <h3 className="text-sm font-bold text-white mt-1">{post.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed mt-2">{post.body}</p>
                </div>
                <p className="text-xs font-bold text-teal-300 mt-4">
                  {post.author} · {post.createdAt}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* P. FINAL HOMEPAGE CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-10">
        <div className="rounded-3xl p-8 sm:p-14 text-center bg-gradient-to-r from-[#142B45]/90 via-purple-900/75 to-[#16A6A1]/40 border border-purple-400/35 relative overflow-hidden">
          <h2 className="text-3xl sm:text-5xl font-black text-white max-w-3xl mx-auto text-balance">
            YOUR RESOURCE COULD BE SOMEONE ELSE&apos;S OPPORTUNITY.
          </h2>
          <p className="text-slate-200 mt-4 max-w-xl mx-auto">
            Join verified PSG Institute of Technology and Applied Research (@psgitech.ac.in) students building a smarter circular campus.
          </p>
          <div className="flex flex-wrap justify-center gap-4 mt-7">
            <Link to="/upload" className="px-7 py-3.5 rounded-2xl gradient-btn font-bold text-sm text-white">
              JOIN RE:SOURCE
            </Link>
            <Link
              to="/marketplace"
              className="px-7 py-3.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/25 font-bold text-sm text-white transition"
            >
              EXPLORE MARKETPLACE
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
