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

let bootstrapRequest = null;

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
      isAuthInitialized: false,

      setAuth: ({ token, user }) => {
        syncPosCartOwner(user);
        set({
          token,
          user,
          isBootstrapping: false,
          isVerifyingSession: false,
          isAuthInitialized: true
        });
      },

      clearAuth: () => {
        syncPosCartOwner(null);
        set({
          token: null,
          user: null,
          isBootstrapping: false,
          isVerifyingSession: false,
          isAuthInitialized: true
        });
      },

      login: async (credentials) => {
        const response = await loginUser(credentials);
        const { token, user } = response.data;
        syncPosCartOwner(user);
        set({
          token,
          user,
          isBootstrapping: false,
          isVerifyingSession: false,
          isAuthInitialized: true
        });
        return user;
      },

      setupAdmin: async (payload) => {
        const response = await setupInitialAdmin(payload);
        const { token, user } = response.data;
        syncPosCartOwner(user);
        set({
          token,
          user,
          isBootstrapping: false,
          isVerifyingSession: false,
          isAuthInitialized: true
        });
        return user;
      },

      bootstrapAuth: () => {
        const { token } = get();
        if (!token) {
          set({
            isBootstrapping: false,
            isVerifyingSession: false,
            isAuthInitialized: true
          });
          return Promise.resolve();
        }

        set({
          isBootstrapping: true,
          isVerifyingSession: true,
          isAuthInitialized: false
        });

        if (bootstrapRequest?.token === token) {
          return bootstrapRequest.promise;
        }

        const request = { token, promise: null };
        request.promise = (async () => {
          try {
            const response = await getCurrentUser();
            if (get().token !== token) return;
            syncPosCartOwner(response.data.user);
            set({
              user: response.data.user,
              isBootstrapping: false,
              isVerifyingSession: false,
              isAuthInitialized: true
            });
          } catch {
            if (get().token !== token) return;
            syncPosCartOwner(null);
            set({
              token: null,
              user: null,
              isBootstrapping: false,
              isVerifyingSession: false,
              isAuthInitialized: true
            });
          } finally {
            if (bootstrapRequest === request) bootstrapRequest = null;
          }
        })();
        bootstrapRequest = request;
        return request.promise;
      },

      logout: async () => {
        const { token } = get();
        syncPosCartOwner(null);
        set({
          token: null,
          user: null,
          isBootstrapping: false,
          isVerifyingSession: false,
          isAuthInitialized: true
        });

        try {
          if (token) {
            await logoutUser(token);
          }
        } catch {
          // Always clear client session even if token already expired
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
