"use client";

import { useState } from "react";
import { Plus, Search, Clock, MessageSquare } from "lucide-react";
import { ChatSession } from "@/stores/ui";

interface ConversationPanelProps {
  sessions: ChatSession[];
  currentSessionId: string | null;
  onNewChat: () => void;
  onSelectSession: (id: string) => void;
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function groupByDate(sessions: ChatSession[]): Array<{ label: string; items: ChatSession[] }> {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const oneWeekAgo = new Date(today);
  oneWeekAgo.setDate(today.getDate() - 7);

  const groups: Record<string, ChatSession[]> = {
    Today: [],
    Yesterday: [],
    "This Week": [],
    Older: [],
  };

  for (const s of sessions) {
    const d = new Date(s.timestamp);
    if (d.toDateString() === today.toDateString()) groups["Today"].push(s);
    else if (d.toDateString() === yesterday.toDateString()) groups["Yesterday"].push(s);
    else if (d > oneWeekAgo) groups["This Week"].push(s);
    else groups["Older"].push(s);
  }

  return Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([label, items]) => ({ label, items }));
}

export function ConversationPanel({
  sessions,
  currentSessionId,
  onNewChat,
  onSelectSession,
}: ConversationPanelProps): JSX.Element {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredSessions = sessions.filter(
    (s) => !searchQuery || s.firstMessage.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const grouped = groupByDate(filteredSessions);

  return (
    <div className="w-64 flex-shrink-0 flex flex-col border-r border-dark-700/50 bg-dark-900/40 backdrop-blur-sm overflow-hidden">
      {/* New Chat Button */}
      <button
        onClick={onNewChat}
        className="flex items-center gap-2 px-3 py-2.5 m-3 rounded-xl bg-primary-600/15 border border-primary-600/25 text-primary-300 hover:bg-primary-600/25 hover:text-primary-200 transition-all text-sm font-medium"
      >
        <Plus className="w-4 h-4" />
        New Chat
      </button>

      {/* Search Input */}
      <div className="px-3 mb-3">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-dark-800/60 border border-dark-700/40 transition-all focus-within:border-dark-600/60">
          <Search className="w-3.5 h-3.5 text-dark-600 flex-shrink-0" />
          <input
            type="text"
            placeholder="Search conversations…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-transparent text-xs text-dark-300 placeholder:text-dark-600 outline-none w-full"
          />
        </div>
      </div>

      {/* Sessions List */}
      <div className="flex-1 overflow-y-auto px-1 pb-4">
        {grouped.length === 0 && (
          <div className="flex flex-col items-center justify-center py-8 text-center px-3">
            <MessageSquare className="w-8 h-8 text-dark-700 mb-2" />
            {sessions.length === 0 ? (
              <>
                <p className="text-xs text-dark-600">No conversations yet.</p>
                <p className="text-xs text-dark-700">Start a new chat above.</p>
              </>
            ) : (
              <p className="text-xs text-dark-600">No results for &ldquo;{searchQuery}&rdquo;</p>
            )}
          </div>
        )}
        {grouped.map(({ label, items }) => (
          <div key={label} className="mb-2">
            <p className="px-3 py-1 text-[10px] uppercase tracking-wider font-semibold text-dark-600">
              {label}
            </p>
            {items.map((session) => {
              const isActive = session.id === currentSessionId;
              return (
                <button
                  key={session.id}
                  onClick={() => onSelectSession(session.id)}
                  className={`w-full text-left flex flex-col px-3 py-2.5 mx-0 rounded-xl transition-all border mb-0.5 ${
                    isActive
                      ? "bg-primary-600/10 border-primary-600/20 text-primary-300"
                      : "border-transparent hover:bg-dark-800/60 hover:border-dark-700/40 text-dark-300"
                  }`}
                >
                  <span className="text-sm font-medium truncate leading-tight">
                    {session.firstMessage.slice(0, 45)}
                    {session.firstMessage.length > 45 ? "…" : ""}
                  </span>
                  <span className="flex items-center gap-1 text-[11px] mt-0.5 text-dark-600">
                    <Clock className="w-3 h-3" />
                    {formatRelativeTime(session.timestamp)}
                    <span className="mx-0.5">·</span>
                    {session.messageCount} {session.messageCount === 1 ? "msg" : "msgs"}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
