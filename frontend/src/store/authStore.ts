// authStore.ts — Zustand store backed by Firebase Auth + Firestore
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ConfirmationResult } from 'firebase/auth';
import {
  initRecaptcha, cleanupRecaptcha,
  sendOTP, verifyOTP, logoutUser,
  onAuthChange, fetchUserProfile, saveUserProfile, signInDemo,
  type AppUser, type UserRole,
} from '../services/authService';

interface AuthState {
  user: AppUser | null;
  isAuthenticated: boolean;
  authLoading: boolean;  // true until Firebase Auth resolves for the first time
  error: string | null;

  // OTP flow state
  confirmationResult: ConfirmationResult | null;
  otpSent: boolean;
  otpLoading: boolean;

  // One-click demo login state
  demoLoading: boolean;
  demoRoleLoading: UserRole | null;

  // Actions
  setupRecaptcha: (containerId: string) => void;
  teardownRecaptcha: () => void;
  resetOtpState: () => void;
  demoLogin: (role: UserRole) => Promise<boolean>;
  sendOtpCode: (phone: string, role: UserRole) => Promise<boolean>;
  confirmOtpCode: (code: string, role: UserRole, extra?: { name?: string; usn?: string; room?: string; hostel?: string }) => Promise<boolean>;
  completeProfile: (data: { name: string; room: string; hostel?: string; usn?: string; parentEmail?: string; parentPhone?: string }) => Promise<boolean>;
  logout: () => Promise<void>;
  setUser: (user: AppUser | null) => void;
  clearError: () => void;
  initAuthListener: () => () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      isAuthenticated: false,
      authLoading: true,   // remains true until onAuthStateChanged fires once
      error: null,
      confirmationResult: null,
      otpSent: false,
      otpLoading: false,
      demoLoading: false,
      demoRoleLoading: null,

      clearError: () => set({ error: null }),
      setUser: (user) => set({ user, isAuthenticated: !!user }),

      demoLogin: async (role: UserRole) => {
        set({ demoLoading: true, demoRoleLoading: role, error: null });
        try {
          const user = await signInDemo(role);
          set({
            user,
            isAuthenticated: true,
            authLoading: false,
            demoLoading: false,
            demoRoleLoading: null,
            otpLoading: false,
            otpSent: false,
            confirmationResult: null,
            error: null,
          });
          return true;
        } catch (err: any) {
          set({
            demoLoading: false,
            demoRoleLoading: null,
            error: err?.message || 'Demo login failed. Please try again.',
          });
          return false;
        }
      },

      setupRecaptcha: (containerId: string) => {
        initRecaptcha(containerId);
      },

      teardownRecaptcha: () => {
        cleanupRecaptcha();
      },

      resetOtpState: () => {
        set({ otpSent: false, confirmationResult: null, error: null });
      },

      sendOtpCode: async (phone: string, _role: UserRole) => {
        set({ otpLoading: true, error: null });
        try {
          const confirmation = await sendOTP(phone);
          set({ confirmationResult: confirmation, otpSent: true, otpLoading: false });
          return true;
        } catch (err: any) {
          set({ error: err.message || 'Failed to send OTP', otpLoading: false });
          return false;
        }
      },

      confirmOtpCode: async (code, role, extra) => {
        const { confirmationResult } = get();
        if (!confirmationResult) {
          set({ error: 'Session expired. Please resend OTP.' });
          return false;
        }
        set({ otpLoading: true, error: null });
        try {
          const user = await verifyOTP(confirmationResult, code, role, extra);
          set({
            user,
            isAuthenticated: true,
            otpLoading: false,
            otpSent: false,
            confirmationResult: null,
            error: null,
          });
          return true;
        } catch (err: any) {
          set({ error: err.message || 'Invalid OTP', otpLoading: false });
          return false;
        }
      },

      logout: async () => {
        await logoutUser();
        set({
          user: null, isAuthenticated: false, otpSent: false, confirmationResult: null, error: null,
          demoLoading: false, demoRoleLoading: null,
        });
      },

      completeProfile: async (data) => {
        const { user } = get();
        if (!user?.uid) {
          set({ error: 'Not authenticated.' });
          return false;
        }
        set({ otpLoading: true, error: null });
        try {
          const updated = await saveUserProfile(user.uid, data);
          set({ user: updated, otpLoading: false });
          return true;
        } catch (err: any) {
          console.error('[Auth] Failed to save profile:', err);
          set({ error: err.message || 'Failed to save profile. Please try again.', otpLoading: false });
          return false;
        }
      },

      initAuthListener: () => {
        return onAuthChange(async (fbUser) => {
          if (fbUser) {
            try {
              // A freshly verified user document may be written a moment after
              // Firebase reports the signed-in user, so retry briefly on miss.
              let profile = await fetchUserProfile(fbUser.uid);
              for (let attempt = 0; !profile && attempt < 2; attempt++) {
                await new Promise((r) => setTimeout(r, 400));
                profile = await fetchUserProfile(fbUser.uid);
              }

              if (!profile) {
                // If a login is actively in flight, don't clobber it here.
                const current = get();
                if (current.isAuthenticated && current.user?.uid === fbUser.uid) {
                  set({ authLoading: false });
                  return;
                }
                set({ user: null, isAuthenticated: false, authLoading: false });
              } else if (profile.suspended) {
                await logoutUser();
                set({ user: null, isAuthenticated: false, authLoading: false, error: 'This account has been suspended. Please contact the hostel administration.' });
              } else {
                set({ user: profile, isAuthenticated: true, authLoading: false });
              }
            } catch (err) {
              console.error('[Auth] Failed to fetch profile:', err);
              const current = get();
              if (current.isAuthenticated && current.user?.uid === fbUser.uid) {
                set({ authLoading: false });
                return;
              }
              set({ user: null, isAuthenticated: false, authLoading: false });
            }
          } else {
            set({ user: null, isAuthenticated: false, authLoading: false });
          }
        });
      },
    }),
    {
      name: 'passmate-auth-v2',
      // ConfirmationResult is not JSON-serializable — exclude it.
      // authLoading must NOT be persisted — it should always start true
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

export type { AppUser as AuthUser };
