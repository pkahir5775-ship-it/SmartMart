import { create } from "zustand";

export const useUiStore = create((set) => ({
  mobileNavOpen: false,
  sidebarCollapsed: false,
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  toggleMobileNav: () => set((state) => ({ mobileNavOpen: !state.mobileNavOpen })),
  toggleSidebarCollapsed: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed }))
}));
