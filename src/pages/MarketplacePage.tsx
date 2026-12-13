import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, LayoutGrid, List, Sparkles, Loader2, AlertCircle, Layers } from 'lucide-react';
import { useApp, readJsonSafe } from '../context/AppContext';
import { DEPARTMENTS } from '../data/mockData';
import ResourceCard from '../components/ResourceCard';
import type { AiSmartMatchItem, ResourceItem } from '../types';

export default function MarketplacePage({
  onSelectResource,
}: {
  onSelectResource: (item: ResourceItem) => void;
}) {
  const { user, resources, categories, recordSearchLog, showToast, apiFetch } = useApp();
  const [params] = useSearchParams();

  const [q, setQ] = useState(params.get('q') || '');
  const [dept, setDept] = useState(params.get('dept') || 'All'); // Default: ALL 10 Departments
  const [cat, setCat] = useState(params.get('cat') || 'All');
  const [year, setYear] = useState(params.get('year') || 'All');
  const [sem, setSem] = useState('All');
  const [condition, setCondition] = useState('All');
  const [action, setAction] = useState('All');
  const [availability, setAvailability] = useState('All');
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const catalogMaxPrice = useMemo(
    () => Math.max(5000, ...resources.map((r) => r.price || 0)),
    [resources]
  );

  // AI Smart Resource Matching state
  const [aiQuery, setAiQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [aiMatches, setAiMatches] = useState<AiSmartMatchItem[]>([]);

  const handleAiSmartMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = aiQuery.trim();
    if (!trimmed) {
      showToast('Describe what resource or subject need you are looking for.', 'error');
      return;
    }
    setAiLoading(true);
    setAiError('');
    try {
      const res = await apiFetch('/api/ai/smart-match', {
        method: 'POST',
        body: JSON.stringify({
          query: trimmed,
          department: user?.department || dept,
          academicYear: user?.academicYear || year,
          resources: resources
            .filter((r) => r.status !== 'Sold')
            .slice(0, 60)
            .map((r) => ({
              id: r.id,
              name: r.name,
              description: r.description,
              category: r.category,
              department: r.department,
              academicYear: r.academicYear,
              action: r.action,
              price: r.price,
              condition: r.condition,
              status: r.status,
              tags: r.tags || [],
            })),
        }),
      });
      const data = await readJsonSafe<{ ok?: boolean; error?: string; summary?: string; matches?: AiSmartMatchItem[] }>(res);
      if (!res.ok || !data?.ok) {
        const errMsg = data?.error || 'AI Smart Matching could not complete.';
        setAiError(errMsg);
        showToast(errMsg, 'error');
      } else {
        setAiSummary(data.summary || '');
        setAiMatches(Array.isArray(data.matches) ? data.matches : []);
        recordSearchLog(`[AI Match] ${trimmed}`, dept, cat);
        showToast(`AI found ${(data.matches || []).length} smart resource match(es)!`);
      }
    } catch {
      setAiError('Could not reach the AI Smart Matching service. Please try again.');
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    if (params.get('q') !== null) setQ(params.get('q') || '');
    if (params.get('cat') !== null) setCat(params.get('cat') || 'All');
    if (params.get('dept') !== null) setDept(params.get('dept') || 'All');
    if (params.get('year') !== null) setYear(params.get('year') || 'All');
  }, [params]);

  useEffect(() => {
    const trimmed = q.trim();
    if (!trimmed) return;
    const id = window.setTimeout(() => {
      recordSearchLog(trimmed, dept, cat);
    }, 800);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const filtered = useMemo(() => {
    return resources
      .filter((r) => {
        const matchQ =
          !q ||
          `${r.name} ${r.description} ${r.department} ${r.category} ${(r.tags || []).join(' ')}`
            .toLowerCase()
            .includes(q.toLowerCase());
        const matchDept = dept === 'All' || r.department === dept;
        const matchCat = cat === 'All' || r.category === cat;
        const matchYear = year === 'All' || r.academicYear === year;
        const matchSem = sem === 'All' || r.semester === sem;
        const matchCond = condition === 'All' || r.condition === condition;
        const matchAct = action === 'All' || r.action === action;
        const matchAvail = availability === 'All' || r.status === availability;
        const matchPrice = maxPrice === null || (r.price || 0) <= maxPrice;
        return (
          matchQ &&
          matchDept &&
          matchCat &&
          matchYear &&
          matchSem &&
          matchCond &&
          matchAct &&
          matchAvail &&
          matchPrice
        );
      })
      .sort((a, b) => {
        if (sortBy === 'lowest') return (a.price || 0) - (b.price || 0);
        if (sortBy === 'highest') return (b.price || 0) - (a.price || 0);
        if (sortBy === 'popular') return (b.views || 0) - (a.views || 0);
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [resources, q, dept, cat, year, sem, condition, action, availability, maxPrice, sortBy]);

  return (
    <div className="pt-28 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-teal-300">
            PSG Institute of Technology and Applied Research · All 10 Departments
          </p>
          <h1 className="text-3xl sm:text-4xl font-black text-white mt-1">PSG iTech Resource Marketplace</h1>
          <p className="text-sm text-slate-400 mt-1">
            Default shows all 10 PSG iTech departments. Buy at affordable seller-set prices &amp; negotiate, rent by period, borrow, or donate free.
          </p>
        </div>
        <Link to="/upload" className="px-5 py-2.5 rounded-xl gradient-btn text-xs font-bold text-white self-start whitespace-nowrap">
          + List a Resource
        </Link>
      </div>

      {/* AI Smart Resource Matching Panel */}
      <div className="glass-card-strong rounded-3xl p-5 mb-6 border border-teal-400/35 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-teal-300 flex items-center gap-1.5 uppercase tracking-wider">
              <Sparkles className="w-4 h-4" /> AI Smart Resource Matching
            </p>
            <p className="text-xs text-slate-300 mt-0.5">
              Describe your lab, exam, or mini-project need in plain English — AI finds the best cross-department buy, rent, borrow, or swap matches.
            </p>
          </div>
          {aiMatches.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setAiMatches([]);
                setAiSummary('');
                setAiError('');
              }}
              className="text-xs text-slate-400 hover:text-white underline"
            >
              Clear AI Matches
            </button>
          )}
        </div>

        <form onSubmit={handleAiSmartMatch} className="flex flex-col sm:flex-row gap-2.5">
          <input
            value={aiQuery}
            onChange={(e) => setAiQuery(e.target.value)}
            placeholder="e.g., Need microcontroller sensors or scientific calculator for 2nd year mini-project under ₹600"
            className="flex-1 px-4 py-2.5 rounded-xl bg-[#0A081C] border border-teal-400/30 text-sm text-white placeholder-slate-400"
          />
          <button
            type="submit"
            disabled={aiLoading}
            className="px-5 py-2.5 rounded-xl gradient-btn text-xs font-bold text-white flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
          >
            {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {aiLoading ? 'Matching...' : 'AI Smart Match'}
          </button>
        </form>

        {aiError && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{aiError}</span>
          </div>
        )}

        {aiSummary && (
          <div className="space-y-3">
            <p className="text-xs text-teal-200 bg-teal-500/10 border border-teal-400/25 rounded-xl px-3.5 py-2.5">
              <strong>AI Match Insight:</strong> {aiSummary}
            </p>
            {aiMatches.length > 0 && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {aiMatches.map((m) => {
                  const matchedItem = resources.find((r) => r.id === m.resourceId);
                  if (!matchedItem) return null;
                  return (
                    <div
                      key={m.resourceId}
                      className="p-3.5 rounded-2xl bg-[#0A081C] border border-purple-400/30 flex flex-col justify-between gap-2.5 text-xs"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-teal-500/20 border border-teal-400/40 text-teal-200 font-bold font-mono-num">
                            {Math.round(m.matchScore)}% Match
                          </span>
                          <span className="text-[11px] text-purple-300 font-semibold">
                            {matchedItem.department} · {matchedItem.action}
                          </span>
                        </div>
                        <h3 className="font-bold text-white text-sm">{matchedItem.name}</h3>
                        <p className="text-slate-300 leading-relaxed">{m.reason}</p>
                        <p className="text-[11px] text-teal-300">{m.crossDeptHighlight}</p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-white/10">
                        <span className="font-mono-num font-black text-white">
                          {matchedItem.price === 0
                            ? 'FREE'
                            : matchedItem.action === 'Rent'
                            ? `₹${matchedItem.price}/${matchedItem.rentPeriodUnit || 'wk'}`
                            : `₹${matchedItem.price}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectResource(matchedItem)}
                          className="px-3 py-1.5 rounded-lg gradient-btn text-white font-bold"
                        >
                          View &amp; Deal
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filters Bar */}
      <div className="glass-card rounded-3xl p-5 mb-8 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-purple-300 absolute left-3.5 top-3" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search resources across any department..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0A081C] border border-purple-400/25 text-sm text-white"
            />
          </div>
          <select
            value={dept}
            onChange={(e) => setDept(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-[#0A081C] border border-purple-400/25 text-xs text-white"
          >
            <option value="All">All 10 Departments (Default)</option>
            {DEPARTMENTS.map((d) => (
              <option key={d.code} value={d.code}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>
          <select
            value={cat}
            onChange={(e) => setCat(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-[#0A081C] border border-purple-400/25 text-xs text-white"
          >
            <option value="All">All {categories.length} Categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 items-center">
          <select value={year} onChange={(e) => setYear(e.target.value)} className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-slate-200">
            <option value="All">All Years</option>
            {['1st Year', '2nd Year', '3rd Year', '4th Year'].map((y) => <option key={y}>{y}</option>)}
          </select>
          <select value={sem} onChange={(e) => setSem(e.target.value)} className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-slate-200">
            <option value="All">All Semesters</option>
            {['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6', 'Sem 7', 'Sem 8'].map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={condition} onChange={(e) => setCondition(e.target.value)} className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-slate-200">
            <option value="All">Any Condition</option>
            {['Like New', 'Good', 'Usable'].map((c) => <option key={c}>{c}</option>)}
          </select>
          <select value={action} onChange={(e) => setAction(e.target.value)} className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-slate-200">
            <option value="All">All Modes</option>
            <option value="Sell">Buy (Negotiable)</option>
            <option value="Rent">Rent (Period-based)</option>
            <option value="Donate">Free Donate</option>
            <option value="Borrow">Borrow</option>
            <option value="Exchange">Swap / Exchange</option>
          </select>
          <select value={availability} onChange={(e) => setAvailability(e.target.value)} className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-slate-200">
            <option value="All">Any Status</option>
            <option value="Available">Available</option>
            <option value="Reserved">Reserved / Pending handover</option>
            <option value="Rented">Rented</option>
            <option value="Sold">Sold</option>
            <option value="Paused">Paused</option>
            <option value="Completed">Completed</option>
          </select>
          <div className="px-1">
            <div className="flex items-center justify-between text-[11px] text-teal-300 font-mono-num">
              <span>
                {maxPrice === null ? 'Max Price: Any' : `Max: ₹${maxPrice.toLocaleString('en-IN')}`}
              </span>
              {maxPrice !== null && (
                <button
                  type="button"
                  onClick={() => setMaxPrice(null)}
                  className="text-[10px] text-purple-300 hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
            <input
              type="range"
              min={0}
              max={catalogMaxPrice}
              step={50}
              value={maxPrice ?? catalogMaxPrice}
              onChange={(e) => {
                const val = Number(e.target.value);
                setMaxPrice(val >= catalogMaxPrice ? null : val);
              }}
              className="w-full accent-purple-500"
            />
          </div>
          <div className="flex items-center gap-2 justify-end">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-slate-200"
            >
              <option value="newest">Newest</option>
              <option value="lowest">Lowest Price</option>
              <option value="highest">Highest Price</option>
              <option value="popular">Most Popular</option>
            </select>
            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
              className="p-2 rounded-xl bg-white/10 text-white hover:bg-purple-600 transition"
              title="Toggle grid or list view"
            >
              {viewMode === 'grid' ? <List className="w-4 h-4" /> : <LayoutGrid className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center space-y-3">
          <p className="text-lg font-bold text-white">
            {resources.length === 0 ? 'No resources have been uploaded yet.' : 'No resources match these filters.'}
          </p>
          <p className="text-sm text-slate-400">
            {resources.length === 0
              ? 'Be the first logged-in PSG iTech member to list an item for sale, rent, borrow, swap, or donation—or post a Need It? request.'
              : 'Post a requirement on the Need It? Board and contributors across all 10 departments will be notified.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link to="/upload" className="inline-block px-5 py-2.5 rounded-xl gradient-btn text-xs font-bold text-white">
              + Upload a Resource
            </Link>
            <Link to="/requests" className="inline-block px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white">
              Post a Resource Request
            </Link>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item) => (
            <ResourceCard key={item.id} item={item} onSelect={onSelectResource} />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div key={item.id} className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                {item.images[0] ? (
                  <img
                    src={item.images[0]}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-xl object-cover shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-[#142B45] via-[#1C1644] to-[#0B091D] flex items-center justify-center shrink-0">
                    <Layers className="w-6 h-6 text-teal-400" />
                  </div>
                )}
                <div>
                  <p className="text-xs text-purple-300 font-semibold">
                    {item.department} · {item.category} · {item.condition}
                  </p>
                  <h3 className="font-bold text-white">{item.name}</h3>
                  <p className="text-xs text-slate-400 line-clamp-1">{item.description}</p>
                </div>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <span className="text-lg font-black text-white font-mono-num">
                  {item.status === 'Sold' ? (
                    <span className="text-rose-400">SOLD</span>
                  ) : item.status === 'Reserved' ? (
                    <span className="text-amber-300 text-xs">Reserved / Pending handover</span>
                  ) : item.status === 'Rented' ? (
                    <span className="text-cyan-300 text-xs">Rented</span>
                  ) : item.price === 0 ? (
                    'FREE'
                  ) : item.action === 'Rent' ? (
                    `₹${item.price.toLocaleString('en-IN')}/${item.rentPeriodUnit || 'week'}`
                  ) : (
                    `₹${item.price.toLocaleString('en-IN')}`
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectResource(item)}
                  className="px-4 py-2 rounded-xl gradient-btn text-xs font-bold text-white whitespace-nowrap"
                >
                  {item.status === 'Sold'
                    ? 'Sold · Reviews'
                    : item.status === 'Reserved'
                    ? 'Reserved · Details'
                    : item.status === 'Rented'
                    ? 'Rented · Details'
                    : 'View Details'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
