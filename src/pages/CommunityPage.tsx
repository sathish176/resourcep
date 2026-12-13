import React, { useState } from 'react';
import { Heart, MessageCircle, Send, ShieldAlert, Ban, Crown, Pencil, Trash2, Check, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEPARTMENTS, isMainCreatorEmail, MAIN_CREATOR } from '../data/mockData';

export default function CommunityPage() {
  const {
    posts,
    addPost,
    likePost,
    addComment,
    editPost,
    deletePost,
    deleteComment,
    messages,
    sendMessage,
    addReport,
    blockUser,
    blockedUsers,
    leaderboard,
    user,
    isMainCreator,
  } = useApp();
  const [channel, setChannel] = useState('All');
  const [postForm, setPostForm] = useState({
    title: '',
    body: '',
    channel: 'Campus-Wide',
    type: 'Academic Discussions',
  });
  const [commentMap, setCommentMap] = useState<Record<string, string>>({});
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostForm, setEditPostForm] = useState({ title: '', body: '' });
  const peerOptions = leaderboard
    .filter((a) => a.email.toLowerCase() !== user?.email.toLowerCase())
    .map((a) => `${a.name} (${a.department})`);
  const [dmTarget, setDmTarget] = useState(peerOptions[0] || '');
  const [dmText, setDmText] = useState('');

  const visiblePosts = posts.filter(
    (p) =>
      !blockedUsers.includes(p.author) &&
      (channel === 'All' || p.channel === channel || p.department === channel)
  );

  const isMainAuthor = (authorEmail?: string, authorName?: string) =>
    isMainCreatorEmail(authorEmail) ||
    (Boolean(authorName) && authorName!.trim().toUpperCase().startsWith(MAIN_CREATOR.name.toUpperCase()));

  return (
    <div className="pt-28 pb-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-8">
      {/* Left: 10 Dept Channels & Campus Spaces */}
      <div className="lg:col-span-3 space-y-3">
        <div className="glass-card rounded-2xl p-4">
          <h2 className="text-xs font-bold text-teal-300 uppercase tracking-wider mb-3">Community Spaces</h2>
          <div className="space-y-1 text-xs">
            {['All', 'Campus-Wide', 'Ask a Senior', ...DEPARTMENTS.map((d) => d.code)].map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setChannel(c)}
                className={`w-full text-left px-3 py-2 rounded-xl transition ${
                  channel === c ? 'gradient-btn text-white font-bold' : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Center: Campus Feed */}
      <div className="lg:col-span-6 space-y-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addPost(postForm);
            setPostForm((f) => ({ ...f, title: '', body: '' }));
          }}
          className="glass-card-strong rounded-2xl p-5 space-y-3"
        >
          <h1 className="text-xl font-black text-white">Student Community &amp; Collaboration Feed</h1>
          <input
            required
            placeholder="Start a discussion, ask a senior, or invite cross-dept collaboration..."
            value={postForm.title}
            onChange={(e) => setPostForm({ ...postForm, title: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A081C] border border-purple-400/25 text-xs text-white"
          />
          <textarea
            required
            rows={2}
            placeholder="Share details, project needs, or academic recommendations..."
            value={postForm.body}
            onChange={(e) => setPostForm({ ...postForm, body: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A081C] border border-purple-400/25 text-xs text-white"
          />
          <div className="flex flex-wrap gap-2">
            <select
              value={postForm.channel}
              onChange={(e) => setPostForm({ ...postForm, channel: e.target.value })}
              className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white"
            >
              <option>Campus-Wide</option>
              <option>Ask a Senior</option>
              {DEPARTMENTS.map((d) => (
                <option key={d.code}>{d.code}</option>
              ))}
            </select>
            <select
              value={postForm.type}
              onChange={(e) => setPostForm({ ...postForm, type: e.target.value })}
              className="px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white"
            >
              <option>Academic Discussions</option>
              <option>Cross-Dept Collaboration</option>
              <option>Resource Recommendations</option>
              <option>Student Announcements</option>
            </select>
            <button type="submit" className="ml-auto px-5 py-2 rounded-xl gradient-btn text-xs font-bold text-white">
              Publish Post
            </button>
          </div>
        </form>

        {visiblePosts.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center">
            <p className="text-sm font-bold text-white">No posts in this space yet</p>
            <p className="text-xs text-slate-400 mt-1">
              Publish the first discussion or collaboration request using the form above!
            </p>
          </div>
        ) : (
          visiblePosts.map((p) => (
            <div key={p.id} className="glass-card rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-purple-300">
                <span className="flex flex-wrap items-center gap-1.5">
                  <strong className="text-white">{p.author}</strong>
                  {isMainAuthor(p.authorEmail, p.author) && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold text-amber-200 inline-flex items-center gap-1">
                      <Crown className="w-2.5 h-2.5 text-amber-300" /> Main Creator
                    </span>
                  )}
                  <span>
                    ({p.department}) · {p.channel} · {p.type}
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">{p.createdAt}</span>
                  {isMainCreator && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPostId(editingPostId === p.id ? null : p.id);
                          setEditPostForm({ title: p.title, body: p.body });
                        }}
                        className="p-1 rounded bg-purple-500/20 text-purple-200 hover:bg-purple-500/35"
                        title="Edit post (Main Creator)"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deletePost(p.id)}
                        className="p-1 rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500/35"
                        title="Delete post (Main Creator)"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {editingPostId === p.id && isMainCreator ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await editPost(p.id, editPostForm);
                    if (ok) setEditingPostId(null);
                  }}
                  className="space-y-2 p-3 rounded-xl bg-white/5 border border-amber-400/30 text-xs"
                >
                  <input
                    required
                    value={editPostForm.title}
                    onChange={(e) => setEditPostForm({ ...editPostForm, title: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#0A081C] border border-white/15 text-white"
                  />
                  <textarea
                    required
                    rows={2}
                    value={editPostForm.body}
                    onChange={(e) => setEditPostForm({ ...editPostForm, body: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#0A081C] border border-white/15 text-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingPostId(null)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 text-slate-300 flex items-center gap-1"
                    >
                      <X className="w-3 h-3" /> Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1 rounded-lg gradient-btn text-white font-bold flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" /> Save
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <h3 className="font-bold text-white">{p.title}</h3>
                  <p className="text-sm text-slate-300">{p.body}</p>
                </>
              )}

              <div className="flex items-center gap-4 text-xs text-slate-400 pt-1">
                <button type="button" onClick={() => likePost(p.id)} className="flex items-center gap-1 hover:text-pink-400">
                  <Heart className="w-3.5 h-3.5" /> {p.likes}
                </button>
                <span className="flex items-center gap-1">
                  <MessageCircle className="w-3.5 h-3.5" /> {p.comments.length}
                </span>
                <button
                  type="button"
                  onClick={() => blockUser(p.author)}
                  className="ml-auto flex items-center gap-1 hover:text-amber-300"
                >
                  <Ban className="w-3 h-3" /> Mute
                </button>
                <button
                  type="button"
                  onClick={() => addReport(p.title, 'Community moderation flag')}
                  className="flex items-center gap-1 hover:text-rose-400"
                >
                  <ShieldAlert className="w-3 h-3" /> Report
                </button>
              </div>
              {p.comments.map((c) => (
                <div key={c.id} className="p-2.5 rounded-xl bg-white/5 text-xs text-slate-300 flex items-center justify-between gap-2">
                  <div>
                    <strong className="text-teal-300">{c.author}</strong>
                    {isMainAuthor(c.authorEmail, c.author) && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[9px] font-bold text-amber-200 inline-flex items-center gap-0.5">
                        <Crown className="w-2.5 h-2.5 text-amber-300" /> Main Creator
                      </span>
                    )}
                    <span>: {c.text}</span>
                  </div>
                  {isMainCreator && (
                    <button
                      type="button"
                      onClick={() => void deleteComment(p.id, c.id)}
                      className="text-rose-400 hover:text-rose-300 shrink-0"
                      title="Delete comment (Main Creator)"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
              <div className="flex gap-2">
                <input
                  value={commentMap[p.id] || ''}
                  onChange={(e) => setCommentMap({ ...commentMap, [p.id]: e.target.value })}
                  placeholder="Write a reply..."
                  className="flex-1 px-3 py-1.5 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    addComment(p.id, commentMap[p.id] || '');
                    setCommentMap({ ...commentMap, [p.id]: '' });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-purple-600 text-xs font-bold text-white"
                >
                  Reply
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Right: Direct Messaging */}
      <div className="lg:col-span-3 space-y-4">
        <div className="glass-card-strong rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Direct Messages</h2>
          </div>
          {peerOptions.length > 0 ? (
            <select
              value={dmTarget}
              onChange={(e) => setDmTarget(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white"
            >
              {peerOptions.map((peer) => (
                <option key={peer} value={peer}>
                  {peer}
                </option>
              ))}
            </select>
          ) : (
            <input
              value={dmTarget}
              onChange={(e) => setDmTarget(e.target.value)}
              placeholder="Enter PSG iTech member name & dept..."
              className="w-full px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white"
            />
          )}
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {messages.length === 0 ? (
              <p className="text-xs text-slate-400">No messages yet. Start a conversation with a PSG iTech peer.</p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`p-2.5 rounded-xl text-xs ${
                    m.sender === 'me' ? 'bg-purple-600/30 text-white ml-4' : 'bg-white/5 text-slate-300 mr-4'
                  }`}
                >
                  <p className="text-[10px] text-teal-300 font-semibold">{m.withName}</p>
                  <p className="mt-0.5">{m.text}</p>
                </div>
              ))
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!dmTarget.trim()) return;
              sendMessage(dmTarget.trim(), dmText);
              setDmText('');
            }}
            className="flex gap-2"
          >
            <input
              value={dmText}
              onChange={(e) => setDmText(e.target.value)}
              placeholder="Message PSG iTech student..."
              className="flex-1 px-3 py-2 rounded-xl bg-[#0A081C] border border-white/10 text-xs text-white"
            />
            <button type="submit" className="p-2 rounded-xl gradient-btn text-white" aria-label="Send message">
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
