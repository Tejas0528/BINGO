import { useEffect, useRef, useState } from 'react';
import { Send, MessageSquare } from 'lucide-react';
import type { ChatMessage } from '@bingo/shared';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { AvatarBadge } from '@/components/AvatarPicker';
import { cn } from '@/lib/utils';

export function ChatPanel({
  messages,
  currentPlayerId,
  onSend,
}: {
  messages: ChatMessage[];
  currentPlayerId: string;
  onSend: (text: string) => void;
}) {
  const [text, setText] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    onSend(clean);
    setText('');
  };

  return (
    <div className="flex flex-col rounded-2xl border border-indigo-500/20 bg-[#111631]/85 overflow-hidden h-72">
      <div className="flex items-center gap-2 border-b border-indigo-500/20 px-4 py-2.5 bg-[#0D1229]">
        <MessageSquare className="h-4 w-4 text-violet-400" />
        <span className="font-display text-sm font-bold text-white">Room Chat</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">
            Say hello to your friends!
          </p>
        ) : (
          messages.map((m) =>
            m.isSystem ? (
              <div
                key={m.id}
                className="text-center text-[11px] text-slate-400 bg-indigo-950/40 rounded-lg py-1 px-2"
              >
                {m.message}
              </div>
            ) : (
              <div
                key={m.id}
                className={cn(
                  'flex items-start gap-2',
                  m.playerId === currentPlayerId && 'flex-row-reverse text-right'
                )}
              >
                <AvatarBadge avatarId={m.avatar} size="sm" className="h-7 w-7 text-sm" />
                <div
                  className={cn(
                    'max-w-[78%] rounded-xl px-3 py-1.5 text-xs',
                    m.playerId === currentPlayerId
                      ? 'bg-violet-600/35 text-violet-100 border border-violet-500/30'
                      : 'bg-[#0B0F25] text-slate-200 border border-indigo-500/20'
                  )}
                >
                  <div className="font-semibold text-[10px] text-slate-400 mb-0.5">
                    {m.nickname}
                  </div>
                  <div className="break-words">{m.message}</div>
                </div>
              </div>
            )
          )
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-indigo-500/20 p-2.5 bg-[#0D1229]">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message..."
          maxLength={250}
          className="h-9 text-xs"
        />
        <Button type="submit" size="icon" className="h-9 w-9 shrink-0">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
