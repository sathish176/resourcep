import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { Award, Sparkles, ArrowLeft, CheckCircle2, Megaphone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEPARTMENTS, STARTER_PACKS } from '../data/mockData';
import ResourceCard from '../components/ResourceCard';
import type { ResourceItem } from '../types';

export function AllDepartmentsPage() {
  const { departmentStats } = useApp();
  return (
    <div className="pt-28 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="mb-10">
        <p className="text-xs font-bold uppercase tracking-widest text-teal-300">Unified Campus Directory</p>
        <h1 className="text-3xl sm:text-4xl font-black text-white mt-1">All Ten Official Department Hubs</h1>
        <p className="text-sm text-slate-400 mt-2 max-w-3xl">
          Every department has its own dedicated hub, starter packs, academic recommendations, and senior contributors—while
          staying completely open for cross-department buying, donating, borrowing, and swapping.
        </p>
      </div>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {departmentStats.map((d) => (
          <Link
            key={d.code}
            to={`/departments/${encodeURIComponent(d.code)}`}
            className="glass-card rounded-3xl p-6 neon-border-hover flex flex-col justify-between"
          >
            <div>
              <div className="flex justify-between items-center mb-4">
                <span className={`px-3 py-1 rounded-xl bg-gradient-to-r ${d.accent} text-sm font-black text-white`}>
                  {d.code}
                </span>
                <span className="text-xs text-purple-300 font-semibold font-mono-num">
                  {d.count} Active Resources
                </span>
              </div>
              <h2 className="text-xl font-bold text-white">{d.name}</h2>
              <p className="text-sm text-slate-400 mt-2">{d.shortDesc}</p>
              <p className="text-xs text-slate-300 mt-3">
                {d.suggestions.slice(0, 4).join(' · ')}
              </p>
            </div>
            <span className="mt-6 text-xs font-bold text-teal-300">Open {d.code} Department Hub →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function DepartmentHubDetail({
  onSelectResource,
}: {
  onSelectResource: (item: ResourceItem) => void;
}) {
  const { code } = useParams();
  const decoded = decodeURIComponent(code || 'CSE');
  const dept = DEPARTMENTS.find((d) => d.code === decoded) || DEPARTMENTS[0];
  const { resources, requests, posts, leaderboard, showToast } = useApp();

  const deptResources = resources.filter((r) => r.department === dept.code);
  const deptRequests = requests.filter((r) => r.department === dept.code);
  const deptPacks = STARTER_PACKS.filter((p) => p.department === dept.code);
  const deptPosts = posts.filter((p) => p.department === dept.code || p.channel === 'Campus-Wide');
  const deptMembers = leaderboard.filter((m) => m.department === dept.code);
  const shownMembers = (deptMembers.length > 0 ? deptMembers : leaderboard)
    .slice()
    .sort((a, b) => b.greenPoints - a.greenPoints)
    .slice(0, 4);

  return (
    <div className="pt-28 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
      <div>
        <Link
          to="/departments"
          className="inline-flex items-center gap-1.5 text-xs text-purple-300 hover:text-white mb-4"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to All 10 Departments
        </Link>
        <div className="glass-card-strong rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row justify-between gap-6">
          <div>
            <span className={`px-3 py-1 rounded-xl bg-gradient-to-r ${dept.accent} text-xs font-black text-white`}>
              {dept.code} HUB
            </span>
            <h1 className="text-3xl sm:text-4xl font-black text-white mt-3">{dept.name}</h1>
            <p className="text-slate-300 text-sm mt-2 max-w-2xl">{dept.shortDesc}</p>
            <p className="text-xs text-teal-300 mt-3 flex items-center gap-2">
              <Megaphone className="w-4 h-4 shrink-0" />
              <span>{dept.announcement}</span>
            </p>
            <p className="text-xs text-slate-400 mt-3">
              Suggested resources (not restricted): <span className="text-purple-200">{dept.suggestions.join(' · ')}</span>
            </p>
          </div>
          <div className="shrink-0 flex flex-col justify-center gap-2">
            <Link
              to="/upload"
              className="px-5 py-2.5 rounded-xl gradient-btn text-xs font-bold text-white text-center whitespace-nowrap"
            >
              + Share {dept.code} Resource
            </Link>
            <Link
              to="/marketplace"
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white text-center whitespace-nowrap"
            >
              Explore All 10 Departments
            </Link>
          </div>
        </div>
      </div>

      {/* Department Resources */}
      <section>
        <h2 className="text-2xl font-extrabold text-white mb-4">
          {dept.code} Resources ({deptResources.length})
        </h2>
        {deptResources.length === 0 ? (
          <p className="text-sm text-slate-400">No items uploaded in this department yet—be the first contributor!</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {deptResources.map((item) => (
              <ResourceCard key={item.id} item={item} onSelect={onSelectResource} />
            ))}
          </div>
        )}
      </section>

      {/* Starter Packs, Requests, Leaderboard & Discussions */}
      <section className="grid lg:grid-cols-3 gap-6">
        <div className="glass-card rounded-2xl p-5">
          <h3 className="font-bold text-white flex items-center gap-2 mb-3">
            <Sparkles className="w-4 h-4 text-pink-400" /> {dept.code} Semester Starter Packs
          </h3>
          {(deptPacks.length ? deptPacks : STARTER_PACKS.slice(0, 1)).map((p) => (
            <div key={p.id} className="p-3.5 rounded-xl bg-[#0A081C] border border-white/10 mb-2">
              <p className="text-sm font-bold text-white">{p.name}</p>
              <p className="text-xs text-teal-300 mt-1 font-mono-num">
                ₹{p.price} (Save ₹{p.savings})
              </p>
              <ul className="mt-2 space-y-1 text-xs text-slate-400">
                {p.items.map((x) => (
                  <li key={x} className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3 h-3 text-purple-400 shrink-0" />
                    {x}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => showToast(`Requested ${p.name} (Simulated)`)}
                className="mt-3 w-full py-2 rounded-lg gradient-btn text-xs font-bold text-white"
              >
                Request Starter Pack
              </button>
            </div>
          ))}
        </div>

        <div className="glass-card rounded-2xl p-5">
          <h3 className="font-bold text-white mb-3">Open {dept.code} Requests</h3>
          {deptRequests.length === 0 ? (
            <p className="text-xs text-slate-400">No open requests in {dept.code} right now.</p>
          ) : (
            deptRequests.map((r) => (
              <div key={r.id} className="p-3 rounded-xl bg-[#0A081C] border border-white/10 mb-2">
                <p className="text-sm font-bold text-white">{r.title}</p>
                <p className="text-xs text-slate-400 font-mono-num">
                  {r.requesterName} · Budget: {r.budget === 0 ? 'Borrow/Free' : `₹${r.budget}`}
                </p>
              </div>
            ))
          )}
          <Link to="/requests" className="inline-block mt-2 text-xs font-bold text-pink-300 hover:underline">
            Post a {dept.code} request →
          </Link>
        </div>

        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="font-bold text-white flex items-center gap-2 mb-3">
              <Award className="w-4 h-4 text-amber-400" /> Active Members &amp; Leaderboard
            </h3>
            {shownMembers.length === 0 ? (
              <p className="text-xs text-slate-400">No active members in {dept.code} yet.</p>
            ) : (
              shownMembers.map((m, idx) => (
                <div key={m.email} className="flex justify-between items-center py-2 border-b border-white/5 text-xs">
                  <span className="text-slate-200">
                    #{idx + 1} {m.name} ({m.department})
                  </span>
                  <span className="text-teal-300 font-bold font-mono-num">{m.greenPoints} GP</span>
                </div>
              ))
            )}
          </div>
          <div>
            <p className="text-xs font-bold text-purple-300 mb-2">Department Discussions</p>
            <div className="space-y-2">
              {deptPosts.length === 0 ? (
                <p className="text-xs text-slate-400">No discussions in {dept.code} yet.</p>
              ) : (
                deptPosts.slice(0, 2).map((p) => (
                  <Link key={p.id} to="/community" className="block text-xs text-slate-300 bg-white/5 hover:bg-white/10 p-2.5 rounded-lg">
                    {p.title}
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
