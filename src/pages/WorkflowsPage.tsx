import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Gift,
  Repeat,
  Clock,
  PlusCircle,
  AlertTriangle,
  CheckCircle2,
  MessageSquarePlus,
  Pencil,
  Phone,
  MessageCircle,
  Camera,
  Video,
  X,
  ShieldAlert,
  Sparkles,
  Loader2,
  ScanEye,
  Box,
  Megaphone,
} from 'lucide-react';
import { useApp, readJsonSafe } from '../context/AppContext';
import { DEPARTMENTS, ASSETS, calculateRecommendedPrice, formatWhatsAppLink } from '../data/mockData';
import ResourceCard from '../components/ResourceCard';
import MediationHub from '../components/MediationHub';
import PaymentCheckoutModal, { type PaymentCheckoutRequest } from '../components/PaymentCheckoutModal';
import type {
  AcademicYear,
  AiImageRecognitionResult,
  DepartmentCode,
  PaymentMethod,
  ResourceAction,
  ResourceCondition,
  ResourceItem,
} from '../types';

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 960;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => resolve(String(reader.result));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}
export function UploadResourcePage() {
  const { user, categories, addOrUpdateResource, resources, updateResourceStatus, deleteResource, showToast, apiFetch } = useApp();
  const [params] = useSearchParams();

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [uploadedVideos, setUploadedVideos] = useState<string[]>([]);
  const [recognizingImage, setRecognizingImage] = useState(false);
  const [aiRecognition, setAiRecognition] = useState<AiImageRecognitionResult | null>(null);
  const [aiRecognitionError, setAiRecognitionError] = useState('');
  const [form, setForm] = useState({
    name: '',
    description: '',
    category: categories[0],
    imageUrl: '',
    secondImageUrl: '',
    videoUrl: '',
    originalPrice: 1200,
    price: 590,
    negotiable: true,
    rentPeriodUnit: 'week' as 'week' | 'month',
    rentMaxDuration: 'Up to 1 Semester',
    damageFineAmount: 300,
    damageFinePolicy:
      'Renting is dealt mutually between buyer and seller. If any damage occurs when returning the resource to the owner, the buyer must pay the damage fine to the owner.',
    sellerPhone: user?.phone || '',
    sellerWhatsapp: user?.whatsapp || '',
    condition: 'Good' as ResourceCondition,
    department: (user?.department || 'CSE') as DepartmentCode,
    academicYear: (user?.academicYear || '2nd Year') as AcademicYear,
    semester: user?.semester || 'Sem 4',
    quantity: 1,
    action: (params.get('action') as ResourceAction) || 'Sell',
    borrowDuration: '14 Days',
    borrowConditions: 'Return clean and functional on PSG iTech campus.',
    availabilityWindow: 'Available Immediately',
    deposit: 200,
    exchangeFor: '',
  });

  useEffect(() => {
    const editParam = params.get('edit');
    if (editParam) {
      const target = resources.find((r) => r.id === editParam);
      if (target) {
        loadForEdit(target);
        return;
      }
    }
    const act = params.get('action') as ResourceAction | null;
    if (act && ['Sell', 'Rent', 'Donate', 'Borrow', 'Exchange'].includes(act)) {
      setForm((f) => ({
        ...f,
        action: act,
        price: act === 'Donate' || act === 'Borrow' || act === 'Exchange' ? 0 : act === 'Rent' ? 120 : f.price || 590,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const recommendedPrice = calculateRecommendedPrice(form.originalPrice);
  const invalidPrice =
    Number(form.originalPrice) < 0 ||
    !Number.isFinite(Number(form.originalPrice)) ||
    ((form.action === 'Sell' || form.action === 'Rent') &&
      (!Number.isFinite(Number(form.price)) || Number(form.price) <= 0));
  const aboveRecommended = form.action === 'Sell' && !invalidPrice && Number(form.originalPrice) > 0 && Number(form.price) > recommendedPrice;
  const studentSavings = Math.max(
    0,
    Number(form.originalPrice) - (form.action === 'Sell' || form.action === 'Rent' ? Number(form.price) : 0)
  );

  const myListings = resources.filter(
    (r) => user && (r.sellerId === user.id || r.sellerEmail?.toLowerCase() === user.email.toLowerCase())
  );

  const runAiImageRecognition = async (imageSrc: string) => {
    if (!imageSrc) {
      showToast('Please upload or select a photo first for AI recognition.', 'error');
      return;
    }
    setRecognizingImage(true);
    setAiRecognitionError('');
    try {
      const res = await apiFetch('/api/ai/recognize-image', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: imageSrc,
          categories,
        }),
      });
      const data = await readJsonSafe<{
        ok?: boolean;
        error?: string;
        recognition?: AiImageRecognitionResult;
      }>(res);
      if (!res.ok || !data?.ok || !data?.recognition) {
        const msg = data?.error || 'AI Image Recognition could not identify the photo.';
        setAiRecognitionError(msg);
        showToast(msg, 'error');
      } else {
        const rec = data.recognition as AiImageRecognitionResult;
        setAiRecognition(rec);
        setForm((prev) => ({
          ...prev,
          name: rec.name || prev.name,
          category: rec.category || prev.category,
          condition: rec.condition || prev.condition,
          department: rec.department || prev.department,
          description: rec.description || prev.description,
          originalPrice: rec.estimatedMrp || prev.originalPrice,
          price:
            prev.action === 'Donate' || prev.action === 'Borrow' || prev.action === 'Exchange'
              ? 0
              : prev.action === 'Rent'
              ? Math.max(50, Math.round((rec.suggestedResalePrice || 400) * 0.25))
              : rec.suggestedResalePrice || prev.price,
        }));
        showToast(`AI identified "${rec.name}" and auto-filled listing details!`);
      }
    } catch {
      setAiRecognitionError('Could not connect to AI Image Recognition service.');
    } finally {
      setRecognizingImage(false);
    }
  };

  const handlePhotoFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const processed = await Promise.all(files.slice(0, 5).map(compressImageToDataUrl));
    setUploadedPhotos((prev) => [...prev, ...processed].slice(0, 6));
    showToast(`${processed.length} photo${processed.length > 1 ? 's' : ''} attached. Running AI Image Recognition...`);
    e.target.value = '';
    if (processed[0]) {
      void runAiImageRecognition(processed[0]);
    }
  };

  const handleVideoFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    showToast('To keep Firestore listings fast under 1MB, please paste a YouTube or Google Drive Video URL in the Video URL box below.', 'error');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    const images: string[] = [...uploadedPhotos];
    if (form.imageUrl.trim()) images.push(form.imageUrl.trim());
    if (form.secondImageUrl.trim()) images.push(form.secondImageUrl.trim());
    const videos: string[] = [...uploadedVideos];
    if (form.videoUrl.trim()) videos.push(form.videoUrl.trim());

    const ok = await addOrUpdateResource({
      id: editingId,
      name: form.name,
      description: form.description,
      category: form.category,
      images: images.length > 0 ? images : undefined,
      videos: videos.length > 0 ? videos : undefined,
      originalPrice: form.originalPrice,
      price: form.price,
      negotiable: form.negotiable,
      rentPeriodUnit: form.action === 'Rent' ? form.rentPeriodUnit : undefined,
      rentMaxDuration: form.action === 'Rent' ? form.rentMaxDuration : undefined,
      damageFineAmount: form.action === 'Rent' ? form.damageFineAmount : undefined,
      damageFinePolicy: form.action === 'Rent' ? form.damageFinePolicy : undefined,
      sellerPhone: form.sellerPhone,
      sellerWhatsapp: form.sellerWhatsapp,
      condition: form.condition,
      department: form.department,
      academicYear: form.academicYear,
      semester: form.semester,
      quantity: form.quantity,
      action: form.action,
      borrowDuration: form.borrowDuration,
      borrowConditions: form.borrowConditions,
      availabilityWindow: form.availabilityWindow,
      deposit: form.deposit,
      exchangeFor: form.exchangeFor,
    });
    setSubmitting(false);

    if (ok) {
      setEditingId(undefined);
      setUploadedPhotos([]);
      setUploadedVideos([]);
      setForm((f) => ({ ...f, name: '', description: '', imageUrl: '', secondImageUrl: '', videoUrl: '' }));
    }
  };

  const loadForEdit = (r: ResourceItem) => {
    setEditingId(r.id);
    setUploadedPhotos(r.images || []);
    setUploadedVideos(r.videos || []);
    setForm({
      name: r.name,
      description: r.description,
      category: r.category,
      imageUrl: '',
      secondImageUrl: '',
      videoUrl: '',
      originalPrice: r.originalPrice,
      price: r.price,
      negotiable: r.negotiable ?? true,
      rentPeriodUnit: r.rentPeriodUnit || 'week',
      rentMaxDuration: r.rentMaxDuration || 'Up to 1 Semester',
      damageFineAmount: r.damageFineAmount ?? 300,
      damageFinePolicy:
        r.damageFinePolicy ||
        'If the rented resource is returned damaged, the buyer must pay the damage fine to the seller.',
      sellerPhone: r.sellerPhone || user?.phone || '',
      sellerWhatsapp: r.sellerWhatsapp || user?.whatsapp || '',
      condition: r.condition,
      department: r.department,
      academicYear: r.academicYear,
      semester: r.semester,
      quantity: r.quantity,
      action: r.action,
      borrowDuration: r.borrowDuration || '14 Days',
      borrowConditions: r.borrowConditions || '',
      availabilityWindow: r.availabilityWindow || '',
      deposit: r.deposit || 0,
      exchangeFor: r.exchangeFor || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="pt-28 pb-16 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
      <div className="glass-card-strong rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-teal-300">
              PSG iTech Exclusive · Flexible Affordable Student Pricing
            </p>
            <h1 className="text-3xl font-black text-white mt-1">
              {editingId ? 'Edit Resource Listing' : 'Sell, Rent, Lend, Swap, or Donate a Resource'}
            </h1>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-teal-500/10 border border-teal-400/35 text-xs text-teal-100 font-mono-num">
            <strong>Seller Freedom:</strong> Set your own price freely (no min/max limits · Negotiable) ·{' '}
            <strong>Rent</strong> by week/month · Donate ₹0 for <strong>2× Green Points</strong>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid md:grid-cols-2 gap-5 text-sm">
          <div className="space-y-3">
            <input
              required
              placeholder="Resource Name (e.g., Arduino Uno Kit, Casio fx-991EX)"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-4 py-3 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white"
            />
            <textarea
              required
              rows={3}
              placeholder="Describe condition, accessories included, and campus handover spot..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-4 py-3 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white"
            />
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-4 py-3 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white text-xs"
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            {/* Photo & Video Upload Section */}
            <div className="p-3.5 rounded-2xl bg-[#0A081C] border border-purple-400/25 space-y-3">
              <p className="text-xs font-bold text-purple-200">Upload Photos &amp; Demo Videos of Your Resource</p>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="cursor-pointer p-3 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-dashed border-purple-400/45 flex flex-col items-center justify-center gap-1 text-center transition">
                  <Camera className="w-5 h-5 text-purple-300" />
                  <span className="text-xs font-bold text-white">Upload Photos</span>
                  <span className="text-[10px] text-slate-400">JPG, PNG, WEBP</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoFiles}
                    className="hidden"
                  />
                </label>

                <label className="cursor-pointer p-3 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-dashed border-teal-400/45 flex flex-col items-center justify-center gap-1 text-center transition">
                  <Video className="w-5 h-5 text-teal-300" />
                  <span className="text-xs font-bold text-white">Upload Video</span>
                  <span className="text-[10px] text-slate-400">MP4, MOV, WEBM</span>
                  <input
                    type="file"
                    accept="video/*"
                    multiple
                    onChange={handleVideoFiles}
                    className="hidden"
                  />
                </label>
              </div>

              {(uploadedPhotos.length > 0 || uploadedVideos.length > 0) && (
                <div className="flex flex-wrap gap-2">
                  {uploadedPhotos.map((src, idx) => (
                    <div key={`p-${idx}`} className="relative w-16 h-16 rounded-xl overflow-hidden border border-purple-400/40">
                      <img src={src} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setUploadedPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/75 text-white hover:bg-rose-600"
                        aria-label="Remove photo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {uploadedVideos.map((src, idx) => (
                    <div key={`v-${idx}`} className="relative w-24 h-16 rounded-xl overflow-hidden border border-teal-400/45 bg-black">
                      <video src={src} className="w-full h-full object-cover" muted />
                      <span className="absolute bottom-0.5 left-1 px-1 rounded bg-black/70 text-[9px] text-teal-300 font-bold">
                        VIDEO
                      </span>
                      <button
                        type="button"
                        onClick={() => setUploadedVideos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/75 text-white hover:bg-rose-600"
                        aria-label="Remove video"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  placeholder="Or paste Image URL (optional)"
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs"
                />
                <input
                  placeholder="Or paste Video URL (optional)"
                  value={form.videoUrl}
                  onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs"
                />
              </div>

              {(uploadedPhotos.length > 0 || form.imageUrl.trim()) && (
                <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-400/30 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-teal-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> AI Image Recognition
                    </span>
                    <button
                      type="button"
                      disabled={recognizingImage}
                      onClick={() => runAiImageRecognition(uploadedPhotos[0] || form.imageUrl.trim())}
                      className="px-3 py-1.5 rounded-lg gradient-btn text-white font-bold flex items-center gap-1.5 disabled:opacity-60"
                    >
                      {recognizingImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ScanEye className="w-3.5 h-3.5" />
                      )}
                      {recognizingImage ? 'Recognizing Photo...' : 'AI Recognize Photo & Auto-Fill'}
                    </button>
                  </div>
                  {aiRecognitionError && (
                    <p className="text-rose-300 text-[11px]">{aiRecognitionError}</p>
                  )}
                  {aiRecognition && (
                    <div className="space-y-1 text-[11px] text-slate-200 pt-1 border-t border-white/10">
                      <p>
                        <strong className="text-teal-200">Detected:</strong> {aiRecognition.name} ·{' '}
                        <span className="text-purple-200">{aiRecognition.department}</span> ·{' '}
                        <span className="text-amber-200">{aiRecognition.condition}</span>
                      </p>
                      {aiRecognition.detectedItems.length > 0 && (
                        <p className="text-slate-300">
                          Visible parts: {aiRecognition.detectedItems.join(', ')}
                        </p>
                      )}
                      <p className="text-slate-400">{aiRecognition.conditionNotes}</p>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="text-slate-400 self-center">Quick sample photos:</span>
                {Object.entries(ASSETS).map(([label, path]) => (
                  <button
                    type="button"
                    key={label}
                    onClick={() => setUploadedPhotos((prev) => (prev.includes(path) ? prev : [...prev, path]))}
                    className="px-2 py-0.5 rounded-lg bg-white/5 hover:bg-purple-500/25 text-purple-200 capitalize"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {/* Action Mode Selector */}
            <div className="grid grid-cols-5 gap-1.5">
              {(['Sell', 'Rent', 'Donate', 'Borrow', 'Exchange'] as ResourceAction[]).map((act) => (
                <button
                  type="button"
                  key={act}
                  onClick={() =>
                    setForm({
                      ...form,
                      action: act,
                      price:
                        act === 'Donate' || act === 'Borrow' || act === 'Exchange'
                          ? 0
                          : act === 'Rent'
                          ? Math.max(50, Math.min(250, form.price || 120))
                          : form.price || 590,
                    })
                  }
                  className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                    form.action === act
                      ? 'gradient-btn text-white border-transparent'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  {act}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-slate-400">Original Retail MRP (₹, optional)</label>
                <input
                  type="number"
                  min={0}
                  value={form.originalPrice}
                  onChange={(e) => setForm({ ...form, originalPrice: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-2.5 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white font-mono-num"
                />
              </div>

              {form.action === 'Sell' ? (
                <div>
                  <label className="text-[11px] text-teal-300 font-semibold font-mono-num">
                    Your Selling Price (₹ · Set Any Price)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                    className={`w-full mt-1 px-3 py-2.5 rounded-xl bg-[#0A081C] border text-white font-mono-num ${
                      invalidPrice ? 'border-rose-500' : 'border-purple-400/25'
                    }`}
                  />
                </div>
              ) : form.action === 'Rent' ? (
                <div>
                  <label className="text-[11px] text-indigo-300 font-semibold font-mono-num">
                    Rental Rate (₹/{form.rentPeriodUnit})
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                    className={`w-full mt-1 px-3 py-2.5 rounded-xl bg-[#0A081C] border text-white font-mono-num ${
                      invalidPrice ? 'border-rose-500' : 'border-indigo-400/35'
                    }`}
                  />
                </div>
              ) : form.action === 'Borrow' ? (
                <div>
                  <label className="text-[11px] text-cyan-300">Refundable Deposit (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.deposit}
                    onChange={(e) => setForm({ ...form, deposit: Number(e.target.value) })}
                    className="w-full mt-1 px-3 py-2.5 rounded-xl bg-[#0A081C] border border-cyan-400/30 text-white font-mono-num"
                  />
                </div>
              ) : form.action === 'Exchange' ? (
                <div>
                  <label className="text-[11px] text-pink-300">Wanted in Return</label>
                  <input
                    placeholder="e.g., Arduino / Drawing Pad"
                    value={form.exchangeFor}
                    onChange={(e) => setForm({ ...form, exchangeFor: e.target.value })}
                    className="w-full mt-1 px-3 py-2.5 rounded-xl bg-[#0A081C] border border-pink-400/30 text-white text-xs"
                  />
                </div>
              ) : (
                <div className="flex items-end">
                  <div className="w-full py-2.5 px-3 rounded-xl bg-teal-500/20 border border-teal-400/40 text-xs font-bold text-teal-200 text-center font-mono-num">
                    ₹0 FREE · +100 Green Points
                  </div>
                </div>
              )}
            </div>

            {(form.action === 'Sell' || form.action === 'Rent') && (
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.negotiable}
                  onChange={(e) => setForm({ ...form, negotiable: e.target.checked })}
                  className="accent-teal-400"
                />
                Allow PSG iTech buyers to send price negotiation offers
              </label>
            )}

            {form.action === 'Rent' && (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/30 space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-300 block mb-1">Billing Unit</label>
                    <select
                      value={form.rentPeriodUnit}
                      onChange={(e) => setForm({ ...form, rentPeriodUnit: e.target.value as 'week' | 'month' })}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white"
                    >
                      <option value="week">Per Week</option>
                      <option value="month">Per Month</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-300 block mb-1">Max Duration</label>
                    <input
                      placeholder="e.g. 1 Semester"
                      value={form.rentMaxDuration}
                      onChange={(e) => setForm({ ...form, rentMaxDuration: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-300 block mb-1">Deposit (₹)</label>
                    <input
                      type="number"
                      min={0}
                      placeholder="Deposit ₹"
                      value={form.deposit}
                      onChange={(e) => setForm({ ...form, deposit: Number(e.target.value) })}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-amber-300 font-semibold block mb-1">Damage Fine (₹)</label>
                    <input
                      type="number"
                      min={0}
                      placeholder="Fine ₹"
                      value={form.damageFineAmount}
                      onChange={(e) => setForm({ ...form, damageFineAmount: Number(e.target.value) })}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#0A081C] border border-amber-400/40 text-xs text-white font-mono-num"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-amber-200 flex items-start gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                  <span>
                    Mutual Rental &amp; Return Damage Fine: You and the buyer deal mutually on rental terms. If any
                    damage occurs when returning the resource to you (the owner), the buyer must pay a fine of{' '}
                    <strong className="font-mono-num">₹{form.damageFineAmount}</strong> to you.
                  </span>
                </p>
              </div>
            )}

            {form.action === 'Borrow' && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Duration (e.g. 14 Days)"
                  value={form.borrowDuration}
                  onChange={(e) => setForm({ ...form, borrowDuration: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white"
                />
                <input
                  placeholder="Borrowing conditions"
                  value={form.borrowConditions}
                  onChange={(e) => setForm({ ...form, borrowConditions: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white"
                />
              </div>
            )}

            {invalidPrice ? (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Please enter a valid positive price greater than ₹0 (and non-negative MRP).
                </span>
              </div>
            ) : aboveRecommended ? (
              <p className="text-xs text-amber-300 font-mono-num">
                Optional Tip: ₹{recommendedPrice} (60% of MRP) sells fastest, or list at your chosen price of ₹{form.price}.
              </p>
            ) : (
              <p className="text-xs text-teal-300 font-mono-num">
                Fellow PSG iTech student saves ₹{studentSavings.toLocaleString('en-IN')} compared to retail MRP.
              </p>
            )}

            <div className="grid grid-cols-4 gap-2">
              <select
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value as DepartmentCode })}
                className="px-2 py-2.5 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d.code} value={d.code}>{d.code}</option>
                ))}
              </select>
              <select
                value={form.academicYear}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value as AcademicYear })}
                className="px-2 py-2.5 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white"
              >
                {(['1st Year', '2nd Year', '3rd Year', '4th Year'] as AcademicYear[]).map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
              <select
                value={form.condition}
                onChange={(e) => setForm({ ...form, condition: e.target.value as ResourceCondition })}
                className="px-2 py-2.5 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white"
              >
                {(['Like New', 'Good', 'Usable'] as ResourceCondition[]).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                className="px-2 py-2.5 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white font-mono-num"
                placeholder="Qty"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-purple-200 block mb-1">Seller Phone Number (Required)</label>
                <input
                  required
                  type="tel"
                  placeholder="+91 98422 XXXXX"
                  value={form.sellerPhone}
                  onChange={(e) => setForm({ ...form, sellerPhone: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0A081C] border border-purple-400/25 text-xs text-white font-mono-num"
                />
              </div>
              <div>
                <label className="text-[11px] text-teal-300 block mb-1">Seller WhatsApp Number (Required)</label>
                <input
                  required
                  type="tel"
                  placeholder="+91 98422 XXXXX"
                  value={form.sellerWhatsapp}
                  onChange={(e) => setForm({ ...form, sellerWhatsapp: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0A081C] border border-teal-400/25 text-xs text-white font-mono-num"
                />
              </div>
            </div>

            {(form.action === 'Sell' || form.action === 'Rent') && (
              <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-start gap-2.5 text-xs text-amber-100">
                <Megaphone className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-amber-200">Online Payment is Coming Soon!</p>
                  <p className="text-[11px] text-amber-100/85 mt-0.5 leading-relaxed">
                    Buyers currently reserve and settle Sell &amp; Rent orders directly via Cash on Campus Handover or Mutual Deal using your Phone &amp; WhatsApp above.
                  </p>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={invalidPrice}
                className="flex-1 py-3.5 rounded-xl gradient-btn font-bold text-white flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <PlusCircle className="w-4 h-4" />
                {editingId ? 'Save Listing Changes' : 'Publish to All 10 PSG iTech Departments'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => setEditingId(undefined)}
                  className="px-4 py-3.5 rounded-xl bg-white/10 text-xs font-bold text-white"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </form>
      </div>

      {/* Manage Listings */}
      <div className="glass-card rounded-3xl p-6">
        <h2 className="text-xl font-bold text-white mb-4">Manage Your Uploaded Listings ({myListings.length})</h2>
        {myListings.length === 0 ? (
          <p className="text-sm text-slate-400">
            Listings you publish appear here so you can edit, pause, mark as completed/sold, or delete them.
          </p>
        ) : (
          <div className="space-y-3">
            {myListings.map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-2xl bg-[#0A081C] border border-white/10 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-white text-sm">{r.name}</p>
                  <p className="text-xs text-slate-400 font-mono-num">
                    {r.action} · {r.price === 0 ? 'FREE' : `₹${r.price}`} · Status: {r.status} · Views: {r.views}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => loadForEdit(r)}
                    className="px-3 py-1.5 rounded-lg bg-purple-500/20 text-purple-200 flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => updateResourceStatus(r.id, r.status === 'Paused' ? 'Available' : 'Paused')}
                    className="px-3 py-1.5 rounded-lg bg-white/10 text-slate-200"
                  >
                    {r.status === 'Paused' ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateResourceStatus(r.id, r.status === 'Sold' ? 'Available' : 'Sold')}
                    className={`px-3 py-1.5 rounded-lg font-bold ${
                      r.status === 'Sold' ? 'bg-amber-500/20 text-amber-200' : 'bg-teal-500/20 text-teal-300'
                    }`}
                  >
                    {r.status === 'Sold' ? 'Relist' : 'Mark Sold'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteResource(r.id)}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function DonatePage({ onSelectResource }: { onSelectResource: (item: ResourceItem) => void }) {
  const { resources, transactions, updateTransactionStatus } = useApp();
  const donations = resources.filter((r) => r.action === 'Donate');
  const donationTxs = transactions.filter((t) => t.type === 'Donate');

  return (
    <div className="pt-28 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
      <div className="glass-card-strong rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row justify-between items-center gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-300">
            <Gift className="w-4 h-4" /> PASS IT ON · FREE DONATION HUB
          </p>
          <h1 className="text-3xl font-black text-white mt-1">Free Student Donations (₹0)</h1>
          <p className="text-sm text-slate-300 mt-1">
            Open to students across all 10 departments. Earn +100 Green Points when you pass on unused resources.
          </p>
        </div>
        <Link to="/upload?action=Donate" className="px-6 py-3 rounded-xl gradient-btn text-xs font-bold text-white whitespace-nowrap">
          + Donate a Resource
        </Link>
      </div>

      {donations.length === 0 ? (
        <div className="glass-card rounded-3xl p-10 text-center space-y-2">
          <p className="text-base font-bold text-white">No free donations uploaded yet</p>
          <p className="text-xs text-slate-400">Donate an unused book, lab coat, or instrument for ₹0 to earn 2× Green Points.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {donations.map((d) => (
            <ResourceCard key={d.id} item={d} onSelect={onSelectResource} />
          ))}
        </div>
      )}

      <div className="glass-card rounded-3xl p-6">
        <h2 className="text-xl font-bold text-white mb-4">Donation Handover Requests (Simulated)</h2>
        {donationTxs.length === 0 ? (
          <p className="text-sm text-slate-400">Request any free item above to track approval and handover here.</p>
        ) : (
          <div className="space-y-3">
            {donationTxs.map((tx) => (
              <div key={tx.id} className="p-4 rounded-2xl bg-[#0A081C] border border-teal-500/20 flex flex-wrap justify-between items-center gap-3">
                <div>
                  <p className="font-bold text-white text-sm">{tx.resourceName}</p>
                  <p className="text-xs text-slate-400">
                    {tx.fromDept} → {tx.toDept} · Status: <strong className="text-teal-300">{tx.status}</strong>
                  </p>
                  <div className="flex flex-wrap gap-3 mt-1 text-[11px] font-mono-num">
                    {tx.buyerPhone && (
                      <a href={`tel:${tx.buyerPhone.replace(/\s+/g, '')}`} className="text-purple-300 hover:underline inline-flex items-center gap-1">
                        <Phone className="w-3 h-3" /> Buyer: {tx.buyerPhone}
                      </a>
                    )}
                    {tx.buyerWhatsapp && (
                      <a href={formatWhatsAppLink(tx.buyerWhatsapp)} target="_blank" rel="noreferrer" className="text-emerald-300 hover:underline inline-flex items-center gap-1">
                        <MessageCircle className="w-3 h-3" /> Buyer WA: {tx.buyerWhatsapp}
                      </a>
                    )}
                    {tx.sellerPhone && (
                      <a href={`tel:${tx.sellerPhone.replace(/\s+/g, '')}`} className="text-cyan-300 hover:underline inline-flex items-center gap-1">
                        <Phone className="w-3 h-3" /> Donor: {tx.sellerPhone}
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => updateTransactionStatus(tx.id, 'Accepted (Simulated)')}
                    className="px-3 py-1.5 rounded-lg bg-teal-500/20 text-teal-200"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTransactionStatus(tx.id, 'Rejected (Simulated)')}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-200"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTransactionStatus(tx.id, 'Handover Confirmed (Simulated)')}
                    className="px-3 py-1.5 rounded-lg gradient-btn text-white font-bold"
                  >
                    Confirm Handover
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ExchangePage({ onSelectResource }: { onSelectResource: (item: ResourceItem) => void }) {
  const { resources, transactions, createTransaction, updateTransactionStatus } = useApp();
  const swaps = resources.filter((r) => r.action === 'Exchange');
  const swapTxs = transactions.filter((t) => t.type === 'Exchange');
  const [counterOfferMap, setCounterOfferMap] = useState<Record<string, string>>({});

  return (
    <div className="pt-28 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
      <div className="glass-card-strong rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row justify-between items-center gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-pink-300">
            <Repeat className="w-4 h-4" /> SWAP IT · BARTER EXCHANGE SYSTEM
          </p>
          <h1 className="text-3xl font-black text-white mt-1">Cross-Department Resource Exchange</h1>
          <p className="text-sm text-slate-300 mt-1">
            Trade kits, electronics, and design tools directly with zero money—make counteroffers and confirm handovers.
          </p>
        </div>
        <Link to="/upload?action=Exchange" className="px-6 py-3 rounded-xl gradient-btn text-xs font-bold text-white whitespace-nowrap">
          + Post Exchange Listing
        </Link>
      </div>

      {swaps.length === 0 ? (
        <div className="glass-card rounded-3xl p-10 text-center space-y-2">
          <p className="text-base font-bold text-white">No exchange listings posted yet</p>
          <p className="text-xs text-slate-400">List a kit, tool, or material you want to swap with another PSG iTech student.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {swaps.map((s) => (
            <div key={s.id} className="glass-card rounded-3xl p-5 space-y-4">
              <ResourceCard item={s} onSelect={onSelectResource} />
              <div className="p-3 rounded-xl bg-[#0A081C] border border-pink-500/25 text-xs text-pink-200">
                <strong>Wanted in return:</strong> {s.exchangeFor || 'Any useful technical/design gear'}
              </div>
              <div className="flex gap-2">
                <input
                  value={counterOfferMap[s.id] || ''}
                  onChange={(e) => setCounterOfferMap({ ...counterOfferMap, [s.id]: e.target.value })}
                  placeholder="Propose your item or counteroffer..."
                  className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    createTransaction(s, 'Exchange', {
                      counterOffer: counterOfferMap[s.id] || 'Open to matching item',
                    });
                    setCounterOfferMap({ ...counterOfferMap, [s.id]: '' });
                  }}
                  className="px-4 py-2 rounded-xl gradient-btn text-xs font-bold text-white whitespace-nowrap"
                >
                  Propose Swap
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="glass-card rounded-3xl p-6">
        <h2 className="text-xl font-bold text-white mb-4">Active Exchange Offers &amp; Counteroffers (Simulated)</h2>
        <div className="space-y-3">
          {swapTxs.map((tx) => (
            <div key={tx.id} className="p-4 rounded-2xl bg-[#0A081C] border border-pink-500/20 flex flex-wrap justify-between items-center gap-3">
              <div>
                <p className="font-bold text-white text-sm">{tx.resourceName}</p>
                <p className="text-xs text-slate-400">
                  Offer: {tx.counterOffer || 'Direct Swap'} · Status: <strong className="text-pink-300">{tx.status}</strong>
                </p>
                <div className="flex flex-wrap gap-3 mt-1 text-[11px] font-mono-num">
                  {tx.buyerPhone && (
                    <a href={`tel:${tx.buyerPhone.replace(/\s+/g, '')}`} className="text-purple-300 hover:underline inline-flex items-center gap-1">
                      <Phone className="w-3 h-3" /> Proposer: {tx.buyerPhone}
                    </a>
                  )}
                  {tx.sellerWhatsapp && (
                    <a href={formatWhatsAppLink(tx.sellerWhatsapp)} target="_blank" rel="noreferrer" className="text-emerald-300 hover:underline inline-flex items-center gap-1">
                      <MessageCircle className="w-3 h-3" /> Owner WA: {tx.sellerWhatsapp}
                    </a>
                  )}
                </div>
              </div>
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => updateTransactionStatus(tx.id, 'Offer Accepted (Simulated)')}
                  className="px-3 py-1.5 rounded-lg bg-teal-500/20 text-teal-200"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => updateTransactionStatus(tx.id, 'Counteroffer Sent (Simulated)')}
                  className="px-3 py-1.5 rounded-lg bg-purple-500/20 text-purple-200"
                >
                  Counteroffer
                </button>
                <button
                  type="button"
                  onClick={() => updateTransactionStatus(tx.id, 'Handover Confirmed (Simulated)')}
                  className="px-3 py-1.5 rounded-lg gradient-btn text-white font-bold"
                >
                  Confirm Handover
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BorrowPage({ onSelectResource }: { onSelectResource: (item: ResourceItem) => void }) {
  const {
    user,
    resources,
    transactions,
    updateTransactionStatus,
    updateTransactionReturnCheck,
    chargeDamageFine,
    showToast,
    apiFetch,
  } = useApp();
  const rentable = resources.filter((r) => r.action === 'Rent');
  const borrowable = resources.filter((r) => r.action === 'Borrow');
  const borrowAndRentTxs = transactions.filter((t) => t.type === 'Borrow' || t.type === 'Rent');
  const [fineInputs, setFineInputs] = useState<Record<string, { amount: number; note: string }>>({});
  const [payMethodMap, setPayMethodMap] = useState<Record<string, PaymentMethod>>({});
  const [aiCheckingId, setAiCheckingId] = useState<string | null>(null);
  const [aiCheckErrorMap, setAiCheckErrorMap] = useState<Record<string, string>>({});
  const [mediationTxId, setMediationTxId] = useState<string | null>(null);
  const [checkoutReq, setCheckoutReq] = useState<PaymentCheckoutRequest | null>(null);

  const handleReturnCheckPhoto = async (
    txId: string,
    field: 'handoverPhoto' | 'returnPhoto',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageToDataUrl(file);
    await updateTransactionReturnCheck(txId, { [field]: dataUrl });
    showToast(field === 'handoverPhoto' ? 'Seller handover photo updated.' : 'Buyer return photo attached.');
    e.target.value = '';
  };

  const runAiReturnVerification = async (
    txId: string,
    resourceName: string,
    handoverPhoto: string,
    returnPhoto: string,
    handoverNotes?: string
  ) => {
    if (!handoverPhoto || !returnPhoto) {
      showToast('Please ensure both the Seller Handover photo and Buyer Return photo are attached.', 'error');
      return;
    }
    setAiCheckingId(txId);
    setAiCheckErrorMap((prev) => ({ ...prev, [txId]: '' }));
    try {
      const res = await apiFetch('/api/ai/compare-return', {
        method: 'POST',
        body: JSON.stringify({
          resourceName,
          handoverNotes: handoverNotes || '',
          originalImage: handoverPhoto,
          returnImage: returnPhoto,
        }),
      });
      const data = await readJsonSafe<{
        ok?: boolean;
        error?: string;
        report?: import('../types').AiReturnCheckResult;
      }>(res);
      if (!res.ok || !data?.ok || !data?.report) {
        const msg = data?.error || 'AI Return Verification failed.';
        setAiCheckErrorMap((prev) => ({ ...prev, [txId]: msg }));
        showToast(msg, 'error');
      } else {
        updateTransactionReturnCheck(txId, { aiReturnCheck: data.report });
        showToast(`AI Return Check: ${data.report.verdict}`);
      }
    } catch {
      setAiCheckErrorMap((prev) => ({ ...prev, [txId]: 'Could not reach AI Return Verification service.' }));
    } finally {
      setAiCheckingId(null);
    }
  };

  return (
    <div className="pt-28 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
      <div className="glass-card-strong rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row justify-between items-center gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300">
            <Clock className="w-4 h-4" /> AI SMART RENT &amp; BORROW HUB · MUTUAL BUYER ↔ OWNER ACCESS
          </p>
          <h1 className="text-3xl font-black text-white mt-1">Rent by Period or Borrow Temporarily</h1>
          <p className="text-sm text-slate-300 mt-1">
            AI compares the seller&apos;s handover photo with the buyer&apos;s return photo to verify if the product returns in the same condition. Any damage or fine must be settled mutually between buyer and seller directly.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/3d-inspector" className="px-4 py-3 rounded-xl bg-teal-500/20 border border-teal-400/40 hover:bg-teal-500/30 text-xs font-bold text-teal-200 flex items-center gap-1.5 whitespace-nowrap">
            <Box className="w-4 h-4" /> 3D Kit Inspector
          </Link>
          <Link to="/upload?action=Rent" className="px-5 py-3 rounded-xl gradient-btn text-xs font-bold text-white whitespace-nowrap">
            + Rent Out a Resource
          </Link>
          <Link to="/upload?action=Borrow" className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white whitespace-nowrap">
            + Lend for Free
          </Link>
        </div>
      </div>

      {/* Mandatory Buyer-Seller Mutual Settlement & No Website/Creator Complaint Policy */}
      <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-100 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold text-rose-200">
            Direct Buyer ↔ Seller Settlement Policy (Website &amp; Creators Non-Liability)
          </p>
          <p className="text-slate-200 leading-relaxed">
            If any damage occurs while returning a rented or borrowed resource, the buyer and seller must contact each other directly (using the Phone or WhatsApp buttons below) and settle all deals and damage fines mutually between themselves. Neither the RE:SOURCE website nor the website creators are responsible for damage disputes, and complaints regarding damages or fines must not be made to the website or website creators.
          </p>
        </div>
      </div>

      {rentable.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-extrabold text-white">Available to Rent by Period ({rentable.length})</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {rentable.map((r) => (
              <ResourceCard key={r.id} item={r} onSelect={onSelectResource} />
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-xl font-extrabold text-white">Free Temporary Borrowing ({borrowable.length})</h2>
        {borrowable.length === 0 ? (
          <div className="glass-card rounded-3xl p-8 text-center">
            <p className="text-sm text-slate-400">
              No free borrowable or rentable resources uploaded yet. Click &ldquo;Rent Out a Resource&rdquo; or &ldquo;Lend for Free&rdquo; above to add the first listing!
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {borrowable.map((b) => (
              <ResourceCard key={b.id} item={b} onSelect={onSelectResource} />
            ))}
          </div>
        )}
      </section>

      <div className="glass-card rounded-3xl p-6">
        <h2 className="text-xl font-bold text-white mb-4">Mutual Rental &amp; Borrowing Lifecycle Tracker</h2>
        <div className="space-y-3">
          {borrowAndRentTxs.map((tx) => {
            const current = tx.borrowStatus || 'Requested';
            const res = resources.find((r) => r.id === tx.resourceId);
            const draftFine = fineInputs[tx.id] || { amount: res?.damageFineAmount || 300, note: '' };
            const selectedPay = payMethodMap[tx.id] || 'Mutual Deal (Settle with Owner)';
            const isOwner = Boolean(
              user &&
                (tx.sellerId === user.id ||
                  (tx.sellerEmail && tx.sellerEmail.toLowerCase() === user.email.toLowerCase()))
            );
            const isBuyer = Boolean(
              user &&
                (tx.buyerId === user.id ||
                  (tx.buyerEmail && tx.buyerEmail.toLowerCase() === user.email.toLowerCase()))
            );
            return (
              <div key={tx.id} className="p-4 rounded-2xl bg-[#0A081C] border border-cyan-500/20 space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-3">
                  <div>
                    <p className="font-bold text-white text-sm">
                      <span className="text-xs px-2 py-0.5 rounded bg-indigo-500/25 text-indigo-200 mr-2">{tx.type}</span>
                      {tx.resourceName}
                    </p>
                    <p className="text-xs text-slate-400 font-mono-num mt-1">
                      Owner: <strong className="text-slate-200">{tx.sellerName || tx.counterpartName}</strong> ({tx.fromDept}) ↔ Buyer:{' '}
                      <strong className="text-slate-200">{tx.buyerName || 'Student'}</strong> ({tx.toDept})
                      {tx.rentDuration ? ` · Period: ${tx.rentDuration}` : ''}
                      {tx.amount ? ` · ₹${tx.amount}` : ''}
                      {' · '}Return by: {tx.returnDate || '2026-12-12'} · Status:{' '}
                      <strong className="text-cyan-300">{current}</strong>
                    </p>
                    {tx.note && (
                      <p className="text-xs text-amber-200/90 mt-1">
                        Mutual Note: &ldquo;{tx.note}&rdquo;
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2 mt-2 text-[11px] font-mono-num">
                      {tx.sellerPhone && (
                        <a
                          href={`tel:${tx.sellerPhone.replace(/\s+/g, '')}`}
                          className="px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 text-purple-100 inline-flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3" /> Call Owner: {tx.sellerPhone}
                        </a>
                      )}
                      {(tx.sellerWhatsapp || tx.sellerPhone) && (
                        <a
                          href={formatWhatsAppLink(
                            tx.sellerWhatsapp || tx.sellerPhone,
                            `Hi ${tx.sellerName || tx.counterpartName}, regarding rental of "${tx.resourceName}".`
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3" /> WA Owner
                        </a>
                      )}
                      {tx.buyerPhone && (
                        <a
                          href={`tel:${tx.buyerPhone.replace(/\s+/g, '')}`}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-100 inline-flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3" /> Call Buyer: {tx.buyerPhone}
                        </a>
                      )}
                      {(tx.buyerWhatsapp || tx.buyerPhone) && (
                        <a
                          href={formatWhatsAppLink(
                            tx.buyerWhatsapp || tx.buyerPhone,
                            `Hi ${tx.buyerName || 'Student'}, regarding returning "${tx.resourceName}".`
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3" /> WA Buyer
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {(['Available', 'Requested', 'Borrowed', 'Returned'] as const).map((st) => (
                      <button
                        type="button"
                        key={st}
                        onClick={() => updateTransactionStatus(tx.id, st === 'Returned' ? 'Returned to Owner' : st, st)}
                        className={`px-3 py-1.5 rounded-lg transition ${
                          current === st ? 'bg-cyan-400 text-slate-950 font-bold' : 'bg-white/10 text-slate-300 hover:bg-white/15'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. AI Smart Borrowing & Returning Condition Verification */}
                <div className="pt-2 border-t border-white/10 space-y-3 text-xs">
                  {(() => {
                    const origPhoto = tx.handoverPhoto || res?.images?.[0] || '';
                    const retPhoto = tx.returnPhoto || '';
                    const isChecking = aiCheckingId === tx.id;
                    const errText = aiCheckErrorMap[tx.id];
                    return (
                      <div className="p-3.5 rounded-2xl bg-[#110E28] border border-cyan-400/25 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                            <ScanEye className="w-4 h-4" /> AI Smart Borrowing &amp; Returning Check
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Verifies if returned product matches seller&apos;s handover condition
                          </span>
                        </div>

                        <div className="grid sm:grid-cols-2 gap-3">
                          <div className="p-2.5 rounded-xl bg-black/30 border border-white/10 flex items-center gap-3">
                            {origPhoto ? (
                              <img
                                src={origPhoto}
                                alt="Seller Handover"
                                referrerPolicy="no-referrer"
                                className="w-14 h-14 rounded-lg object-cover shrink-0 border border-purple-400/40"
                              />
                            ) : (
                              <div className="w-14 h-14 rounded-lg bg-white/5 flex items-center justify-center text-[10px] text-slate-400 shrink-0">
                                No Photo
                              </div>
                            )}
                            <div className="space-y-1 min-w-0">
                              <p className="font-semibold text-white">Seller Handover Photo</p>
                              <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 text-purple-200 font-semibold cursor-pointer">
                                <Camera className="w-3 h-3" /> Update Handover Photo
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => handleReturnCheckPhoto(tx.id, 'handoverPhoto', e)}
                                />
                              </label>
                            </div>
                          </div>

                          <div className="p-2.5 rounded-xl bg-black/30 border border-white/10 flex items-center gap-3">
                            {retPhoto ? (
                              <img
                                src={retPhoto}
                                alt="Buyer Return"
                                className="w-14 h-14 rounded-lg object-cover shrink-0 border border-teal-400/40"
                              />
                            ) : (
                              <div className="w-14 h-14 rounded-lg bg-white/5 flex items-center justify-center text-[10px] text-slate-400 shrink-0 text-center px-1">
                                Upload Return
                              </div>
                            )}
                            <div className="space-y-1 min-w-0">
                              <p className="font-semibold text-white">Buyer Return Photo</p>
                              <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-500/20 hover:bg-teal-500/35 text-teal-200 font-semibold cursor-pointer">
                                <Camera className="w-3 h-3" /> {retPhoto ? 'Change Return Photo' : 'Upload Return Photo'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => handleReturnCheckPhoto(tx.id, 'returnPhoto', e)}
                                />
                              </label>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isChecking || !origPhoto || !retPhoto}
                            onClick={() =>
                              runAiReturnVerification(tx.id, tx.resourceName, origPhoto, retPhoto, tx.note || res?.borrowConditions)
                            }
                            className="px-3.5 py-1.5 rounded-xl gradient-btn text-white font-bold flex items-center gap-1.5 disabled:opacity-50"
                          >
                            {isChecking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                            {isChecking ? 'Comparing Photos...' : 'AI Check: Returned as Seller Gave?'}
                          </button>
                          {(!origPhoto || !retPhoto) && (
                            <span className="text-[11px] text-slate-400">
                              Attach Buyer Return photo to run AI condition verification.
                            </span>
                          )}
                        </div>

                        {errText && <p className="text-[11px] text-rose-300">{errText}</p>}

                        {tx.aiReturnCheck && (
                          <div
                            className={`p-3 rounded-xl border space-y-1.5 ${
                              tx.aiReturnCheck.returnedAsGiven
                                ? 'bg-teal-500/15 border-teal-400/40 text-teal-100'
                                : 'bg-amber-500/15 border-amber-400/40 text-amber-100'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold">
                                AI Verdict: {tx.aiReturnCheck.verdict}
                              </span>
                              <span className="font-mono-num font-bold">
                                Condition Match: {tx.aiReturnCheck.similarityScore}% · Checked {tx.aiReturnCheck.checkedAt}
                              </span>
                            </div>
                            <p className="text-slate-200">{tx.aiReturnCheck.summary}</p>
                            {tx.aiReturnCheck.findings.length > 0 && (
                              <ul className="list-disc pl-4 text-[11px] text-slate-300 space-y-0.5">
                                {tx.aiReturnCheck.findings.map((f, i) => (
                                  <li key={i}>{f}</li>
                                ))}
                              </ul>
                            )}
                            <p className="text-[11px] font-semibold text-amber-200 pt-1">
                              Mutual Reference: {tx.aiReturnCheck.suggestedMutualFineRange} — Buyer &amp; seller must contact each other directly and settle mutually; do not complain to the website or website creators.
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {(tx.type === 'Rent' || tx.type === 'Borrow') && (
                  <div className="pt-2 border-t border-white/10 text-xs">
                    {tx.damageFineStatus === 'Paid by Buyer' ? (
                      <p className="text-teal-300 font-semibold font-mono-num">
                        Damage Fine Settled Mutually: ₹{tx.damageFineAmount} paid by buyer to owner via {tx.damageFinePaymentMethod} ({tx.damageNote})
                      </p>
                    ) : tx.damageFineStatus === 'Fine Charged' ? (
                      <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-rose-200">
                            Damage Fine Due to Owner: ₹{tx.damageFineAmount}
                          </p>
                          <p className="text-slate-300 mt-0.5">
                            Damage on Return: {tx.damageNote} · Settle directly between buyer &amp; owner.
                          </p>
                        </div>
                        {(isBuyer || !isOwner) && (
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={selectedPay}
                              onChange={(e) =>
                                setPayMethodMap({ ...payMethodMap, [tx.id]: e.target.value as PaymentMethod })
                              }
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
                                setCheckoutReq({
                                  actionType: 'Fine',
                                  resourceId: tx.resourceId,
                                  resourceName: tx.resourceName,
                                  amountInr: tx.damageFineAmount || 0,
                                  paymentMethod: selectedPay,
                                  fineTxId: tx.id,
                                })
                              }
                              className="px-3.5 py-1.5 rounded-lg gradient-btn text-white font-bold"
                            >
                              Pay Fine ₹{tx.damageFineAmount} to Owner
                            </button>
                          </div>
                        )}
                      </div>
                    ) : isOwner || !isBuyer ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-amber-300 font-semibold flex items-center gap-1">
                          <ShieldAlert className="w-3.5 h-3.5" /> On Return to Owner — Mutual Damage Fine Settlement:
                        </span>
                        <input
                          type="number"
                          min={1}
                          value={draftFine.amount}
                          onChange={(e) =>
                            setFineInputs({
                              ...fineInputs,
                              [tx.id]: { ...draftFine, amount: Number(e.target.value) },
                            })
                          }
                          className="w-24 px-2.5 py-1 rounded-lg bg-white/5 border border-amber-400/30 text-white font-mono-num"
                          placeholder="Fine ₹"
                        />
                        <input
                          value={draftFine.note}
                          onChange={(e) =>
                            setFineInputs({
                              ...fineInputs,
                              [tx.id]: { ...draftFine, note: e.target.value },
                            })
                          }
                          className="flex-1 min-w-[180px] px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-white"
                          placeholder="Describe damage found on return to owner..."
                        />
                        <button
                          type="button"
                          onClick={() => void chargeDamageFine(tx.id, draftFine.amount, draftFine.note)}
                          className="px-3 py-1 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/40 text-amber-200 font-bold"
                        >
                          Report Return Damage &amp; Charge Fine
                        </button>
                        <button
                          type="button"
                          onClick={() => void updateTransactionStatus(tx.id, 'Returned Clean to Owner', 'Returned')}
                          className="px-3 py-1 rounded-lg bg-teal-500/20 hover:bg-teal-500/35 border border-teal-400/35 text-teal-200 font-bold"
                        >
                          Returned Clean
                        </button>
                      </div>
                    ) : (
                      <p className="text-slate-300">
                        Mutual deal active with owner <strong className="text-white">{tx.sellerName || tx.counterpartName}</strong>.
                        Contact each other directly to settle any damage or fine mutually — do not complain to the website or website creators.
                      </p>
                    )}

                    <div className="mt-2 pt-2 border-t border-white/5 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setMediationTxId(tx.id);
                          document.getElementById('mediation-hub')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/35 text-amber-200 font-bold"
                      >
                        Open Mediation Hub &amp; Fine Calculator →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Private Mediation Hub & Fine Calculator */}
      <MediationHub
        initialTransactionId={mediationTxId}
        onPayAgreedFine={(req) => setCheckoutReq(req)}
      />

      <PaymentCheckoutModal
        request={checkoutReq}
        onClose={() => setCheckoutReq(null)}
      />
    </div>
  );
}

export function RequestsBoardPage() {
  const { requests, categories, addRequest, respondToRequest, user } = useApp();
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: categories[0],
    department: (user?.department || 'RAI') as DepartmentCode,
    academicYear: (user?.academicYear || '2nd Year') as AcademicYear,
    budget: 450,
    condition: 'Good',
    urgency: 'Urgent' as 'Urgent' | 'Medium' | 'Normal',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addRequest(form);
    setForm((f) => ({ ...f, title: '', description: '' }));
  };

  return (
    <div className="pt-28 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-8">
      <div className="lg:col-span-5">
        <div className="glass-card-strong rounded-3xl p-6 sticky top-28">
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <MessageSquarePlus className="w-6 h-6 text-pink-400" /> Need It? Request Board
          </h1>
          <p className="text-xs text-slate-400 mt-1 mb-4">
            Our Cross-Department Matching engine compares your request with listings across all 10 departments.
          </p>
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <input
              required
              placeholder="Resource needed (e.g., Scientific Calculator, HC-SR04 Sensors)"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white"
            />
            <textarea
              required
              rows={3}
              placeholder="Describe exact requirements, exam/project timeline..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white"
            />
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl bg-[#0A081C] border border-purple-400/25 text-white"
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value as DepartmentCode })}
                className="px-2 py-2.5 rounded-xl bg-[#0A081C] border border-white/10 text-white"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d.code} value={d.code}>{d.code}</option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })}
                className="px-2 py-2.5 rounded-xl bg-[#0A081C] border border-white/10 text-white font-mono-num"
                placeholder="Budget ₹"
              />
              <select
                value={form.urgency}
                onChange={(e) => setForm({ ...form, urgency: e.target.value as 'Urgent' | 'Medium' | 'Normal' })}
                className="px-2 py-2.5 rounded-xl bg-[#0A081C] border border-white/10 text-white"
              >
                <option>Urgent</option>
                <option>Medium</option>
                <option>Normal</option>
              </select>
            </div>
            <button type="submit" className="w-full py-3 rounded-xl gradient-btn font-bold text-white">
              Broadcast Request to All 10 Departments
            </button>
          </form>
        </div>
      </div>

      <div className="lg:col-span-7 space-y-4">
        <h2 className="text-2xl font-extrabold text-white">Active Campus Requests ({requests.length})</h2>
        {requests.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center">
            <p className="text-sm font-bold text-white">No resource requests yet</p>
            <p className="text-xs text-slate-400 mt-1">Use the form on the left to post your first requirement.</p>
          </div>
        ) : (
          requests.map((r) => (
            <div key={r.id} className="glass-card rounded-2xl p-5 flex flex-col sm:flex-row justify-between gap-4">
              <div>
                <p className="text-xs text-purple-200 font-semibold">
                  {r.department} · <span className="text-rose-300">{r.urgency}</span> · {r.category}
                </p>
                <h3 className="text-lg font-bold text-white mt-1.5">{r.title}</h3>
                <p className="text-sm text-slate-300 mt-1">{r.description}</p>
                <p className="text-xs text-slate-400 mt-2 font-mono-num">
                  By {r.requesterName} ({r.academicYear}) · Budget:{' '}
                  {r.budget === 0 ? 'Borrow / Free' : `≤ ₹${r.budget}`} · {r.responses} responses
                </p>
              </div>
              <button
                type="button"
                onClick={() => respondToRequest(r.id)}
                className="self-start shrink-0 px-4 py-2 rounded-xl gradient-btn text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" /> I Have This
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
