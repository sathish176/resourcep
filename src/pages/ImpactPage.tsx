import React, { useState } from 'react';
import { Leaf, Calculator, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { DEMO_IMPACT_MONTHLY, calculateRecommendedPrice } from '../data/mockData';
import { useApp } from '../context/AppContext';

export default function ImpactPage() {
  const { departmentStats } = useApp();
  const [retailSpend, setRetailSpend] = useState(4500);
  const [reusePct, setReusePct] = useState(70);

  const estimatedResaleCost = Math.round((retailSpend * (reusePct / 100)) * 0.4 + retailSpend * (1 - reusePct / 100));
  const estimatedSavings = Math.max(0, retailSpend - estimatedResaleCost);
  const sampleRecommended = calculateRecommendedPrice(retailSpend);

  return (
    <div className="pt-28 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
      <div className="glass-card-strong rounded-3xl p-6 sm:p-10">
        <p className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-300 uppercase tracking-wider">
          <Leaf className="w-4 h-4" /> Sustainability &amp; Circular Campus Economy (Demo Estimates)
        </p>
        <h1 className="text-3xl sm:text-5xl font-black text-white mt-2">
          Small Campus Actions. Measurable Student Impact.
        </h1>
        <p className="text-slate-300 text-sm sm:text-base mt-3 max-w-3xl">
          Every semester at PSG Institute of Technology and Applied Research, graduating seniors leave behind calculators,
          drafting tools, sensors, and textbooks while incoming juniors buy identical items at full retail prices.
          RE:SOURCE keeps those resources circulating across all ten PSG iTech departments.
        </p>
      </div>

      {/* How It Works */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[
          {
            step: '01. List, Rent, or Donate',
            desc: 'Seniors sell at affordable seller-set prices (recommended ≤60% MRP), rent by the week/semester, or donate free for 2× Green Points.',
          },
          {
            step: '02. Cross-Dept Discovery',
            desc: 'Verified @psgitech.ac.in students from all 10 departments can search, filter, and negotiate directly.',
          },
          {
            step: '03. Rent, Borrow, Swap, or Buy',
            desc: 'Coordinate direct PSG iTech campus handover, period-based rentals, or cashless barter exchanges.',
          },
          {
            step: '04. Earn Green Points',
            desc: 'Track your personal savings, circular reuse journey, and climb department leaderboards.',
          },
        ].map((item) => (
          <div key={item.step} className="glass-card rounded-2xl p-5">
            <p className="text-sm font-black text-teal-300">{item.step}</p>
            <p className="text-xs text-slate-300 mt-2 leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </section>

      {/* Interactive Student Savings Calculator + Monthly Chart */}
      <section className="grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-purple-300" />
            <h2 className="text-xl font-bold text-white">Semester Savings Calculator (₹)</h2>
          </div>
          <div>
            <label className="text-xs text-slate-300 flex justify-between font-mono-num">
              <span>Expected Retail Cost of Semester Gear:</span>
              <strong className="text-white">₹{retailSpend.toLocaleString('en-IN')}</strong>
            </label>
            <input
              type="range"
              min={500}
              max={15000}
              step={250}
              value={retailSpend}
              onChange={(e) => setRetailSpend(Number(e.target.value))}
              className="w-full mt-2 accent-purple-500"
            />
          </div>
          <div>
            <label className="text-xs text-slate-300 flex justify-between font-mono-num">
              <span>Share Sourced via RE:SOURCE:</span>
              <strong className="text-teal-300">{reusePct}%</strong>
            </label>
            <input
              type="range"
              min={10}
              max={100}
              step={10}
              value={reusePct}
              onChange={(e) => setReusePct(Number(e.target.value))}
              className="w-full mt-2 accent-teal-400"
            />
          </div>
          <div className="p-4 rounded-2xl bg-[#0A081C] border border-teal-400/30 space-y-2 font-mono-num">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Estimated RE:SOURCE Spend:</span>
              <span className="text-white font-bold">₹{estimatedResaleCost.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-base">
              <span className="text-teal-300 font-bold font-sans">Estimated Student Savings:</span>
              <span className="text-teal-300 font-black">₹{estimatedSavings.toLocaleString('en-IN')}</span>
            </div>
            <p className="text-[11px] text-slate-400 font-sans pt-1">
              Recommended affordable resale target (60% MRP) for ₹{retailSpend.toLocaleString('en-IN')}: ≤ ₹{sampleRecommended.toLocaleString('en-IN')}.
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 glass-card rounded-3xl p-6">
          <h2 className="text-lg font-bold text-white mb-1">
            Campus Reuse &amp; Donation Growth (Demo Estimates)
          </h2>
          <p className="text-xs text-slate-400 mb-4">
            Illustrative environmental &amp; economic impact estimates across June–November.
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={DEMO_IMPACT_MONTHLY}>
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#141132', border: '1px solid #7C3AED', borderRadius: 12 }} />
                <Area type="monotone" dataKey="reused" stroke="#A855F7" fill="#A855F7" fillOpacity={0.25} name="Reused (Est.)" />
                <Area type="monotone" dataKey="donated" stroke="#16A6A1" fill="#16A6A1" fillOpacity={0.25} name="Donated (Est.)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Department Participation Bar Chart */}
      <section className="glass-card rounded-3xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <RefreshCw className="w-5 h-5 text-teal-300" /> Active Listings by Department (All 10 Hubs)
          </h2>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={departmentStats}>
              <XAxis dataKey="code" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
              <Tooltip contentStyle={{ backgroundColor: '#141132', border: '1px solid #16A6A1', borderRadius: 12 }} />
              <Bar dataKey="count" fill="#A855F7" radius={[8, 8, 0, 0]} name="Listings" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section id="policy" className="glass-card rounded-3xl p-6 text-xs text-slate-300 space-y-2">
        <p className="font-bold text-white flex items-center gap-2 text-sm">
          <ShieldCheck className="w-4 h-4 text-teal-300" /> Campus Fair-Use, Legal Materials &amp; Demo Disclosure
        </p>
        <p>
          Students may only share physical academic resources or legally distributable academic notes and open materials.
          For all renting, borrowing, buying, and exchange transactions, if any damage occurs while returning a resource,
          the buyer and seller must contact each other directly and negotiate deals and damage fines mutually within themselves.
          Neither the RE:SOURCE website nor the website creators are responsible for damage or fine disputes, and users must not
          complain to the website or website creators regarding return damages.
        </p>
      </section>
    </div>
  );
}
