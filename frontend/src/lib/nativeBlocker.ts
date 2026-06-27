// Native Android app-blocker bridge with graceful fallback.
// In Expo Go and on iOS the native module is absent and `available` is false —
// the in-app Focus Lock handles the experience. On a custom Android dev/prod
// build that ships the AccessibilityService, `requireNativeModule("AppBlocker")`
// resolves and the methods route through to native code.
//
// The companion native module (modules/app-blocker) is scaffolded separately
// and only attaches when the project is prebuilt and rebuilt natively for
// Android via Emergent Publish.

import { Platform } from 'react-native';

type AppBlocker = {
  isAccessibilityEnabled: () => Promise<boolean>;
  openAccessibilitySettings: () => Promise<void>;
  setBlockedPackages: (packages: string[]) => Promise<void>;
  startBlocking: () => Promise<void>;
  stopBlocking: () => Promise<void>;
};

let nativeModule: AppBlocker | null = null;
try {
  // Lazy require so Metro doesn't fail when expo-modules-core isn't wired
  // to a local module yet. requireNativeModule throws if not registered.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { requireNativeModule } = require('expo-modules-core');
  nativeModule = requireNativeModule('AppBlocker') as AppBlocker;
} catch {
  nativeModule = null;
}

export const nativeBlocker = {
  available: !!nativeModule && Platform.OS === 'android',

  async isAccessibilityEnabled(): Promise<boolean> {
    if (!nativeModule) return false;
    try { return await nativeModule.isAccessibilityEnabled(); } catch { return false; }
  },

  async openAccessibilitySettings(): Promise<void> {
    if (!nativeModule) return;
    try { await nativeModule.openAccessibilitySettings(); } catch {}
  },

  async setBlockedPackages(packages: string[]): Promise<void> {
    if (!nativeModule) return;
    try { await nativeModule.setBlockedPackages(packages); } catch {}
  },

  async startBlocking(): Promise<void> {
    if (!nativeModule) return;
    try { await nativeModule.startBlocking(); } catch {}
  },

  async stopBlocking(): Promise<void> {
    if (!nativeModule) return;
    try { await nativeModule.stopBlocking(); } catch {}
  },
};

// Suggested package mapping for the default blocked apps list. Used by the
// native blocker on Android to know what to actually intercept. On iOS the
// system does not allow third-party apps to do this — users are redirected
// to iOS Focus Mode / Screen Time settings instead.
export const PACKAGE_HINTS: Record<string, string[]> = {
  instagram: ['com.instagram.android'],
  youtube: ['com.google.android.youtube', 'com.google.android.apps.youtube.music'],
  tiktok: ['com.zhiliaoapp.musically', 'com.ss.android.ugc.trill'],
  facebook: ['com.facebook.katana', 'com.facebook.lite'],
  x: ['com.twitter.android'],
  snapchat: ['com.snapchat.android'],
  reddit: ['com.reddit.frontpage'],
};
