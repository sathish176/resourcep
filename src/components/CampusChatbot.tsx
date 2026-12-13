import React, { useState, useEffect, useRef } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bot,
  Send,
  X,
  Trash2,
  Sparkles,
  Zap,
  Loader2,
  AlertCircle,
  MessageSquareText,
  Box,
} from 'lucide-react';
import { useApp, readJsonSafe } from '../context/AppContext';

type ChatRoleMode = 'advisor' | 'fast';

interface ChatTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  model?: string;
  roleMode?: ChatRoleMode;
  time: string;
}

const CHAT_STORAGE_PREFIX = 'resource_psgitech_chat_v1_';

export default function CampusChatbot() {
  const { user, apiFetch, resources } = useApp();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [roleMode, setRoleMode] = useState<ChatRoleMode>('advisor');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  const storageKey = user ? `${CHAT_STORAGE_PREFIX}${user.email.toLowerCase()}` : '';

  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatTurn[];
        if (Array.isArray(parsed)) {
          setMessages(parsed);
        }
      } else {
        setMessages([]);
      }
    } catch {
      setMessages([]);
    }
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-30)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, storageKey]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, loading]);

  // Keep the Three.js 3D viewport completely unobstructed
  if (!user || location.pathname === '/3d-inspector') {
    return null;
  }

  const starterPrompts = [
    `Best kits for ${user.department} ${user.academicYear}?`,
    'Find items under ₹500 to buy or rent',
    'Explain rental damage & mutual fine rules',
  ];

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || loading) return;

    setError('');
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      time: nowTime,
    };

    const priorHistory = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userTurn]);
    if (!textOverride) setInput('');
    setLoading(true);

    try {
      const res = await apiFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          history: priorHistory,
          roleId: roleMode,
          userContext: {
            name: user.name,
            department: user.department,
            academicYear: user.academicYear,
          },
          resources: resources
            .filter((r) => r.status === 'Available')
            .slice(0, 30)
            .map((r) => ({
              name: r.name,
              category: r.category,
              department: r.department,
              action: r.action,
              price: r.price,
              rentPeriodUnit: r.rentPeriodUnit || 'week',
              condition: r.condition,
              status: r.status,
              sellerName: r.sellerName,
            })),
        }),
      });

      const data = await readJsonSafe<{
        ok?: boolean;
        reply?: string;
        model?: string;
        error?: string;
      }>(res);

      if (!res.ok || !data?.ok || !data.reply) {
        throw new Error(data?.error || 'Unable to get a response from Gemini.');
      }

      const botTurn: ChatTurn = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: data.reply,
        model: data.model || (roleMode === 'fast' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen'),
        roleMode,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, botTurn]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI Assistant request failed.';
      setError(msg);
      // Roll back the unsent user turn into the input box if nothing was answered
      setMessages((prev) => prev.filter((m) => m.id !== userTurn.id));
      if (!textOverride) setInput(trimmed);
    } finally {
      setLoading(false);
    }
  };

  const clearHistory = () => {
    setMessages([]);
    setError('');
    if (storageKey) {
      localStorage.removeItem(storageKey);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="w-[92vw] max-w-[420px] h-[560px] max-h-[82vh] rounded-3xl bg-[#0B0920]/95 backdrop-blur-xl border border-purple-500/35 shadow-2xl shadow-purple-950/70 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3 bg-gradient-to-r from-[#171236] via-purple-950/90 to-[#0E2B3D] border-b border-purple-400/25 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl gradient-btn flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-white truncate">RE:SOURCE AI Chat</p>
                  <p className="text-[11px] text-teal-300 truncate">
                    Multi-Turn PSG iTech Assistant
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Link
                  to="/3d-inspector"
                  onClick={() => setOpen(false)}
                  className="px-2 py-1 rounded-lg bg-white/10 hover:bg-teal-500/25 border border-white/10 text-[10px] font-semibold text-teal-200 flex items-center gap-1"
                  title="Open Three.js 3D Kit Inspector"
                >
                  <Box className="w-3 h-3" /> 3D Lab
                </Link>
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={clearHistory}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 transition"
                    title="Clear conversation"
                    aria-label="Clear conversation"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition"
                  title="Close chat"
                  aria-label="Close chat"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Role / Model Switcher */}
            <div className="px-3 py-2 bg-[#08071A] border-b border-white/10 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setRoleMode('advisor')}
                className={`px-2.5 py-1.5 rounded-xl text-left transition border ${
                  roleMode === 'advisor'
                    ? 'bg-purple-500/25 border-purple-400/50 text-white'
                    : 'bg-white/5 border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-1 text-[11px] font-bold">
                  <Sparkles className="w-3 h-3 text-purple-300" /> Campus Advisor
                </span>
                <span className="block text-[9px] font-mono-num text-purple-200/80">
                  gemini-4-hydrogen
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRoleMode('fast')}
                className={`px-2.5 py-1.5 rounded-xl text-left transition border ${
                  roleMode === 'fast'
                    ? 'bg-teal-500/20 border-teal-400/50 text-white'
                    : 'bg-white/5 border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-1 text-[11px] font-bold">
                  <Zap className="w-3 h-3 text-teal-300" /> Fast Helper
                </span>
                <span className="block text-[9px] font-mono-num text-teal-200/80">
                  gemini-3.1-flash-lite
                </span>
              </button>
            </div>

            {/* Scrollable History Thread */}
            <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col justify-center items-center text-center px-3 space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center">
                    <MessageSquareText className="w-6 h-6 text-purple-300" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-white">
                      Hi {user.name.split(' ')[0]}, how can I help?
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Ask about live {user.department} kits, affordable buys/rentals, swap matches, or buyer-seller return fine policies.
                    </p>
                  </div>
                  <div className="w-full space-y-1.5">
                    {starterPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendMessage(prompt)}
                        className="w-full text-left px-3 py-2 rounded-xl bg-white/5 hover:bg-purple-500/20 border border-purple-500/20 text-xs text-purple-100 transition"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                          isUser
                            ? 'bg-gradient-to-br from-purple-600 to-indigo-600 text-white rounded-br-sm'
                            : 'bg-white/10 border border-purple-400/25 text-slate-100 rounded-bl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>
                      <span className="mt-1 px-1 text-[10px] text-slate-400 font-mono-num">
                        {isUser ? 'You' : msg.model || 'Gemini'} · {msg.time}
                      </span>
                    </div>
                  );
                })
              )}

              {loading && (
                <div className="flex items-start">
                  <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-white/10 border border-purple-400/25 text-xs text-purple-200 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-300" />
                    <span>
                      {roleMode === 'fast' ? 'Fast Helper replying...' : 'Campus Advisor thinking...'}
                    </span>
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>

            {/* Inline Error Banner */}
            {error && (
              <div className="mx-3 mb-2 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/40 text-[11px] text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
                <span className="flex-1">{error}</span>
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-3 bg-[#08071A] border-t border-white/10 flex items-center gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about kits, rentals, fines, swaps..."
                disabled={loading}
                className="flex-1 px-3.5 py-2 rounded-xl bg-white/5 border border-purple-400/25 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-purple-400 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send chat message"
                className="p-2.5 rounded-xl gradient-btn text-white disabled:opacity-45 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="px-4 py-3 rounded-full gradient-btn text-white shadow-2xl shadow-purple-950/80 border border-purple-300/35 flex items-center gap-2 text-xs font-bold hover:scale-[1.03] transition"
        >
          <Bot className="w-4 h-4" />
          <span>AI Campus Chat</span>
          {messages.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-mono-num">
              {messages.length}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
