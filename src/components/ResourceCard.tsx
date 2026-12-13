import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Heart, BadgeCheck, ArrowUpRight, Layers, Star, Video, Zap } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ResourceItem } from '../types';

interface ResourceCardProps {
  item: ResourceItem;
  onSelect: (item: ResourceItem) => void;
}

export default function ResourceCard({ item, onSelect }: ResourceCardProps) {
  const { user, wishlist, negotiations, toggleWishlist, openQuickCheckout } = useApp();
  const [imgError, setImgError] = useState(false);
  const isWishlisted = wishlist.includes(item.id);
  const isSold = item.status === 'Sold';
  const isReserved = item.status === 'Reserved';
  const isRented = item.status === 'Rented';
  const isUnavailable = isSold || isReserved || isRented || item.status === 'Paused' || item.quantity <= 0;
  const isOwner = Boolean(
    user &&
      (item.sellerId === user.id ||
        (item.sellerEmail && item.sellerEmail.toLowerCase() === user.email.toLowerCase()))
  );

  const acceptedNegotiation = user
    ? negotiations.find(
        (n) =>
          n.resourceId === item.id &&
          n.status === 'Accepted' &&
          Boolean(n.agreedPrice) &&
          !n.purchasedTxId &&
          (n.buyerId === user.id || n.buyerEmail?.toLowerCase() === user.email.toLowerCase())
      )
    : undefined;

  const effectivePrice = acceptedNegotiation?.agreedPrice ?? item.price;
  const canQuickBuy = !isUnavailable && !isOwner && item.action === 'Sell' && item.price > 0;

  const discountPct =
    item.originalPrice > 0 && item.action === 'Sell'
      ? Math.round(((item.originalPrice - item.price) / item.originalPrice) * 100)
      : 0;

  const modeLabel = isSold
    ? 'SOLD'
    : isReserved
    ? 'Reserved / Pending handover'
    : isRented
    ? 'Rented Out'
    : item.action === 'Sell'
    ? `Resale · ${discountPct}% Off MRP`
    : item.action === 'Rent'
    ? `Rent · ₹${item.price}/${item.rentPeriodUnit || 'wk'}`
    : item.action === 'Donate'
    ? 'Free Donation'
    : item.action === 'Borrow'
    ? `Borrow · ${item.borrowDuration || '14 Days'}`
    : 'Exchange Swap';

  const modeColor = isSold
    ? 'text-rose-300 font-extrabold'
    : isReserved
    ? 'text-amber-300 font-extrabold'
    : isRented
    ? 'text-cyan-300 font-extrabold'
    : item.action === 'Donate'
    ? 'text-teal-300'
    : item.action === 'Rent'
    ? 'text-amber-300'
    : item.action === 'Borrow'
    ? 'text-cyan-300'
    : item.action === 'Exchange'
    ? 'text-pink-300'
    : 'text-purple-300';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.25 }}
      className={`glass-card rounded-2xl overflow-hidden neon-border-hover flex flex-col group ${
        isSold
          ? 'opacity-85 border-rose-500/35'
          : isReserved
          ? 'border-amber-400/45'
          : isRented
          ? 'border-cyan-400/40'
          : ''
      }`}
    >
      <div className="relative h-48 overflow-hidden bg-[#0E0B24]">
        {!imgError && item.images[0] ? (
          <img
            src={item.images[0]}
            alt={item.name}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgError(true)}
            className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ${
              isSold ? 'grayscale-[45%]' : ''
            }`}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#142B45] via-[#1C1644] to-[#0B091D] flex flex-col items-center justify-center p-4 text-center">
            <Layers className="w-8 h-8 text-teal-400 mb-2" />
            <span className="text-xs font-semibold text-purple-200 line-clamp-2">{item.name}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D0B21]/90 via-black/20 to-transparent" />

        {isSold ? (
          <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-rose-600/95 text-white text-[11px] font-black tracking-wider uppercase shadow-lg">
            SOLD
          </div>
        ) : isReserved ? (
          <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-amber-500/95 text-slate-950 text-[11px] font-black tracking-wide shadow-lg">
            Reserved / Pending handover
          </div>
        ) : isRented ? (
          <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-cyan-500/95 text-slate-950 text-[11px] font-black tracking-wide shadow-lg">
            Rented
          </div>
        ) : item.videos && item.videos.length > 0 ? (
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/70 border border-teal-400/40 text-teal-200 text-[10px] font-bold flex items-center gap-1">
            <Video className="w-3 h-3" /> {item.videos.length} Video
          </div>
        ) : null}

        <div className="absolute top-3 right-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleWishlist(item.id);
            }}
            className="p-2 rounded-full bg-black/55 backdrop-blur-md hover:bg-pink-500/30 transition"
            aria-label="Toggle wishlist"
          >
            <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-pink-500 text-pink-500' : 'text-white'}`} />
          </button>
        </div>

        <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-xs text-slate-200 gap-2">
          <span className="font-semibold truncate">
            {item.department} · {item.academicYear}
          </span>
          <span className={`font-semibold truncate ${modeColor}`}>{modeLabel}</span>
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <p className="text-xs text-slate-400 truncate mb-1">
            {item.category} · {item.condition}
            {!isUnavailable && item.negotiable && (item.action === 'Sell' || item.action === 'Rent') ? ' · Negotiable' : ''}
          </p>
          <h3 className="font-bold text-white text-base leading-snug line-clamp-2 group-hover:text-purple-200 transition-colors">
            {item.name}
          </h3>
        </div>

        <div className="mt-4 pt-3 border-t border-white/10 space-y-2.5">
          <div className="flex items-end justify-between gap-2">
            <div>
              {isSold ? (
                <div className="flex items-baseline gap-2 font-mono-num">
                  <span className="text-sm font-black text-rose-300 uppercase">Sold</span>
                  <span className="text-xs text-slate-500 line-through">₹{item.price.toLocaleString('en-IN')}</span>
                </div>
              ) : isReserved ? (
                <div className="flex items-baseline gap-2 font-mono-num">
                  <span className="text-xs font-black text-amber-300">Reserved</span>
                  <span className="text-xs text-slate-300">₹{effectivePrice.toLocaleString('en-IN')}</span>
                </div>
              ) : isRented ? (
                <div className="flex items-baseline gap-2 font-mono-num">
                  <span className="text-xs font-black text-cyan-300">Rented</span>
                  <span className="text-xs text-slate-300">
                    ₹{effectivePrice.toLocaleString('en-IN')}/{item.rentPeriodUnit || 'wk'}
                  </span>
                </div>
              ) : item.action === 'Sell' ? (
                <div className="flex flex-wrap items-baseline gap-1.5 font-mono-num">
                  <span className="text-lg font-extrabold text-white">₹{effectivePrice.toLocaleString('en-IN')}</span>
                  {acceptedNegotiation?.agreedPrice ? (
                    <span className="text-[10px] font-sans font-bold px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300">
                      Agreed
                    </span>
                  ) : (
                    item.originalPrice > 0 && (
                      <span className="text-xs text-slate-500 line-through">
                        ₹{item.originalPrice.toLocaleString('en-IN')}
                      </span>
                    )
                  )}
                </div>
              ) : item.action === 'Rent' ? (
                <div className="flex items-baseline gap-2 font-mono-num">
                  <span className="text-base font-extrabold text-amber-300">
                    ₹{effectivePrice.toLocaleString('en-IN')}/{item.rentPeriodUnit || 'wk'}
                  </span>
                  <span className="text-[11px] text-slate-400">Dep ₹{item.deposit || 0}</span>
                </div>
              ) : item.action === 'Donate' ? (
                <span className="text-sm font-extrabold text-teal-300 font-mono-num">₹0 · Free Donation</span>
              ) : item.action === 'Borrow' ? (
                <span className="text-xs font-bold text-cyan-300 font-mono-num">
                  Refundable Deposit: ₹{item.deposit || 0}
                </span>
              ) : (
                <span className="text-xs font-bold text-pink-300">Open to Swap</span>
              )}
              <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                <span className="truncate max-w-[125px]">{item.sellerName}</span>
                {item.verified && <BadgeCheck className="w-3.5 h-3.5 text-teal-400 shrink-0" />}
                <span className="inline-flex items-center gap-0.5 text-amber-300 font-mono-num">
                  <Star className="w-3 h-3 fill-amber-300" /> {item.sellerRating}
                </span>
              </p>
            </div>

            {!canQuickBuy && (
              <button
                type="button"
                onClick={() => onSelect(item)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0 ${
                  isSold
                    ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-200'
                    : isReserved
                    ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200'
                    : isRented
                    ? 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200'
                    : 'bg-purple-500/20 hover:bg-purple-600 text-purple-100 hover:text-white'
                }`}
              >
                {isSold
                  ? 'Sold · Reviews'
                  : isReserved
                  ? 'Reserved · Details'
                  : isRented
                  ? 'Rented · Details'
                  : 'View Details'}{' '}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {canQuickBuy && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openQuickCheckout(item)}
                className="flex-1 py-2 px-3 rounded-xl gradient-btn text-xs font-bold text-white flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Zap className="w-3.5 h-3.5" /> Buy Now ₹{effectivePrice.toLocaleString('en-IN')}
              </button>
              <button
                type="button"
                onClick={() => onSelect(item)}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-purple-500/25 text-xs font-semibold text-purple-100 flex items-center gap-1 whitespace-nowrap"
              >
                Details <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
