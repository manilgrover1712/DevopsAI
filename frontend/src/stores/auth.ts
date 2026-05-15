import { create } from "zustand";
import { authApi } from "@/lib/api";

interface User {
  id: number;
  email: string;
  username: string;
  full_name: string | null;
  role: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string, fullName?: string) => Promise<void>;
  logout: () => void;
  fetchUser: () => Promise<void>;
  initialize: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isLoading: true,

  initialize: () => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("token");
      set({ token, isLoading: false });
    }
  },

  login: async (email, password) => {
    const { data } = await authApi.login({ email, password });
    localStorage.setItem("token", data.access_token);
    set({ token: data.access_token });

    // Fetch user profile
    const { data: user } = await authApi.me();
    set({ user });
  },

  register: async (email, username, password, fullName) => {
    await authApi.register({ email, username, password, full_name: fullName });
  },

  logout: () => {
    localStorage.removeItem("token");
    set({ user: null, token: null });
  },

  fetchUser: async () => {
    try {
      const { data } = await authApi.me();
      set({ user: data, isLoading: false });
    } catch {
      set({ user: null, isLoading: false });
    }
  },
}));
