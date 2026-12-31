import { MessageSquare, Send, VolumeX, Volume2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { QUICK_REACTIONS } from '../../shared/constants.js';
import type { ChatMessage } from '../../shared/types.js';

interface ChatPanelProps {
  messages: ChatMessage[];
  onSend: (text: string, isReaction?: boolean) => void;
  defaultOpen?: boolean;
}

export function ChatPanel({ messages, onSend, defaultOpen = false }: ChatPanelProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [muted, setMuted] = useState(false);
  const [draft, setDraft] = useState('');
  const messageList = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const latestId = messages.at(-1)?.id;

  useEffect(() => {
    const list = messageList.current;
    if (list && followLatest.current && !muted) list.scrollTop = list.scrollHeight;
  }, [latestId, open, muted]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onSend(clean, false);
    setDraft('');
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => { followLatest.current = true; setOpen(true); }}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-[#0f1f36] px-3.5 text-sm font-semibold text-slate-200 hover:border-lime-400"
      >
        <MessageSquare className="h-4 w-4 text-lime-400" aria-hidden="true" />
        Chat ({messages.length})
      </button>
    );
  }

  return (
    <div className="room-chat panel-enter flex h-72 flex-col rounded-2xl border border-slate-800 bg-[#0f1f36]">
      <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
          <MessageSquare className="h-3.5 w-3.5 text-lime-400" aria-hidden="true" />
          Room Chat
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute chat' : 'Mute chat'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Collapse chat"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div ref={messageList} onScroll={event => {
        const list = event.currentTarget;
        followLatest.current = list.scrollHeight - list.scrollTop - list.clientHeight < 24;
      }} className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-2 text-xs">
        {muted ? (
          <div className="flex h-full items-center justify-center text-slate-500">Chat is muted</div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-slate-500">No messages yet. Say hi!</div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="chat-message leading-snug">
              <span
                className="mr-1.5 font-bold"
                style={{ color: m.teamColor ?? '#a3e635' }}
              >
                {m.teamShortCode ? `[${m.teamShortCode}] ` : ''}
                {m.senderName}:
              </span>
              <span className={m.isReaction ? 'text-base' : 'text-slate-200'}>{m.text}</span>
            </div>
          ))
        )}
      </div>

      <div className="flex items-center gap-1 border-t border-slate-800/80 px-2 py-1.5">
        {QUICK_REACTIONS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onSend(emoji, true)}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-base transition hover:bg-slate-800 active:scale-90"
            aria-label={`React ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5 border-t border-slate-800 px-2 py-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={200}
          placeholder="Type message…"
          aria-label="Chat message"
          className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#091628] px-2.5 text-sm text-white placeholder-slate-500 focus:border-lime-400 focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Send message"
          className="flex h-[38px] w-[38px] items-center justify-center rounded-lg bg-lime-400 text-slate-950 hover:bg-lime-300"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
