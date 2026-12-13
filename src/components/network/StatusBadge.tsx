import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldAlert, AlertTriangle, MinusCircle } from 'lucide-react';
import type { DiagnosticStatus } from '../../types/network';

export function DiagnosticStatusBadge({
  status,
  size = 'sm',
}: {
  status: DiagnosticStatus;
  size?: 'xs' | 'sm' | 'md';
}) {
  const config: Record<
    DiagnosticStatus,
    { label: string; classes: string; icon: React.ComponentType<{ className?: string }> }
  > = {
    PASS: {
      label: 'PASS',
      classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/45 shadow-[0_0_14px_rgba(16,185,129,0.2)]',
      icon: CheckCircle2,
    },
    BLOCKED: {
      label: 'BLOCKED',
      classes: 'bg-rose-500/15 text-rose-300 border-rose-400/45 shadow-[0_0_14px_rgba(244,63,94,0.2)]',
      icon: ShieldAlert,
    },
    WARNING: {
      label: 'WARNING',
      classes: 'bg-amber-500/15 text-amber-300 border-amber-400/45 shadow-[0_0_14px_rgba(245,158,11,0.2)]',
      icon: AlertTriangle,
    },
    'NOT TESTED': {
      label: 'NOT TESTED',
      classes: 'bg-slate-500/15 text-slate-300 border-slate-400/35',
      icon: MinusCircle,
    },
  };

  const entry = config[status] || config['NOT TESTED'];
  const Icon = entry.icon;
  const sizeCls =
    size === 'xs'
      ? 'px-2 py-0.5 text-[10px] gap-1'
      : size === 'md'
      ? 'px-3 py-1 text-xs gap-1.5'
      : 'px-2.5 py-0.5 text-[11px] gap-1';

  return (
    <span
      className={`inline-flex items-center font-mono-num font-bold tracking-wider rounded-md border whitespace-nowrap shrink-0 ${sizeCls} ${entry.classes}`}
    >
      <Icon className={size === 'xs' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      {entry.label}
    </span>
  );
}

export function AnimatedNumber({ value, suffix = '' }: { value: number; suffix?: string }) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const startVal = display;
    const diff = value - startVal;
    if (diff === 0) return;
    const duration = 380;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(startVal + diff * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <span className="font-mono-num tabular-nums">
      {display}
      {suffix}
    </span>
  );
}
