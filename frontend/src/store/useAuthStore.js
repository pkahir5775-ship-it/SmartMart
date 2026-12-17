import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  setupInitialAdmin
} from "../api/auth.api";
import {
  getPosCartOwnerId,
  usePosCartStore
} from "./usePosCartStore";
import { useHeldBillsStore } from "./useHeldBillsStore";

const syncPosCartOwner = (user) => {
  const ownerId = getPosCartOwnerId(user);
  if (ownerId) {
    usePosCartStore.getState().setCartOwner(ownerId);
    useHeldBillsStore.getState().setOwner(ownerId);
  } else {
    usePosCartStore.getState().resetForLogout();
    useHeldBillsStore.getState().resetForLogout();
  }
};

export const useAuthStore = create(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      isBootstrapping: false,
      isVerifyingSession: false,

      setAuth: ({ token, user }) => {
        syncPosCartOwner(user);
        set({ token, user, isBootstrapping: false, isVerifyingSession: false });
      },

      clearAuth: () => {
        syncPosCartOwner(null);
        set({
          token: null,
          user: null,
          isBootstrapping: false,
          isVerifyingSession: false
        });
      },

      login: async (credentials) => {
        const response = await loginUser(credentials);
        const { token, user } = response.data;
        syncPosCartOwner(user);
        set({ token, user, isBootstrapping: false, isVerifyingSession: false });
        return user;
      },

      setupAdmin: async (payload) => {
        const response = await setupInitialAdmin(payload);
        const { token, user } = response.data;
        syncPosCartOwner(user);
        set({ token, user, isBootstrapping: false, isVerifyingSession: false });
        return user;
      },

      bootstrapAuth: async () => {
        const { token, user } = get();
        if (!token) {
          set({ isBootstrapping: false, isVerifyingSession: false });
          return;
        }

        // Only block route rendering when no cached user profile is available yet.
        set({
          isBootstrapping: !user,
          isVerifyingSession: true
        });
        try {
          const response = await getCurrentUser();
          if (get().token !== token) return;
          syncPosCartOwner(response.data.user);
          set({
            user: response.data.user,
            isBootstrapping: false,
            isVerifyingSession: false
          });
        } catch {
          if (get().token !== token) return;
          syncPosCartOwner(null);
          set({
            token: null,
            user: null,
            isBootstrapping: false,
            isVerifyingSession: false
          });
        }
      },

      logout: async () => {
        try {
          if (get().token) {
            await logoutUser();
          }
        } catch {
          // Always clear client session even if token already expired
        } finally {
          syncPosCartOwner(null);
          set({
            token: null,
            user: null,
            isBootstrapping: false,
            isVerifyingSession: false
          });
        }
      }
    }),
    {
      name: "smartmart-auth",
      partialize: (state) => ({
        token: state.token,
        user: state.user
      })
    }
  )
);
