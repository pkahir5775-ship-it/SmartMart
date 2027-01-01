import { create } from "zustand";

const SOUND_STORAGE_KEY = "smartmart:pos-sound-enabled";

const getInitialSoundEnabled = () => {
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    try {
      const stored = localStorage.getItem(SOUND_STORAGE_KEY);
      if (stored !== null) return stored === "true";
    } catch {
      // localStorage may be unavailable in test environments
    }
  }
  return true; // Default: sound ON
};

export const useUiStore = create((set, get) => ({
  mobileNavOpen: false,
  sidebarCollapsed: false,
  posSoundEnabled: getInitialSoundEnabled(),
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  toggleMobileNav: () => set((state) => ({ mobileNavOpen: !state.mobileNavOpen })),
  toggleSidebarCollapsed: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setPosSoundEnabled: (enabled) => {
    set({ posSoundEnabled: enabled });
    if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(SOUND_STORAGE_KEY, String(enabled));
      } catch {
        // localStorage may be unavailable in test environments
      }
    }
  },
  togglePosSound: () => {
    const newValue = !get().posSoundEnabled;
    set({ posSoundEnabled: newValue });
    if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(SOUND_STORAGE_KEY, String(newValue));
      } catch {
        // localStorage may be unavailable in test environments
      }
    }
  }
}));
