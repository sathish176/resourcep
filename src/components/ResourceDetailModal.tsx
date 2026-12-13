import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  X,
  BadgeCheck,
  Heart,
  Send,
  ShieldAlert,
  TrendingDown,
  Star,
  Layers,
  Handshake,
  CalendarClock,
  Phone,
  MessageCircle,
  CheckCircle2,
  Video,
  Box,
  Pencil,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { formatWhatsAppLink } from '../data/mockData';
import PaymentCheckoutModal from './PaymentCheckoutModal';
import type { PaymentCheckoutRequest, ResourceItem } from '../types';

interface ResourceDetailModalProps {
  item: ResourceItem | null;
  onClose: () => void;
}

const RENT_DAY_PRESETS = [
  { label: '1 Day', days: 1 },
  { label: '3 Days', days: 3 },
  { label: '7 Days (1 Wk)', days: 7 },
  { label: '14 Days (2 Wks)', days: 14 },
  { label: '30 Days (1 Mo)', days: 30 },
];

export default function ResourceDetailModal({ item, onClose }: ResourceDetailModalProps) {
  const {
    user,
    resources,
    wishlist,
    negotiations,
    toggleWishlist,
    createTransaction,
    submitNegotiation,
    respondNegotiation,
    sendMessage,
    addReport,
    addReview,
    trackView,
    updateResourceStatus,
    showToast,
  } = useApp();

  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const [imgError, setImgError] = useState(false);
  const [msgText, setMsgText] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [counterOffer, setCounterOffer] = useState('');
  const [negOpen, setNegOpen] = useState(false);
  const [negPrice, setNegPrice] = useState<number>(0);
  const [negNote, setNegNote] = useState('');
  const [buyerCounterPrice, setBuyerCounterPrice] = useState<string>('');
  const [selectedDays, setSelectedDays] = useState<number>(7);
  const [rentMutualNote, setRentMutualNote] = useState('');
  const [rentReturnDate, setRentReturnDate] = useState('');
  const [damageFineAgreed, setDamageFineAgreed] = useState(true);
  const [buyerPhone, setBuyerPhone] = useState(user?.phone || '');
  const [buyerWhatsapp, setBuyerWhatsapp] = useState(user?.whatsapp || '');
  const [checkoutRequest, setCheckoutRequest] = useState<PaymentCheckoutRequest | null>(null);
  const [submittingNonPay, setSubmittingNonPay] = useState(false);

  // Always read latest version of the resource from context so status/reviews update immediately
  const liveItem = item ? resources.find((r) => r.id === item.id) || item : null;

  useEffect(() => {
    if (item) {
      setActiveMediaIdx(0);
      setImgError(false);
      setNegOpen(false);
      setNegPrice(item.price > 0 ? Math.max(1, Math.round(item.price * 0.85)) : 0);
      setNegNote('');
      setBuyerCounterPrice('');
      setSelectedDays(item.rentPeriodUnit === 'month' ? 30 : 7);
      setRentMutualNote('');
      setRentReturnDate('');
      setDamageFineAgreed(true);
      setBuyerPhone(user?.phone || '');
      setBuyerWhatsapp(user?.whatsapp || '');
      setCheckoutRequest(null);
      void trackView(item.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  if (!liveItem) return null;

  const isSold = liveItem.status === 'Sold';
  const isReserved = liveItem.status === 'Reserved';
  const isRented = liveItem.status === 'Rented';
  const isPaused = liveItem.status === 'Paused';
  const isUnavailable = isSold || isReserved || isRented || isPaused || liveItem.quantity <= 0;
  const isOwner = Boolean(
    user &&
      (liveItem.sellerId === user.id ||
        (liveItem.sellerEmail && liveItem.sellerEmail.toLowerCase() === user.email.toLowerCase()))
  );
  const isWishlisted = wishlist.includes(liveItem.id);
  const savings =
    liveItem.originalPrice > 0 && liveItem.action === 'Sell'
      ? Math.max(0, liveItem.originalPrice - liveItem.price)
      : 0;
  const mediaList = [
    ...liveItem.images.map((src) => ({ type: 'image' as const, src })),
    ...(liveItem.videos || []).map((src) => ({ type: 'video' as const, src })),
  ];
  const activeMedia = mediaList[activeMediaIdx] || mediaList[0];

  const cleanDays = Math.max(1, Math.min(365, Math.floor(Number(selectedDays) || 1)));
  const calcRentalTotal = (unitPrice: number) => {
    const perDay = liveItem.rentPeriodUnit === 'month' ? unitPrice / 30 : unitPrice / 7;
    return Math.max(1, Math.round(perDay * cleanDays));
  };
  const totalRentCost = liveItem.action === 'Rent' ? calcRentalTotal(liveItem.price) : 0;
  const damageFineAmount = liveItem.damageFineAmount || 300;
  const needsPayment = !isUnavailable && (liveItem.action === 'Sell' || liveItem.action === 'Rent') && liveItem.price > 0;

  // Buyer's active negotiation for this listing
  const myNegotiation = user
    ? negotiations.find(
        (n) =>
          n.resourceId === liveItem.id &&
          (n.buyerId === user.id || n.buyerEmail?.toLowerCase() === user.email.toLowerCase()) &&
          !n.purchasedTxId
      )
    : undefined;

  const acceptedNegotiationId =
    myNegotiation?.status === 'Accepted' && myNegotiation.agreedPrice ? myNegotiation.id : undefined;
  const effectiveUnitPrice = acceptedNegotiationId ? myNegotiation!.agreedPrice! : liveItem.price;
  const effectiveCheckoutAmount =
    liveItem.action === 'Rent' ? calcRentalTotal(effectiveUnitPrice) : effectiveUnitPrice;
  const listedCheckoutAmount =
    liveItem.action === 'Rent' ? calcRentalTotal(liveItem.price) : liveItem.price;

  const openCheckoutWithValidation = (amountInr: number, negotiationId?: string) => {
    if (liveItem.action === 'Rent' && !damageFineAgreed) {
      showToast('Please accept the mutual rental damage policy before booking.', 'error');
      return;
    }
    setCheckoutRequest({
      actionType: liveItem.action === 'Rent' ? 'Rent' : 'Purchase',
      resourceId: liveItem.id,
      resourceName: liveItem.name,
      sellerName: liveItem.sellerName,
      sellerEmail: liveItem.sellerEmail,
      sellerDepartment: liveItem.department,
      listedPriceInr: listedCheckoutAmount,
      amountInr,
      paymentMethod: liveItem.action === 'Rent' ? 'Mutual Deal (Settle with Owner)' : 'Cash on Campus Handover',
      negotiationId,
      rentalDays: liveItem.action === 'Rent' ? cleanDays : undefined,
      rentWeeks: liveItem.action === 'Rent' ? Math.max(1, Math.round((cleanDays / 7) * 10) / 10) : undefined,
      rentReturnDate: liveItem.action === 'Rent' && rentReturnDate ? rentReturnDate : undefined,
      rentMutualNote: liveItem.action === 'Rent' && rentMutualNote.trim() ? rentMutualNote.trim() : undefined,
      buyerPhone: buyerPhone.trim(),
      buyerWhatsapp: (buyerWhatsapp || buyerPhone).trim(),
    });
  };

  const handlePrimaryAction = async () => {
    if (isOwner) {
      showToast('This is your own listing.', 'error');
      return;
    }
    if (needsPayment) {
      openCheckoutWithValidation(effectiveCheckoutAmount, acceptedNegotiationId);
      return;
    }

    const txType: 'Donate' | 'Borrow' | 'Exchange' =
      liveItem.action === 'Donate'
        ? 'Donate'
        : liveItem.action === 'Exchange'
        ? 'Exchange'
        : 'Borrow';

    setSubmittingNonPay(true);
    const ok = await createTransaction(liveItem, txType, {
      counterOffer: liveItem.action === 'Exchange' ? counterOffer || 'Open to matching item' : undefined,
      returnDate: undefined,
      note: undefined,
      buyerPhone,
      buyerWhatsapp,
    });
    setSubmittingNonPay(false);
    if (ok) {
      onClose();
    }
  };

  const handleNegotiateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await submitNegotiation(liveItem, negPrice, negNote, buyerPhone, buyerWhatsapp);
    if (ok) {
      setNegOpen(false);
      setNegNote('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-4xl glass-card-strong rounded-3xl overflow-hidden relative my-8"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-10 p-2 rounded-full bg-black/60 text-white hover:bg-purple-600 transition"
          aria-label="Close resource details"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid md:grid-cols-2">
          {/* Left Gallery */}
          <div className="bg-[#0B091D] flex flex-col justify-between p-4 gap-3">
            <div className="relative h-64 sm:h-80 rounded-2xl overflow-hidden bg-[#110E28]">
              {activeMedia?.type === 'video' ? (
                <video
                  src={activeMedia.src}
                  controls
                  playsInline
                  className="w-full h-full object-contain bg-black"
                />
              ) : !imgError && activeMedia?.src ? (
                <img
                  src={activeMedia.src}
                  alt={liveItem.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className={`w-full h-full object-cover ${isSold ? 'grayscale-[45%]' : ''}`}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-300">
                  <Layers className="w-10 h-10 text-teal-400 mb-2" />
                  <span className="text-sm font-semibold">{liveItem.name}</span>
                </div>
              )}
              {isSold ? (
                <div className="absolute top-3 left-3 px-3.5 py-1 rounded-full bg-rose-600 text-white text-xs font-black tracking-wider uppercase shadow-lg">
                  SOLD OUT
                </div>
              ) : isReserved ? (
                <div className="absolute top-3 left-3 px-3.5 py-1 rounded-full bg-amber-500 text-slate-950 text-xs font-black tracking-wide shadow-lg">
                  Reserved / Pending handover
                </div>
              ) : isRented ? (
                <div className="absolute top-3 left-3 px-3.5 py-1 rounded-full bg-cyan-500 text-slate-950 text-xs font-black tracking-wide shadow-lg">
                  Rented Out
                </div>
              ) : null}
            </div>
            {mediaList.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {mediaList.map((m, idx) => (
                  <button
                    type="button"
                    key={`${m.type}-${idx}`}
                    onClick={() => {
                      setActiveMediaIdx(idx);
                      setImgError(false);
                    }}
                    className={`relative w-16 h-12 rounded-xl overflow-hidden border transition ${
                      activeMediaIdx === idx ? 'border-purple-400' : 'border-white/10 opacity-65 hover:opacity-100'
                    }`}
                  >
                    {m.type === 'video' ? (
                      <div className="w-full h-full bg-black flex flex-col items-center justify-center text-teal-300">
                        <Video className="w-4 h-4" />
                        <span className="text-[8px] font-bold mt-0.5">VIDEO</span>
                      </div>
                    ) : (
                      <img
                        src={m.src}
                        alt={`${liveItem.name} view ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* Seller Direct Contact Card (Phone & WhatsApp) */}
            <div className="p-3.5 rounded-2xl bg-[#12102E] border border-teal-400/25 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-teal-300">Seller Contact Details</span>
                <span className="text-slate-400">
                  {liveItem.sellerName} ({liveItem.department})
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {liveItem.sellerPhone ? (
                  <a
                    href={`tel:${liveItem.sellerPhone.replace(/\s+/g, '')}`}
                    className="flex-1 min-w-[140px] px-3 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/30 text-white font-semibold flex items-center justify-center gap-1.5 font-mono-num"
                  >
                    <Phone className="w-3.5 h-3.5 text-purple-300" /> {liveItem.sellerPhone}
                  </a>
                ) : (
                  <span className="text-slate-400">Phone on request</span>
                )}
                {(liveItem.sellerWhatsapp || liveItem.sellerPhone) && (
                  <a
                    href={formatWhatsAppLink(
                      liveItem.sellerWhatsapp || liveItem.sellerPhone,
                      `Hi ${liveItem.sellerName}, I'm interested in "${liveItem.name}" on RE:SOURCE PSG iTech.`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 min-w-[140px] px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 font-semibold flex items-center justify-center gap-1.5 font-mono-num"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WA: {liveItem.sellerWhatsapp || liveItem.sellerPhone}
                  </a>
                )}
              </div>
            </div>

            <div className="text-xs text-slate-400 flex items-center justify-between pt-1">
              <span>
                PSG iTech · {liveItem.department} · {liveItem.academicYear} ({liveItem.semester})
              </span>
              <span className={`font-semibold ${isSold ? 'text-rose-400' : 'text-teal-300'}`}>
                {liveItem.status} · Qty {liveItem.quantity}
              </span>
            </div>
          </div>

          {/* Right Contiguous Details */}
          <div className="p-6 space-y-4 max-h-[84vh] overflow-y-auto">
            <div className="flex items-center justify-between text-xs text-purple-300">
              <span>{liveItem.category}</span>
              <div className="flex items-center gap-3">
                <Link
                  to="/3d-inspector"
                  onClick={onClose}
                  className="flex items-center gap-1 text-teal-300 hover:text-teal-200 font-semibold"
                >
                  <Box className="w-3.5 h-3.5" />
                  3D Kit Lab
                </Link>
                <button
                  type="button"
                  onClick={() => toggleWishlist(liveItem.id)}
                  className="flex items-center gap-1 text-pink-400 font-semibold"
                >
                  <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-pink-500' : ''}`} />
                  {isWishlisted ? 'Saved' : 'Wishlist'}
                </button>
              </div>
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold text-white">{liveItem.name}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">{liveItem.description}</p>

            {isSold && (
              <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-rose-300" />
                  This product has been marked as SOLD. Buyers can still rate and review below.
                </span>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => void updateResourceStatus(liveItem.id, 'Available')}
                    className="px-2.5 py-1 rounded-lg bg-white/15 text-white font-bold shrink-0"
                  >
                    Relist
                  </button>
                )}
              </div>
            )}

            {isReserved && (
              <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-100 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold">
                  <CalendarClock className="w-4 h-4 shrink-0 text-amber-300" />
                  Reserved / Pending handover — locked while buyer &amp; seller complete in-person campus handover.
                </span>
                {isOwner && (
                  <Link
                    to="/dashboard"
                    onClick={onClose}
                    className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-bold shrink-0"
                  >
                    Manage Handover
                  </Link>
                )}
              </div>
            )}

            {isRented && (
              <div className="p-3 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 text-xs text-cyan-100 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold">
                  <CalendarClock className="w-4 h-4 shrink-0 text-cyan-300" />
                  Currently Rented
                  {liveItem.rentedDueAtMs
                    ? ` · Due back ${new Date(liveItem.rentedDueAtMs).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}`
                    : ''}
                  .
                </span>
                {isOwner && (
                  <Link
                    to="/dashboard"
                    onClick={onClose}
                    className="px-2.5 py-1 rounded-lg bg-cyan-400 text-slate-950 font-bold shrink-0"
                  >
                    Confirm Return
                  </Link>
                )}
              </div>
            )}

            {/* Price / Rent Summary */}
            <div className="p-4 rounded-2xl bg-[#0A081C] border border-purple-500/25 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-400">
                  {liveItem.action === 'Rent' ? 'Rental Rate' : `Campus Price (${liveItem.action})`}
                </p>
                <div className="flex items-baseline gap-2 font-mono-num mt-0.5">
                  <span className="text-2xl font-black text-white">
                    {liveItem.price === 0
                      ? '₹0 (Free)'
                      : liveItem.action === 'Rent'
                      ? `₹${liveItem.price.toLocaleString('en-IN')}/${liveItem.rentPeriodUnit || 'wk'}`
                      : `₹${liveItem.price.toLocaleString('en-IN')}`}
                  </span>
                  {liveItem.originalPrice > 0 && (
                    <span className="text-xs text-slate-500 line-through">
                      MRP ₹{liveItem.originalPrice.toLocaleString('en-IN')}
                    </span>
                  )}
                </div>
              </div>
              {savings > 0 && (
                <div className="text-right">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-300 font-mono-num">
                    <TrendingDown className="w-3.5 h-3.5" /> Save ₹{savings.toLocaleString('en-IN')}
                  </span>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {liveItem.negotiable ? 'Seller Open to Negotiation' : 'Direct Seller Pricing'}
                  </p>
                </div>
              )}
            </div>

            {/* Active Negotiation Box for Current Buyer */}
            {myNegotiation && !isOwner && !isUnavailable && (
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/35 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-200 flex items-center gap-1.5">
                    <Handshake className="w-4 h-4" /> Your Active Negotiation
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/10 font-bold text-white">
                    {myNegotiation.status}
                  </span>
                </div>
                <div className="flex flex-wrap gap-3 font-mono-num text-[11px]">
                  <span className="text-slate-300">Listed: ₹{myNegotiation.listedPrice}</span>
                  <span className="text-amber-300 font-bold">Your Offer: ₹{myNegotiation.offeredPrice}</span>
                  {myNegotiation.counterPrice && (
                    <span className="text-purple-300 font-bold">Seller Counter: ₹{myNegotiation.counterPrice}</span>
                  )}
                  {myNegotiation.agreedPrice && (
                    <span className="text-teal-300 font-bold">Agreed Price: ₹{myNegotiation.agreedPrice}</span>
                  )}
                </div>

                {myNegotiation.history && myNegotiation.history.length > 0 && (
                  <div className="space-y-1 max-h-28 overflow-y-auto bg-[#0A081C] rounded-xl p-2 border border-white/10">
                    {myNegotiation.history.map((h) => (
                      <div key={h.id} className="text-[11px] flex justify-between gap-2 text-slate-300">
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

                {myNegotiation.status === 'Countered' && myNegotiation.counterPrice && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void respondNegotiation(myNegotiation.id, 'Accepted')}
                      className="px-3 py-1.5 rounded-lg bg-teal-500 text-slate-950 font-bold"
                    >
                      Accept ₹{myNegotiation.counterPrice}
                    </button>
                    <input
                      type="number"
                      min={1}
                      value={buyerCounterPrice}
                      onChange={(e) => setBuyerCounterPrice(e.target.value)}
                      placeholder="New offer ₹"
                      className="w-24 px-2 py-1.5 rounded-lg bg-[#0A081C] border border-white/15 text-white font-mono-num"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Number(buyerCounterPrice);
                        if (!val || val <= 0) {
                          showToast('Enter a valid positive counter-offer in ₹.', 'error');
                          return;
                        }
                        void respondNegotiation(myNegotiation.id, 'Countered', val);
                        setBuyerCounterPrice('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-purple-500/30 text-purple-100 font-bold"
                    >
                      Counter Back
                    </button>
                    <button
                      type="button"
                      onClick={() => void respondNegotiation(myNegotiation.id, 'Declined')}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/25 text-rose-200 font-bold"
                    >
                      Decline
                    </button>
                  </div>
                )}

                {myNegotiation.status === 'Accepted' && myNegotiation.agreedPrice && (
                  <button
                    type="button"
                    onClick={() =>
                      openCheckoutWithValidation(
                        liveItem.action === 'Rent'
                          ? calcRentalTotal(myNegotiation.agreedPrice!)
                          : myNegotiation.agreedPrice!,
                        myNegotiation.id
                      )
                    }
                    className="w-full py-2.5 rounded-xl gradient-btn text-white font-bold"
                  >
                    {liveItem.action === 'Rent' ? 'Reserve Rental' : 'Buy Now'} at Agreed Price ₹
                    {(liveItem.action === 'Rent'
                      ? calcRentalTotal(myNegotiation.agreedPrice)
                      : myNegotiation.agreedPrice
                    ).toLocaleString('en-IN')}
                  </button>
                )}
              </div>
            )}

            {/* Mutual Rent Deal & Return Damage Policy (Days Selector) */}
            {!isUnavailable && liveItem.action === 'Rent' && (
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/30 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-amber-200 flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4" /> Select Rental Duration (Days) · Buyer ↔ Owner
                  </p>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-100 font-semibold">
                    Deal Mutually with {liveItem.sellerName}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {RENT_DAY_PRESETS.map((p) => (
                    <button
                      type="button"
                      key={p.days}
                      onClick={() => setSelectedDays(p.days)}
                      className={`py-2 px-2 rounded-xl border text-center transition text-[11px] ${
                        cleanDays === p.days
                          ? 'bg-amber-400 text-slate-950 font-bold border-amber-300'
                          : 'bg-[#0A081C] border-white/10 text-slate-200 hover:border-amber-400/50'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-amber-200 block mb-1">Custom Days (1–365)</label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={selectedDays}
                      onChange={(e) => setSelectedDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-[#0A081C] border border-amber-400/35 text-white text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-amber-200 block mb-1">Agreed Return Date (Optional)</label>
                    <input
                      type="date"
                      value={rentReturnDate}
                      onChange={(e) => setRentReturnDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-[#0A081C] border border-white/15 text-white text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-amber-200 block mb-1">Mutual Terms / Pickup Note</label>
                    <input
                      value={rentMutualNote}
                      onChange={(e) => setRentMutualNote(e.target.value)}
                      placeholder="e.g. Lab Block pickup"
                      className="w-full px-2.5 py-1.5 rounded-xl bg-[#0A081C] border border-white/15 text-white text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-between items-center pt-1 font-mono-num text-amber-100">
                  <span>Total Rent ({cleanDays} Day{cleanDays === 1 ? '' : 's'}):</span>
                  <strong>
                    ₹{totalRentCost.toLocaleString('en-IN')} (+ ₹{liveItem.deposit || 0} refundable deposit)
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-[11px] text-rose-100 space-y-1.5">
                  <p className="font-bold text-rose-200 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    Return Damage Fine Policy: ₹{damageFineAmount.toLocaleString('en-IN')}
                  </p>
                  <p className="text-slate-200">
                    {liveItem.damageFinePolicy ||
                      'Renting is dealt mutually between buyer and seller. If any damage occurs when returning the resource to the owner, the buyer and seller must contact each other directly and settle deals and fines mutually within themselves — without complaining to the website or website creators.'}
                  </p>
                  <label className="flex items-start gap-2 pt-0.5 cursor-pointer font-semibold text-white">
                    <input
                      type="checkbox"
                      checked={damageFineAgreed}
                      onChange={(e) => setDamageFineAgreed(e.target.checked)}
                      className="accent-rose-400 mt-0.5"
                    />
                    <span>
                      I agree to deal mutually with the owner, pay the damage fine (₹{damageFineAmount}) to the owner if damaged on return, and settle any damage or fine directly with the owner without complaining to the website or website creators.
                    </span>
                  </label>
                </div>
              </div>
            )}

            {liveItem.action === 'Borrow' && (
              <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-400/25 text-xs text-cyan-100 space-y-1">
                <p>
                  <strong>Duration:</strong> {liveItem.borrowDuration || '14 Days'} · <strong>Deposit:</strong> ₹
                  {liveItem.deposit || 0} (Refundable)
                </p>
                {liveItem.borrowConditions && (
                  <p>
                    <strong>Conditions:</strong> {liveItem.borrowConditions}
                  </p>
                )}
              </div>
            )}

            {!isUnavailable && liveItem.action === 'Exchange' && (
              <div className="space-y-2">
                <p className="text-xs text-pink-200">
                  <strong>Looking to swap for:</strong> {liveItem.exchangeFor || 'Open to cross-department offers'}
                </p>
                <input
                  value={counterOffer}
                  onChange={(e) => setCounterOffer(e.target.value)}
                  placeholder="Propose your item for swap (optional)..."
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-pink-400/25 text-xs text-white"
                />
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="flex items-center gap-1.5">
                Contributor: <strong className="text-white">{liveItem.sellerName}</strong>
                {liveItem.verified && <BadgeCheck className="w-4 h-4 text-teal-400" />}
                <span className="text-amber-300 font-semibold">· ★ {liveItem.sellerRating}</span>
              </span>
              <span>
                Condition: <strong>{liveItem.condition}</strong>
              </span>
            </div>

            {/* Contact Inputs ONLY shown inline for non-paid Borrow/Donate/Exchange if missing on profile */}
            {!isUnavailable && !isOwner && !needsPayment && (!user?.phone || !user?.whatsapp) && (
              <div className="p-3 rounded-2xl bg-[#0A081C] border border-purple-500/20 space-y-2 text-xs">
                <p className="font-semibold text-purple-200">
                  Your Contact Numbers (Shared with {liveItem.sellerName} to coordinate pickup)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="tel"
                    placeholder="Your Phone Number"
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white font-mono-num"
                  />
                  <input
                    type="tel"
                    placeholder="Your WhatsApp Number"
                    value={buyerWhatsapp}
                    onChange={(e) => setBuyerWhatsapp(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-white/5 border border-teal-400/25 text-white font-mono-num"
                  />
                </div>
              </div>
            )}

            {/* Primary CTA + Negotiate + Owner Actions */}
            <div className="flex flex-wrap gap-2">
              {!isOwner && (
                <button
                  type="button"
                  disabled={isUnavailable || submittingNonPay}
                  onClick={() => void handlePrimaryAction()}
                  className="flex-1 min-w-[200px] py-3.5 px-4 rounded-xl gradient-btn font-bold text-sm text-white disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isSold
                    ? 'Product Sold Out'
                    : isReserved
                    ? 'Reserved / Pending handover'
                    : isRented
                    ? 'Currently Rented'
                    : isPaused
                    ? 'Listing Paused'
                    : submittingNonPay
                    ? 'Submitting...'
                    : liveItem.action === 'Sell'
                    ? `Buy Now ₹${effectiveCheckoutAmount.toLocaleString('en-IN')}${
                        acceptedNegotiationId ? ' (Agreed Price)' : ''
                      }`
                    : liveItem.action === 'Rent'
                    ? `Rent Now ₹${effectiveCheckoutAmount.toLocaleString('en-IN')} (${cleanDays}d)`
                    : liveItem.action === 'Donate'
                    ? 'Request Free Donation'
                    : liveItem.action === 'Borrow'
                    ? `Request to Borrow (${liveItem.borrowDuration || '14 Days'})`
                    : 'Propose Exchange Swap'}
                </button>
              )}
              {!isUnavailable && !isOwner && (liveItem.action === 'Sell' || liveItem.action === 'Rent') && (
                <button
                  type="button"
                  onClick={() => setNegOpen(!negOpen)}
                  className="py-3 px-4 rounded-xl bg-white/10 hover:bg-purple-500/30 border border-purple-400/35 text-xs font-bold text-purple-100 flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Handshake className="w-4 h-4 text-teal-300" /> Negotiate Price
                </button>
              )}
              {isOwner && (
                <Link
                  to={`/upload?edit=${encodeURIComponent(liveItem.id)}`}
                  onClick={onClose}
                  className="py-3 px-4 rounded-xl bg-purple-500/25 hover:bg-purple-500/40 border border-purple-400/35 text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" /> Edit Listing
                </Link>
              )}
              {isOwner && !isUnavailable && (
                <button
                  type="button"
                  onClick={() => void updateResourceStatus(liveItem.id, 'Sold')}
                  className="py-3 px-3.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/35 text-xs font-bold text-rose-200 whitespace-nowrap"
                >
                  Mark Sold
                </button>
              )}
            </div>

            {/* Price Negotiation Panel */}
            {negOpen && !isUnavailable && !isOwner && (
              <form
                onSubmit={(e) => void handleNegotiateSubmit(e)}
                className="p-3.5 rounded-2xl bg-[#0A081C] border border-teal-400/35 space-y-2.5 text-xs"
              >
                <p className="font-bold text-teal-300">
                  Make a Price Negotiation Offer to {liveItem.sellerName}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Your Offer (₹)</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={negPrice}
                      onChange={(e) => setNegPrice(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-white/5 border border-purple-400/30 text-white font-mono-num"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-[11px] text-slate-400 block mb-1">Message to Seller</label>
                    <input
                      value={negNote}
                      onChange={(e) => setNegNote(e.target.value)}
                      placeholder="e.g. Can we settle near Library Block?"
                      className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white"
                    />
                  </div>
                </div>
                <button type="submit" className="w-full py-2 rounded-xl bg-teal-500 text-slate-950 font-bold">
                  Send Negotiation Offer &amp; Share Contact
                </button>
              </form>
            )}

            {/* Direct Contact Seller Chat */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(`${liveItem.sellerName} (${liveItem.department})`, msgText);
                setMsgText('');
              }}
              className="flex gap-2"
            >
              <input
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder={`In-app chat with ${liveItem.sellerName}...`}
                className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" /> Chat
              </button>
            </form>

            {/* Interactive Rating & Reviews */}
            <div className="pt-3 border-t border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-purple-200">
                  Ratings &amp; Reviews ({liveItem.reviews?.length || 0})
                </p>
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1 font-mono-num">
                  <Star className="w-3.5 h-3.5 fill-amber-300" /> {liveItem.sellerRating} / 5.0
                </span>
              </div>
              {liveItem.reviews?.map((rev) => (
                <div key={rev.id} className="p-2.5 rounded-xl bg-white/5 text-xs">
                  <div className="flex justify-between text-slate-300">
                    <strong>
                      {rev.author} ({rev.department})
                    </strong>
                    <span className="text-amber-300 flex items-center gap-0.5 font-mono-num">
                      <Star className="w-3 h-3 fill-amber-300" /> {rev.rating}/5
                    </span>
                  </div>
                  <p className="text-slate-400 mt-1">{rev.text}</p>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void addReview(liveItem.id, reviewRating, reviewText);
                  setReviewText('');
                }}
                className="space-y-2 bg-white/5 p-3 rounded-2xl"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-300 font-semibold">Rate this product &amp; seller:</span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        type="button"
                        key={n}
                        onClick={() => setReviewRating(n)}
                        className="p-0.5 transition hover:scale-110"
                        aria-label={`Rate ${n} stars`}
                      >
                        <Star
                          className={`w-4 h-4 ${
                            n <= reviewRating ? 'fill-amber-300 text-amber-300' : 'text-slate-500'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    required
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                    placeholder="Share your experience with the product & handover..."
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[#0A081C] border border-white/10 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg gradient-btn text-xs font-bold text-white"
                  >
                    Submit Review
                  </button>
                </div>
              </form>
            </div>

            <button
              type="button"
              onClick={() => void addReport(liveItem.name, 'User flagged listing for review')}
              className="text-xs text-slate-500 hover:text-rose-400 flex items-center gap-1"
            >
              <ShieldAlert className="w-3.5 h-3.5" /> Report listing
            </button>
          </div>
        </div>
      </motion.div>

      <PaymentCheckoutModal
        request={checkoutRequest}
        onClose={() => setCheckoutRequest(null)}
        onSuccess={() => {
          setCheckoutRequest(null);
          onClose();
        }}
      />
    </div>
  );
}

