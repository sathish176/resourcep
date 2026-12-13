import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Laptop,
  Server,
  Globe,
  Network,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Radio,
  Lock,
} from 'lucide-react';
import type { DiagnosticStatus, DnsFlowStage } from '../../types/network';
import { DiagnosticStatusBadge } from './StatusBadge';

const DEFAULT_STAGES: DnsFlowStage[] = [
  {
    id: 'stage-client',
    step: 1,
    node: 'Client',
    label: 'Client Stub Resolver',
    endpoint: 'Browser Request',
    status: 'NOT TESTED',
    latencyMs: null,
    detail: 'Run a DNS Lookup to trace live resolution stages.',
  },
  {
    id: 'stage-recursive',
    step: 2,
    node: 'Recursive Resolver',
    label: 'Recursive Resolver (DoH)',
    endpoint: '1.1.1.1 / 8.8.8.8 / 9.9.9.9',
    status: 'NOT TESTED',
    latencyMs: null,
    detail: 'Encrypted DNS-over-HTTPS resolver handling the query.',
  },
  {
    id: 'stage-root',
    step: 3,
    node: 'Root DNS',
    label: 'Root DNS Servers (.)',
    endpoint: 'Root Zone Hint',
    status: 'NOT TESTED',
    latencyMs: null,
    detail: 'Directs recursive resolver to the Top-Level Domain registry.',
  },
  {
    id: 'stage-tld',
    step: 4,
    node: 'TLD DNS',
    label: 'TLD Registry (.in / .com)',
    endpoint: 'TLD Nameservers',
    status: 'NOT TESTED',
    latencyMs: null,
    detail: 'Points toward the domain authoritative nameservers.',
  },
  {
    id: 'stage-auth',
    step: 5,
    node: 'Authoritative DNS',
    label: 'Authoritative DNS',
    endpoint: 'Domain NS Zone',
    status: 'NOT TESTED',
    latencyMs: null,
    detail: 'Holds the definitive zone records and TTL values.',
  },
  {
    id: 'stage-response',
    step: 6,
    node: 'DNS Response',
    label: 'DNS Answer Returned',
    endpoint: 'Client Cache & Display',
    status: 'NOT TESTED',
    latencyMs: null,
    detail: 'Final IP / resource records delivered back to RE:SOURCE.',
  },
];

function nodeColorClasses(status: DiagnosticStatus, active: boolean) {
  if (status === 'PASS') {
    return active
      ? 'border-emerald-400 bg-emerald-500/20 shadow-[0_0_24px_rgba(16,185,129,0.4)]'
      : 'border-emerald-400/50 bg-[#0A1328] hover:border-emerald-300';
  }
  if (status === 'BLOCKED') {
    return active
      ? 'border-rose-400 bg-rose-500/20 shadow-[0_0_24px_rgba(244,63,94,0.4)]'
      : 'border-rose-400/50 bg-[#1A0D1D] hover:border-rose-300';
  }
  if (status === 'WARNING') {
    return active
      ? 'border-amber-400 bg-amber-500/20 shadow-[0_0_24px_rgba(245,158,11,0.35)]'
      : 'border-amber-400/50 bg-[#19140E] hover:border-amber-300';
  }
  return active
    ? 'border-sky-400 bg-sky-500/15 shadow-[0_0_20px_rgba(56,189,248,0.28)]'
    : 'border-slate-600/50 bg-[#090E23] hover:border-sky-400/50';
}

function stageIcon(node: DnsFlowStage['node']) {
  switch (node) {
    case 'Client':
      return Laptop;
    case 'Recursive Resolver':
      return Server;
    case 'Root DNS':
      return Globe;
    case 'TLD DNS':
      return Network;
    case 'Authoritative DNS':
      return ShieldCheck;
    default:
      return CheckCircle2;
  }
}

export function DnsResolutionFlowDiagram({
  stages,
  isRunning,
}: {
  stages?: DnsFlowStage[];
  isRunning?: boolean;
}) {
  const list = stages && stages.length > 0 ? stages : DEFAULT_STAGES;
  const [selectedIdx, setSelectedIdx] = useState<number>(list.length - 1);
  const selected = list[selectedIdx] || list[0];

  return (
    <div className="rounded-2xl bg-[#060B1E]/90 border border-sky-400/25 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Radio className={`w-4 h-4 ${isRunning ? 'text-emerald-400 animate-pulse' : 'text-sky-400'}`} />
            DNS Resolution Flow Visualization
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Client → Recursive Resolver → Root DNS → TLD DNS → Authoritative DNS → DNS Response
          </p>
        </div>
        {isRunning ? (
          <span className="px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/40 text-[11px] font-mono-num text-emerald-300 animate-pulse">
            RESOLVING QUERY PATH...
          </span>
        ) : (
          <span className="text-[11px] text-slate-400">Click any node to inspect stage metadata</span>
        )}
      </div>

      {/* Horizontal Flow Pipeline */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 relative">
        {list.map((stage, idx) => {
          const Icon = stageIcon(stage.node);
          const isSelected = idx === selectedIdx;
          return (
            <motion.button
              key={stage.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className={`relative text-left p-3 rounded-xl border transition-all cursor-pointer ${nodeColorClasses(
                stage.status,
                isSelected
              )}`}
            >
              {isRunning && (
                <motion.span
                  animate={{ opacity: [0.2, 0.9, 0.2] }}
                  transition={{ repeat: Infinity, duration: 1.2, delay: idx * 0.16 }}
                  className="absolute inset-0 rounded-xl border border-sky-400/60 pointer-events-none"
                />
              )}
              <div className="flex items-center justify-between gap-1 mb-2">
                <div className="w-7 h-7 rounded-lg bg-[#0E1733] border border-sky-400/30 flex items-center justify-center">
                  <Icon className="w-3.5 h-3.5 text-sky-300" />
                </div>
                <span className="text-[10px] font-mono-num text-slate-400">0{stage.step}</span>
              </div>
              <p className="text-xs font-bold text-white leading-snug">{stage.node}</p>
              <p className="text-[10px] text-slate-400 truncate mt-0.5">{stage.endpoint}</p>
              <div className="mt-2 flex items-center justify-between gap-1">
                <DiagnosticStatusBadge status={stage.status} size="xs" />
                {stage.latencyMs !== null && (
                  <span className="text-[10px] font-mono-num text-emerald-300">{stage.latencyMs}ms</span>
                )}
              </div>
              {idx < list.length - 1 && (
                <ArrowRight className="hidden lg:block w-3.5 h-3.5 text-purple-400/80 absolute -right-2.5 top-1/2 -translate-y-1/2 z-10 bg-[#060B1E] rounded-full" />
              )}
            </motion.button>
          );
        })}
      </div>

      {/* Selected Stage Telemetry Box */}
      <div className="rounded-xl bg-[#0A1128] border border-purple-400/25 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-sky-300">
              Stage {selected.step}: {selected.label}
            </span>
            <DiagnosticStatusBadge status={selected.status} size="xs" />
          </div>
          <p className="text-xs text-slate-300">{selected.detail}</p>
        </div>
        <div className="text-left sm:text-right shrink-0">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">Endpoint / Node</p>
          <p className="text-xs font-mono-num text-purple-200">{selected.endpoint}</p>
        </div>
      </div>
    </div>
  );
}

export function AnimatedNetworkTopology({
  firewallStatus,
  dnsStatus,
  connectivityStatus,
  isTesting,
  lastTarget,
}: {
  firewallStatus: DiagnosticStatus;
  dnsStatus: DiagnosticStatus;
  connectivityStatus: DiagnosticStatus;
  isTesting: boolean;
  lastTarget?: string;
}) {
  const nodes = [
    {
      title: 'PSG iTech Client',
      sub: 'Authenticated Session',
      status: 'PASS' as DiagnosticStatus,
      icon: Laptop,
      accent: 'text-sky-300',
    },
    {
      title: 'Edge Firewall Guard',
      sub: 'SSRF & Port Policy',
      status: firewallStatus,
      icon: Lock,
      accent: 'text-emerald-300',
    },
    {
      title: 'DoH DNS Mesh',
      sub: '1.1.1.1 · 8.8.8.8 · 9.9.9.9',
      status: dnsStatus,
      icon: Globe,
      accent: 'text-purple-300',
    },
    {
      title: lastTarget || 'Target Endpoint',
      sub: 'Public Network Host',
      status: connectivityStatus,
      icon: Server,
      accent: 'text-teal-300',
    },
  ];

  return (
    <div className="rounded-2xl bg-[#060B1E]/90 border border-purple-400/25 p-5 relative overflow-hidden">
      <div className="absolute -right-20 -top-20 w-56 h-56 rounded-full bg-sky-500/10 blur-3xl pointer-events-none" />
      <div className="absolute -left-16 -bottom-16 w-48 h-48 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

      <div className="flex flex-wrap items-center justify-between gap-2 mb-4 relative z-10">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Network className="w-4 h-4 text-emerald-400" />
            Live Network &amp; DNS Security Topology
          </h3>
          <p className="text-xs text-slate-400">
            Animated diagnostic path across client session, egress guard, recursive DoH mesh, and target host
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono-num border ${
            isTesting
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
              : 'bg-[#0C142E] border-sky-400/30 text-sky-300'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isTesting ? 'bg-emerald-400 animate-ping' : 'bg-sky-400'
            }`}
          />
          {isTesting ? 'LIVE PROBE RUNNING' : 'TELEMETRY STANDBY'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 relative z-10">
        {nodes.map((node, i) => {
          const Icon = node.icon;
          return (
            <div
              key={node.title}
              className="relative rounded-xl bg-[#0A122B]/90 border border-sky-400/25 p-3.5 flex flex-col justify-between gap-2.5"
            >
              {isTesting && (
                <motion.div
                  animate={{ x: ['-10%', '105%'] }}
                  transition={{ repeat: Infinity, duration: 1.5, delay: i * 0.25, ease: 'linear' }}
                  className="absolute top-0 left-0 h-0.5 w-12 bg-gradient-to-r from-transparent via-emerald-400 to-transparent"
                />
              )}
              <div className="flex items-start justify-between gap-2">
                <div className="w-9 h-9 rounded-xl bg-[#0F1B3D] border border-purple-400/30 flex items-center justify-center shadow-[0_0_16px_rgba(56,189,248,0.18)]">
                  <Icon className={`w-4 h-4 ${node.accent}`} />
                </div>
                <DiagnosticStatusBadge status={node.status} size="xs" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{node.title}</p>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">{node.sub}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
