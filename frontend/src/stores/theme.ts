import { create } from "zustand";

export type Theme = "dark" | "light";

const STORAGE_KEY = "theme";
const LIGHT_CLASS = "theme-light";

function applyTheme(theme: Theme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "light") root.classList.add(LIGHT_CLASS);
  else root.classList.remove(LIGHT_CLASS);
}

function readThemeFromStorage(): Theme {
  if (typeof window === "undefined") return "dark";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored === "light" ? "light" : "dark";
}

interface ThemeState {
  theme: Theme;
  initialize: () => void;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: "dark",

  initialize: () => {
    const theme = readThemeFromStorage();
    applyTheme(theme);
    set({ theme });
  },

  setTheme: (theme) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, theme);
    }
    applyTheme(theme);
    set({ theme });
  },

  toggleTheme: () => {
    const next: Theme = get().theme === "dark" ? "light" : "dark";
    get().setTheme(next);
  },
}));

