import React, { useState, useMemo, useEffect } from 'react';
import {
  Scale,
  Calculator,
  MessageSquare,
  Send,
  CheckCircle2,
  ShieldAlert,
  IndianRupee,
  Handshake,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { MediationCase, PaymentMethod, ResourceCondition } from '../types';
import type { PaymentCheckoutRequest } from './PaymentCheckoutModal';

type DamageSeverity =
  | 'clean'
  | 'cosmetic'
  | 'accessory'
  | 'repairable'
  | 'major';

const SEVERITY_OPTIONS: Array<{
  id: DamageSeverity;
  label: string;
  desc: string;
  minRatio: number;
  fairRatio: number;
  maxRatio: number;
}> = [
  {
    id: 'clean',
    label: 'Clean Return (No Damage)',
    desc: 'Returned in same functional and physical condition',
    minRatio: 0,
    fairRatio: 0,
    maxRatio: 0,
  },
  {
    id: 'cosmetic',
    label: 'Minor Cosmetic Wear',
    desc: 'Light scratches, scuffs, or cover wear (fully working)',
    minRatio: 0.05,
    fairRatio: 0.1,
    maxRatio: 0.15,
  },
  {
    id: 'accessory',
    label: 'Missing Cable / Accessory',
    desc: 'USB cable, probe, cap, manual, or case missing',
    minRatio: 0.15,
    fairRatio: 0.25,
    maxRatio: 0.35,
  },
  {
    id: 'repairable',
    label: 'Repairable Functional Issue',
    desc: 'Button, pin, hinge, or battery needs repair/replacement',
    minRatio: 0.35,
    fairRatio: 0.5,
    maxRatio: 0.65,
  },
  {
    id: 'major',
    label: 'Major / Non-Functional Damage',
    desc: 'Cracked screen, burnt board, or unusable item',
    minRatio: 0.7,
    fairRatio: 0.85,
    maxRatio: 1.0,
  },
];

const CONDITION_MULTIPLIER: Record<ResourceCondition, number> = {
  'Like New': 0.95,
  Good: 0.8,
  Usable: 0.65,
};

function getCategoryDepreciationFactor(category: string): number {
  const c = category.toLowerCase();
  if (c.includes('electronic') || c.includes('arduino') || c.includes('iot') || c.includes('lab')) return 0.9;
  if (c.includes('calculator') || c.includes('instrument') || c.includes('mechanical')) return 0.88;
  if (c.includes('book') || c.includes('notes')) return 0.75;
  if (c.includes('sport') || c.includes('design') || c.includes('drafting')) return 0.82;
  return 0.85;
}

export default function MediationHub({
  initialTransactionId,
  onPayAgreedFine,
}: {
  initialTransactionId?: string | null;
  onPayAgreedFine?: (req: PaymentCheckoutRequest) => void;
}) {
  const {
    user,
    categories,
    resources,
    transactions,
    mediationCases,
    initiateMediation,
    sendMediationMessage,
    acceptMediationFine,
  } = useApp();

  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [selectedTxToOpen, setSelectedTxToOpen] = useState<string>('');
  const [chatText, setChatText] = useState('');
  const [proposedFineInput, setProposedFineInput] = useState<string>('');
  const [finePaymentMethod, setFinePaymentMethod] = useState<PaymentMethod>('Mutual Deal (Settle with Owner)');

  // Fine Calculator State
  const [calcCategory, setCalcCategory] = useState<string>(categories[0] || 'Electronics & IoT Kits');
  const [calcInitialValue, setCalcInitialValue] = useState<number>(800);
  const [calcPriorCondition, setCalcPriorCondition] = useState<ResourceCondition>('Good');
  const [calcSeverity, setCalcSeverity] = useState<DamageSeverity>('cosmetic');

  const rentAndBorrowTxs = useMemo(
    () => transactions.filter((t) => t.type === 'Rent' || t.type === 'Borrow'),
    [transactions]
  );

  const activeCase: MediationCase | undefined = useMemo(
    () => mediationCases.find((c) => c.id === selectedCaseId) || mediationCases[0],
    [mediationCases, selectedCaseId]
  );

  // Open requested transaction mediation automatically when passed via prop
  useEffect(() => {
    if (!initialTransactionId) return;
    const existing = mediationCases.find((c) => c.transactionId === initialTransactionId);
    if (existing) {
      setSelectedCaseId(existing.id);
      return;
    }
    void initiateMediation(initialTransactionId).then((created) => {
      if (created) setSelectedCaseId(created.id);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTransactionId]);

  // Sync Fine Calculator defaults when active case changes
  useEffect(() => {
    if (!activeCase) return;
    const res = resources.find((r) => r.id === activeCase.resourceId);
    setCalcCategory(activeCase.resourceCategory || res?.category || categories[0] || 'General');
    setCalcInitialValue(Math.max(50, activeCase.initialValue || res?.originalPrice || res?.price || 500));
    setCalcPriorCondition(res?.condition || 'Good');
  }, [activeCase, resources, categories]);

  const fineEstimate = useMemo(() => {
    const baseVal = Math.max(0, Number(calcInitialValue) || 0);
    const sev = SEVERITY_OPTIONS.find((s) => s.id === calcSeverity) || SEVERITY_OPTIONS[1];
    const condFactor = CONDITION_MULTIPLIER[calcPriorCondition] ?? 0.8;
    const catFactor = getCategoryDepreciationFactor(calcCategory);
    const effectiveValue = baseVal * condFactor * catFactor;

    const minFine = Math.round(effectiveValue * sev.minRatio);
    const fairFine = Math.round(effectiveValue * sev.fairRatio);
    const maxFine = Math.round(effectiveValue * sev.maxRatio);

    return { minFine, fairFine, maxFine, condFactor, catFactor };
  }, [calcInitialValue, calcSeverity, calcPriorCondition, calcCategory]);

  const handleOpenRoom = async () => {
    const targetTxId = selectedTxToOpen || rentAndBorrowTxs[0]?.id;
    if (!targetTxId) return;
    const opened = await initiateMediation(targetTxId);
    if (opened) {
      setSelectedCaseId(opened.id);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase || !chatText.trim()) return;
    const fineVal = proposedFineInput.trim() !== '' ? Math.max(0, Math.round(Number(proposedFineInput))) : undefined;
    const ok = await sendMediationMessage(
      activeCase.id,
      chatText.trim(),
      fineVal !== undefined && Number.isFinite(fineVal) ? fineVal : undefined
    );
    if (ok) {
      setChatText('');
      setProposedFineInput('');
    }
  };

  const applyCalculatedFineToChat = () => {
    const sevLabel = SEVERITY_OPTIONS.find((s) => s.id === calcSeverity)?.label || 'Damage';
    setProposedFineInput(String(fineEstimate.fairFine));
    setChatText(
      `Fine Calculator Proposal: ₹${fineEstimate.fairFine} (${sevLabel} on ${calcCategory}, initial value ₹${calcInitialValue}, prior condition: ${calcPriorCondition}). Fair range ₹${fineEstimate.minFine}–₹${fineEstimate.maxFine}.`
    );
  };

  const isBuyerInActiveCase = Boolean(
    user && activeCase && activeCase.buyerEmail.toLowerCase() === user.email.toLowerCase()
  );

  return (
    <section
      id="mediation-hub"
      className="glass-card-strong rounded-3xl p-6 sm:p-8 border border-amber-400/35 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Scale className="w-4 h-4" /> Mediation Hub · Private Buyer ↔ Owner Damage Settlement
          </p>
          <h2 className="text-2xl font-black text-white mt-1">
            Private Settlement Chat &amp; Fair Fine Calculator
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            Only the buyer and resource owner can view or chat in each room. Calculate fair compensation together and settle mutually without involving website creators.
          </p>
        </div>

        {rentAndBorrowTxs.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedTxToOpen || rentAndBorrowTxs[0]?.id || ''}
              onChange={(e) => setSelectedTxToOpen(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0A081C] border border-purple-400/30 text-xs text-white max-w-[240px]"
            >
              {rentAndBorrowTxs.map((tx) => (
                <option key={tx.id} value={tx.id}>
                  {tx.type}: {tx.resourceName} ({tx.date})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleOpenRoom}
              className="px-4 py-2 rounded-xl gradient-btn text-xs font-bold text-white whitespace-nowrap"
            >
              Open Private Chat
            </button>
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Built-in Fine Calculator */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-[#0A081C] border border-teal-400/30 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-teal-300 text-sm flex items-center gap-2">
              <Calculator className="w-4 h-4" /> Fine Calculator
            </h3>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-200 font-semibold">
              Fair Compensation Estimator
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="text-slate-400 block mb-1">Resource Type / Category</label>
              <select
                value={calcCategory}
                onChange={(e) => setCalcCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-slate-400 block mb-1">Initial Value (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={calcInitialValue}
                  onChange={(e) => setCalcInitialValue(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-purple-400/30 text-white font-mono-num"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Prior Condition</label>
                <select
                  value={calcPriorCondition}
                  onChange={(e) => setCalcPriorCondition(e.target.value as ResourceCondition)}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white"
                >
                  <option value="Like New">Like New (95%)</option>
                  <option value="Good">Good (80%)</option>
                  <option value="Usable">Usable (65%)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-slate-400 block mb-1.5">Damage Assessment on Return</label>
              <div className="space-y-1.5">
                {SEVERITY_OPTIONS.map((sev) => (
                  <button
                    type="button"
                    key={sev.id}
                    onClick={() => setCalcSeverity(sev.id)}
                    className={`w-full text-left p-2.5 rounded-xl border transition ${
                      calcSeverity === sev.id
                        ? 'bg-amber-500/20 border-amber-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:border-purple-400/40'
                    }`}
                  >
                    <p className="font-bold text-[11px]">{sev.label}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">{sev.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Suggested Output */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-purple-950/70 to-teal-950/60 border border-teal-400/35 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-300">Suggested Fair Compensation</span>
                <span className="text-xl font-black text-teal-300 font-mono-num flex items-center">
                  <IndianRupee className="w-4 h-4" />
                  {fineEstimate.fairFine.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between text-[11px] font-mono-num text-slate-300">
                <span>Min: ₹{fineEstimate.minFine.toLocaleString('en-IN')}</span>
                <span>Max: ₹{fineEstimate.maxFine.toLocaleString('en-IN')}</span>
              </div>
              <p className="text-[10px] text-slate-400">
                Formula: ₹{calcInitialValue} × {Math.round(fineEstimate.condFactor * 100)}% condition ×{' '}
                {Math.round(fineEstimate.catFactor * 100)}% category retention × severity factor.
              </p>
              {activeCase && (
                <button
                  type="button"
                  onClick={applyCalculatedFineToChat}
                  className="w-full py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold transition"
                >
                  Propose ₹{fineEstimate.fairFine} in Active Mediation Chat
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Private Buyer-Seller Settlement Chat */}
        <div className="lg:col-span-7 p-5 rounded-2xl bg-[#0A081C] border border-purple-400/30 flex flex-col justify-between min-h-[460px] space-y-4">
          {mediationCases.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-3">
              <MessageSquare className="w-10 h-10 text-purple-300" />
              <h3 className="text-base font-bold text-white">No Private Mediation Rooms Open Yet</h3>
              <p className="text-xs text-slate-400 max-w-md">
                {rentAndBorrowTxs.length > 0
                  ? 'Select a Rent or Borrow order in the top-right dropdown and click "Open Private Chat" to start a confidential settlement thread with the counterpart.'
                  : 'Once you rent or borrow a resource, you can initiate a private buyer-seller settlement room here if any return inspection or fine discussion is needed.'}
              </p>
            </div>
          ) : (
            <>
              {/* Room Selector Tabs */}
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {mediationCases.map((mc) => (
                    <button
                      type="button"
                      key={mc.id}
                      onClick={() => setSelectedCaseId(mc.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        activeCase?.id === mc.id
                          ? 'gradient-btn text-white border-transparent'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {mc.resourceName} ·{' '}
                      <span className="font-mono-num text-[10px] opacity-90">{mc.status}</span>
                    </button>
                  ))}
                </div>

                {activeCase && (
                  <div className="p-3 rounded-xl bg-white/5 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-white">
                        {activeCase.buyerName} (Buyer) ↔ {activeCase.sellerName} (Owner)
                      </p>
                      <p className="text-[11px] text-slate-400 font-mono-num">
                        Initial Value: ₹{activeCase.initialValue.toLocaleString('en-IN')} · Status:{' '}
                        <strong className="text-amber-300">{activeCase.status}</strong>
                        {activeCase.proposedFineAmount !== undefined &&
                          ` · Latest Proposal: ₹${activeCase.proposedFineAmount}`}
                        {activeCase.agreedFineAmount !== undefined &&
                          ` · Agreed Fine: ₹${activeCase.agreedFineAmount}`}
                      </p>
                    </div>

                    {activeCase.status !== 'Agreed' && activeCase.status !== 'Paid' && (
                      <div className="flex flex-wrap gap-2">
                        {activeCase.proposedFineAmount !== undefined && (
                          <button
                            type="button"
                            onClick={() => void acceptMediationFine(activeCase.id, activeCase.proposedFineAmount)}
                            className="px-3 py-1.5 rounded-lg bg-teal-500 text-slate-950 font-bold flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Accept ₹{activeCase.proposedFineAmount}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void acceptMediationFine(activeCase.id, 0)}
                          className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 font-semibold"
                        >
                          Settle ₹0 Clean
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Message Thread */}
              {activeCase && (
                <div className="flex-1 max-h-64 overflow-y-auto space-y-2.5 pr-1">
                  {activeCase.messages.map((m) => {
                    const isMe = user && m.senderEmail.toLowerCase() === user.email.toLowerCase();
                    if (m.senderRole === 'system') {
                      return (
                        <div
                          key={m.id}
                          className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/25 text-[11px] text-amber-100 text-center"
                        >
                          {m.text}
                        </div>
                      );
                    }
                    return (
                      <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs space-y-1 ${
                            isMe
                              ? 'bg-purple-600/80 text-white rounded-br-sm'
                              : 'bg-white/10 border border-white/15 text-slate-100 rounded-bl-sm'
                          }`}
                        >
                          <p className="text-[10px] font-bold opacity-80">
                            {m.senderName} ({m.senderRole === 'buyer' ? 'Buyer' : 'Owner'})
                          </p>
                          <p className="leading-relaxed">{m.text}</p>
                          {m.suggestedFineAmount !== undefined && (
                            <p className="font-mono-num text-[11px] font-black text-teal-300 pt-0.5">
                              Proposed Settlement: ₹{m.suggestedFineAmount.toLocaleString('en-IN')}
                            </p>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500 font-mono-num mt-0.5">{m.timestamp}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Pay Agreed Fine CTA (for Buyer after Agreement) */}
              {activeCase &&
                activeCase.status === 'Agreed' &&
                (activeCase.agreedFineAmount || 0) > 0 &&
                isBuyerInActiveCase &&
                onPayAgreedFine && (
                  <div className="p-3 rounded-xl bg-teal-500/15 border border-teal-400/35 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-teal-200 flex items-center gap-1.5">
                        <Handshake className="w-4 h-4" /> Mutual Fine Agreed: ₹{activeCase.agreedFineAmount}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={finePaymentMethod}
                          onChange={(e) => setFinePaymentMethod(e.target.value as PaymentMethod)}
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
                            onPayAgreedFine({
                              actionType: 'Fine',
                              resourceId: activeCase.resourceId,
                              resourceName: activeCase.resourceName,
                              amountInr: activeCase.agreedFineAmount || 0,
                              paymentMethod: finePaymentMethod,
                              fineTxId: activeCase.transactionId,
                            })
                          }
                          className="px-3.5 py-1.5 rounded-lg gradient-btn text-white font-bold flex items-center gap-1.5"
                        >
                          <Wallet className="w-3.5 h-3.5" /> Confirm Mutual Fine ₹{activeCase.agreedFineAmount}
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-amber-200/90">
                      Online payment is coming soon — settle agreed fines mutually via Campus Handover or direct deal.
                    </p>
                  </div>
                )}

              {activeCase && activeCase.status === 'Paid' && (
                <div className="p-3 rounded-xl bg-teal-500/15 border border-teal-400/35 text-xs text-teal-200 font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Settlement completed (₹{activeCase.agreedFineAmount ?? 0}). Case closed mutually.
                </div>
              )}

              {/* Message & Fine Proposal Composer */}
              {activeCase && activeCase.status !== 'Paid' && (
                <form onSubmit={handleSendChat} className="space-y-2 pt-2 border-t border-white/10">
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="number"
                      min={0}
                      value={proposedFineInput}
                      onChange={(e) => setProposedFineInput(e.target.value)}
                      placeholder="Propose ₹ (optional)"
                      className="w-36 px-3 py-2 rounded-xl bg-white/5 border border-amber-400/30 text-xs text-white font-mono-num"
                    />
                    <input
                      required
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Message counterpart privately about condition or settlement..."
                      className="flex-1 min-w-[180px] px-3.5 py-2 rounded-xl bg-white/5 border border-purple-400/25 text-xs text-white"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl gradient-btn text-xs font-bold text-white flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" /> Send
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400 flex items-center gap-1">
                    <ShieldAlert className="w-3 h-3 text-rose-300 shrink-0" />
                    Mutual direct buyer ↔ owner settlement policy applies; do not escalate private rental disputes to the website creators.
                  </p>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
