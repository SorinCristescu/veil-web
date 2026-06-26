"use client";

import { useState, useRef, useEffect, useTransition } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { sendCoDirectorMessage } from "@/app/(studio)/studio/games/[id]/actions";
import type { ChatMessage } from "@/server/ai/spec";

/** Co-director chat: steers the crew in natural language; persists to spec.chat
 *  (resumable). Pipeline-injection of these messages lands in a later phase. */
export function CoDirectorChat({
  gameId,
  initialMessages,
  enabled,
}: {
  gameId: string;
  initialMessages: ChatMessage[];
  enabled: boolean;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  function submit() {
    const value = text.trim();
    if (!value || pending) return;
    setText("");
    setError(null);
    // Optimistically show the creator's message.
    setMessages((m) => [...m, { role: "creator", text: value, at: new Date().toISOString() }]);
    startTransition(async () => {
      const res = await sendCoDirectorMessage(gameId, value);
      if (res.ok) setMessages(res.messages);
      else setError(res.error);
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scrollRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Steer the crew in plain language — e.g. &ldquo;lean into the 1848 revolution&rdquo; or
            &ldquo;avoid stairs near the river.&rdquo;
          </p>
        ) : (
          messages.map((m, i) => (
            <div
              key={i}
              className={cn(
                "max-w-[85%] rounded-lg px-3 py-2 text-sm",
                m.role === "creator"
                  ? "ml-auto bg-primary text-primary-foreground"
                  : "bg-muted text-foreground",
              )}
            >
              {m.text}
            </div>
          ))
        )}
        {pending ? <div className="text-xs text-muted-foreground">Co-director is thinking…</div> : null}
      </div>

      {error ? <div className="px-3 pb-1 text-xs text-destructive">{error}</div> : null}

      <div className="border-t border-border p-2">
        <div className="flex items-end gap-2">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={enabled ? "Message the co-director…" : "Submit the brief to chat"}
            disabled={!enabled || pending}
            rows={1}
            className="max-h-28 min-h-9 resize-none"
          />
          <Button size="icon" onClick={submit} disabled={!enabled || pending || !text.trim()} aria-label="Send">
            <Send className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
