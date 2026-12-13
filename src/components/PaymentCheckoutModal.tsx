import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Handshake,
  Megaphone,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PaymentCheckoutRequest, PaymentMethod, PaymentOrder } from '../types';

export type { PaymentCheckoutRequest };

const HANDOVER_METHODS: Array<{
  method: PaymentMethod;
  title: string;
  subtitle: string;
}> = [
  {
    method: 'Cash on Campus Handover',
    title: 'Cash on Campus Handover',
    subtitle: 'Reserve now and pay in person when collecting on campus',
  },
  {
    method: 'Mutual Deal (Settle with Owner)',
    title: 'Mutual Deal (Settle with Owner)',
    subtitle: 'Coordinate handover & direct settlement directly with seller',
  },
];

export default function PaymentCheckoutModal({
  request,
  onClose,
  onSuccess,
}: {
  request: PaymentCheckoutRequest | null;
  onClose: () => void;
  onSuccess?: (txId?: string) => void;
}) {
  const { user, createPaymentOrder } = useApp();

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>(
    request?.paymentMethod || 'Cash on Campus Handover'
  );
  const [phoneInput, setPhoneInput] = useState('');
  const [whatsappInput, setWhatsappInput] = useState('');
  const [phase, setPhase] = useState<'ready' | 'initiating' | 'success' | 'error'>('ready');
  const [activeOrder, setActiveOrder] = useState<PaymentOrder | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (request) {
      const initialMethod =
        request.paymentMethod === 'Mutual Deal (Settle with Owner)'
          ? 'Mutual Deal (Settle with Owner)'
          : 'Cash on Campus Handover';
      setSelectedMethod(initialMethod);
      setPhoneInput(request.buyerPhone || user?.phone || '');
      setWhatsappInput(request.buyerWhatsapp || user?.whatsapp || request.buyerPhone || user?.phone || '');
      setPhase('ready');
      setActiveOrder(null);
      setErrorMsg('');
    }
  }, [request, user]);

  if (!request) return null;

  const needsContact = request.actionType !== 'Fine';
  const effectivePhone = phoneInput.trim();
  const effectiveWhatsapp = (whatsappInput || phoneInput).trim();
  const sellerName = request.sellerName || 'PSG iTech Seller';

  const handleConfirmHandover = async () => {
    if (needsContact && (!effectivePhone || !effectiveWhatsapp)) {
      setErrorMsg('Please enter your Phone and WhatsApp number so the seller can coordinate campus handover.');
      return;
    }

    setErrorMsg('');
    setPhase('initiating');

    const result = await createPaymentOrder({
      actionType: request.actionType,
      resourceId: request.resourceId,
      paymentMethod: selectedMethod,
      negotiationId: request.negotiationId,
      fineTxId: request.fineTxId,
      rentalDays: request.rentalDays,
      rentWeeks: request.rentWeeks,
      rentReturnDate: request.rentReturnDate,
      rentMutualNote: request.rentMutualNote,
      buyerPhone: effectivePhone,
      buyerWhatsapp: effectiveWhatsapp,
    });

    if (!result.ok || !result.order) {
      setPhase('error');
      setErrorMsg(result.error || 'Could not confirm campus handover order.');
      return;
    }

    setActiveOrder(result.order);
    setPhase('success');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="glass-card-strong rounded-3xl w-full max-w-lg p-5 sm:p-6 border border-purple-400/35 space-y-4 my-6 relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-purple-500/30 text-white"
          aria-label="Close checkout"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="pr-8">
          <span className="text-[11px] font-bold uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" /> Campus Handover Checkout · {request.actionType}
          </span>
          <h2 className="text-xl font-black text-white mt-1 line-clamp-1">{request.resourceName}</h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Seller: <strong className="text-white">{sellerName}</strong>
            {request.sellerDepartment ? ` (${request.sellerDepartment})` : ''}
          </p>
        </div>

        {/* Announcement: Online Payment Coming Soon */}
        <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-100 flex items-start gap-2.5">
          <Megaphone className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-amber-200">Online Payment is Coming Soon!</p>
            <p className="text-[11px] text-amber-100/85 mt-0.5 leading-relaxed">
              Online payments are currently disabled. Please confirm your order below and settle directly with{' '}
              <strong>{sellerName}</strong> via Cash on Campus Handover or Mutual Deal.
            </p>
          </div>
        </div>

        {/* Amount Summary */}
        <div className="p-4 rounded-2xl bg-[#0A081C] border border-purple-400/30 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400">
              {request.negotiationId ? 'Final Agreed Price (Negotiated)' : 'Final Amount Due on Handover'}
            </p>
            {request.listedPriceInr && request.listedPriceInr > request.amountInr && (
              <p className="text-[11px] text-slate-400 line-through font-mono-num">
                Listed ₹{request.listedPriceInr.toLocaleString('en-IN')}
              </p>
            )}
            {(request.rentalDays || request.rentWeeks) && (
              <p className="text-[11px] text-amber-300 mt-0.5">
                Duration: {request.rentalDays ? `${request.rentalDays} Day(s)` : `${request.rentWeeks} Week(s)`}
              </p>
            )}
          </div>
          <p className="text-2xl font-black text-teal-300 font-mono-num">
            ₹{request.amountInr.toLocaleString('en-IN')}
          </p>
        </div>

        {phase === 'ready' || phase === 'initiating' || phase === 'error' ? (
          <div className="space-y-4">
            {/* Handover Settlement Options */}
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Select Campus Settlement Option
              </p>
              <div className="space-y-2">
                {HANDOVER_METHODS.map((opt) => (
                  <button
                    key={opt.method}
                    type="button"
                    disabled={phase === 'initiating'}
                    onClick={() => setSelectedMethod(opt.method)}
                    className={`w-full p-3 rounded-2xl border text-left flex items-center gap-3 transition ${
                      selectedMethod === opt.method
                        ? 'bg-teal-500/20 border-teal-400 text-white shadow-md shadow-teal-500/10'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:border-purple-400/35'
                    }`}
                  >
                    <div className="p-2 rounded-xl bg-white/10 text-teal-300 shrink-0">
                      {opt.method === 'Cash on Campus Handover' ? (
                        <Wallet className="w-4 h-4" />
                      ) : (
                        <Handshake className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">{opt.title}</p>
                      <p className="text-[11px] text-slate-400">{opt.subtitle}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {needsContact && (!request.buyerPhone || !request.buyerWhatsapp) && (
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Your Phone *</label>
                  <input
                    required
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Phone number"
                    className="w-full px-3 py-2 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">WhatsApp *</label>
                  <input
                    required
                    type="tel"
                    value={whatsappInput}
                    onChange={(e) => setWhatsappInput(e.target.value)}
                    placeholder="WhatsApp number"
                    className="w-full px-3 py-2 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white font-mono-num"
                  />
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-100 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="button"
              disabled={phase === 'initiating'}
              onClick={handleConfirmHandover}
              className="w-full py-3.5 rounded-2xl gradient-btn text-white font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {phase === 'initiating' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Confirming Order...
                </>
              ) : (
                <>
                  <Handshake className="w-4 h-4" /> Confirm {selectedMethod} · ₹
                  {request.amountInr.toLocaleString('en-IN')}
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="p-5 rounded-2xl bg-teal-500/15 border border-teal-400/40 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-teal-300 mx-auto" />
            <h3 className="text-lg font-black text-white">
              {request.actionType === 'Fine' ? 'Damage Fine Settled!' : 'Reserved / Pending Handover!'}
            </h3>
            <p className="text-xs text-slate-200 leading-relaxed">
              {request.actionType === 'Fine' ? (
                <>
                  Your settlement for <strong>{request.resourceName}</strong> is recorded under{' '}
                  <strong>{selectedMethod}</strong>.
                </>
              ) : (
                <>
                  <strong>{request.resourceName}</strong> is now reserved for you under{' '}
                  <strong>{selectedMethod}</strong>. Meet <strong>{sellerName}</strong> on campus (Phone/WhatsApp in
                  your Dashboard) — the seller will press <strong>Confirm Handover</strong> once handed over in person.
                </>
              )}
            </p>
            {activeOrder && (
              <div className="p-2.5 rounded-xl bg-black/35 text-[11px] font-mono-num text-slate-300 space-y-0.5">
                <div>Order ID: {activeOrder.id}</div>
                <div>Seller: {activeOrder.sellerName}</div>
                <div>Amount: ₹{activeOrder.amountInr.toLocaleString('en-IN')}</div>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                onSuccess?.(activeOrder?.transactionId);
                onClose();
              }}
              className="w-full py-3 rounded-xl gradient-btn text-white font-bold text-xs"
            >
              Done &amp; View in Dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
