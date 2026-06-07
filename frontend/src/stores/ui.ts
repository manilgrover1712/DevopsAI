"use client";

import { create } from "zustand";

// ─── Sidebar ──────────────────────────────────────────────────────────────────
interface SidebarState {
  collapsed: boolean;
  toggle: () => void;
  setCollapsed: (v: boolean) => void;
}

function readSidebarFromStorage(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem("sidebar-collapsed") === "true";
}

export const useSidebarStore = create<SidebarState>((set, get) => ({
  collapsed: false,

  toggle: () => {
    const next = !get().collapsed;
    if (typeof window !== "undefined")
      window.localStorage.setItem("sidebar-collapsed", String(next));
    set({ collapsed: next });
  },

  setCollapsed: (v) => {
    if (typeof window !== "undefined")
      window.localStorage.setItem("sidebar-collapsed", String(v));
    set({ collapsed: v });
  },
}));

/** Call once on app mount to restore persisted state. */
export function initSidebar() {
  useSidebarStore.getState().setCollapsed(readSidebarFromStorage());
}

// ─── Command palette ──────────────────────────────────────────────────────────
interface PaletteState {
  open: boolean;
  openPalette: () => void;
  closePalette: () => void;
  togglePalette: () => void;
}

export const usePaletteStore = create<PaletteState>((set, get) => ({
  open: false,
  openPalette: () => set({ open: true }),
  closePalette: () => set({ open: false }),
  togglePalette: () => set({ open: !get().open }),
}));

// ─── Chat sessions ────────────────────────────────────────────────────────────
export interface ChatSession {
  id: string;
  firstMessage: string;
  timestamp: string;   // ISO string
  messageCount: number;
}

interface ChatSessionsState {
  sessions: ChatSession[];
  currentSessionId: string | null;
  addSession: (session: ChatSession) => void;
  updateSession: (id: string, patch: Partial<ChatSession>) => void;
  setCurrentSession: (id: string | null) => void;
  clearAll: () => void;
  loadFromStorage: () => void;
}

const SESSIONS_KEY = "opspilot-chat-sessions";
const CURRENT_KEY = "opspilot-chat-sessions-current";

export const useChatSessionStore = create<ChatSessionsState>((set, get) => ({
  sessions: [],
  currentSessionId: null,

  loadFromStorage: () => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(SESSIONS_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      const sessions: ChatSession[] = Array.isArray(parsed) ? parsed : [];
      const currentSessionId = window.localStorage.getItem(CURRENT_KEY) || null;
      set({ sessions, currentSessionId });
    } catch {
      set({ sessions: [], currentSessionId: null });
    }
  },

  addSession: (session) => {
    const next = [session, ...get().sessions].slice(0, 50);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
      window.localStorage.setItem(CURRENT_KEY, session.id);
    }
    set({ sessions: next, currentSessionId: session.id });
  },

  updateSession: (id, patch) => {
    const next = get().sessions.map((s) => (s.id === id ? { ...s, ...patch } : s));
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
    }
    set({ sessions: next });
  },

  setCurrentSession: (id) => {
    if (typeof window !== "undefined") {
      if (id) window.localStorage.setItem(CURRENT_KEY, id);
      else window.localStorage.removeItem(CURRENT_KEY);
    }
    set({ currentSessionId: id });
  },

  clearAll: () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(SESSIONS_KEY);
      window.localStorage.removeItem(CURRENT_KEY);
    }
    set({ sessions: [], currentSessionId: null });
  },
}));
