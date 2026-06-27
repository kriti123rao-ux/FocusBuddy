import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Animated, BackHandler, AppState, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '@/src/lib/api';
import { colors, spacing, radius, font } from '@/src/lib/theme';
import { randomQuote } from '@/src/lib/quotes';
import { nativeBlocker, PACKAGE_HINTS } from '@/src/lib/nativeBlocker';

type BlockedApp = {
  id: string;
  name: string;
  icon_key?: string | null;
  blocked: boolean;
};

const ICONS: Record<string, { icon: keyof typeof Feather.glyphMap; tint: string }> = {
  instagram: { icon: 'instagram', tint: '#F8BBD0' },
  youtube: { icon: 'youtube', tint: '#FFCDD2' },
  tiktok: { icon: 'music', tint: '#D7CCC8' },
  facebook: { icon: 'facebook', tint: '#BBDEFB' },
  x: { icon: 'twitter', tint: '#C5CAE9' },
  snapchat: { icon: 'camera', tint: '#FFF59D' },
  reddit: { icon: 'message-circle', tint: '#FFCCBC' },
  custom: { icon: 'smartphone', tint: '#D7CCC8' },
};

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

const HOLD_MS = 3000;

export default function FocusLockScreen() {
  const router = useRouter();
  const { durationMinutes, strict, taskId } = useLocalSearchParams<{
    durationMinutes?: string; strict?: string; taskId?: string;
  }>();

  const totalSec = Math.max(60, parseInt(durationMinutes || '25', 10) * 60);
  const strictMode = strict === '1';

  const endsAtRef = useRef<number>(Date.now() + totalSec * 1000);
  const [secondsLeft, setSecondsLeft] = useState<number>(totalSec);
  const [quote] = useState(randomQuote());
  const [apps, setApps] = useState<BlockedApp[]>([]);
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const completed = useRef(false);
  const breath = useRef(new Animated.Value(0)).current;

  // Breath animation behind the timer
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: 4000, useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: 4000, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [breath]);

  // Tick
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const id = setInterval(() => {
      const left = Math.max(0, Math.round((endsAtRef.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0 && !completed.current) {
        completed.current = true;
        finish(true);
      }
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Block back button on Android while strict
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  // Native blocker hookup (no-op outside Android native build)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await api<BlockedApp[]>('/blocked-apps');
        if (!active) return;
        setApps(list.filter((a) => a.blocked));
        if (nativeBlocker.available) {
          const packages: string[] = [];
          for (const a of list) {
            if (!a.blocked) continue;
            const hints = PACKAGE_HINTS[a.icon_key || ''] || [];
            packages.push(...hints);
          }
          await nativeBlocker.setBlockedPackages(packages);
          await nativeBlocker.startBlocking();
        }
      } catch {}
    })();
    return () => {
      active = false;
      nativeBlocker.stopBlocking();
    };
  }, []);

  // Re-anchor end time if app comes back to foreground (handles backgrounding)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const left = Math.max(0, Math.round((endsAtRef.current - Date.now()) / 1000));
        setSecondsLeft(left);
      }
    });
    return () => sub.remove();
  }, []);

  const finish = useCallback(async (didComplete: boolean) => {
    completed.current = true;
    nativeBlocker.stopBlocking();
    const minutes = Math.round((totalSec - secondsLeft) / 60);
    try {
      await api('/sessions', {
        method: 'POST',
        body: {
          duration_minutes: didComplete ? Math.round(totalSec / 60) : Math.max(1, minutes),
          session_type: 'focus',
          completed: didComplete,
          task_id: taskId || null,
        },
      });
    } catch {}
    if (didComplete) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.replace('/(tabs)');
  }, [router, secondsLeft, taskId, totalSec]);

  const startHold = () => {
    if (!strictMode) {
      finish(false);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const start = Date.now();
    holdTimer.current = setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(1, elapsed / HOLD_MS);
      setHoldProgress(pct);
      if (pct >= 1) {
        if (holdTimer.current) clearInterval(holdTimer.current);
        holdTimer.current = null;
        setHoldProgress(0);
        finish(false);
      }
    }, 30);
  };

  const cancelHold = () => {
    if (holdTimer.current) {
      clearInterval(holdTimer.current);
      holdTimer.current = null;
    }
    setHoldProgress(0);
  };

  const progress = 1 - secondsLeft / totalSec;
  const ringScale = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });

  return (
    <View style={styles.root} testID="focus-lock-screen">
      <LinearGradient
        colors={[colors.surfaceInverse, '#3D3833', colors.surfaceInverse]}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.lockBadge}>
            <Feather name="lock" size={14} color={colors.onSurfaceInverse} />
            <Text style={styles.lockBadgeText}>
              Focus is on{strictMode ? ' · Strict' : ''}
            </Text>
          </View>
          {nativeBlocker.available ? (
            <View style={[styles.lockBadge, { backgroundColor: colors.success }]}>
              <Feather name="shield" size={12} color={colors.onSurface} />
              <Text style={[styles.lockBadgeText, { color: colors.onSurface }]}>System blocker active</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.timerWrap}>
          <Animated.View style={[styles.breathRing, { transform: [{ scale: ringScale }] }]} />
          <View style={styles.ring}>
            <Text testID="lock-timer" style={styles.timerText}>{fmt(secondsLeft)}</Text>
            <Text style={styles.timerSub}>{Math.round(progress * 100)}% complete</Text>
          </View>
        </View>

        <View style={styles.quoteWrap}>
          <Text style={styles.quoteText}>&ldquo;{quote.text}&rdquo;</Text>
          <Text style={styles.quoteAuthor}>— {quote.author}</Text>
        </View>

        <Text style={styles.blockedHeader}>Quietly locked</Text>
        <View style={styles.appsRow}>
          {apps.length === 0 ? (
            <Text style={styles.subtle}>No apps configured yet.</Text>
          ) : (
            apps.slice(0, 7).map((a) => {
              const meta = ICONS[a.icon_key || 'custom'] || ICONS.custom;
              return (
                <View key={a.id} style={[styles.appPill, { backgroundColor: meta.tint }]} testID={`lock-app-${a.id}`}>
                  <Feather name={meta.icon} size={14} color={colors.onSurface} />
                  <Text style={styles.appPillText}>{a.name}</Text>
                </View>
              );
            })
          )}
        </View>

        <View style={styles.footer}>
          {strictMode ? (
            <Pressable
              testID="lock-hold-end"
              onPressIn={startHold}
              onPressOut={cancelHold}
              style={styles.holdBtn}
            >
              <View style={[styles.holdFill, { width: `${holdProgress * 100}%` }]} />
              <Text style={styles.holdText}>
                {holdProgress > 0 ? 'Keep holding…' : 'Hold 3s to end early'}
              </Text>
            </Pressable>
          ) : (
            <Pressable testID="lock-end" onPress={() => finish(false)} style={styles.endBtn}>
              <Feather name="x" size={18} color={colors.onSurfaceInverse} />
              <Text style={styles.endText}>End focus</Text>
            </Pressable>
          )}
          <Text style={styles.footHint}>
            {strictMode
              ? 'Strict mode is on. Stay with the breath.'
              : 'Closing the app is okay — your session keeps running.'}
          </Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surfaceInverse },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.xl, paddingTop: spacing.md,
  },
  lockBadge: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  lockBadgeText: { color: colors.onSurfaceInverse, fontSize: font.sm, fontWeight: '500' },
  timerWrap: { alignItems: 'center', justifyContent: 'center', marginTop: spacing.xl, marginBottom: spacing.lg },
  breathRing: {
    position: 'absolute', width: 320, height: 320, borderRadius: 160,
    borderWidth: 1, borderColor: 'rgba(209,196,233,0.35)',
  },
  ring: {
    width: 280, height: 280, borderRadius: 140, borderWidth: 4,
    borderColor: colors.brandPrimary,
    backgroundColor: 'rgba(255,255,255,0.04)',
    alignItems: 'center', justifyContent: 'center',
  },
  timerText: { fontSize: 64, fontWeight: '500', color: colors.onSurfaceInverse, letterSpacing: 1 },
  timerSub: { fontSize: font.base, color: 'rgba(253,251,247,0.6)', marginTop: spacing.sm },
  quoteWrap: { alignItems: 'center', paddingHorizontal: spacing.xxl, marginBottom: spacing.lg },
  quoteText: { fontSize: font.lg, color: colors.onSurfaceInverse, textAlign: 'center', lineHeight: 24 },
  quoteAuthor: { fontSize: font.sm, color: 'rgba(253,251,247,0.6)', marginTop: spacing.sm },
  blockedHeader: {
    textAlign: 'center', color: 'rgba(253,251,247,0.5)',
    fontSize: font.sm, textTransform: 'uppercase', letterSpacing: 1, marginBottom: spacing.md,
  },
  appsRow: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center',
    gap: spacing.sm, paddingHorizontal: spacing.xl,
  },
  appPill: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  appPillText: { color: colors.onSurface, fontSize: font.sm, fontWeight: '500' },
  subtle: { color: 'rgba(253,251,247,0.5)', fontSize: font.sm },
  footer: { marginTop: 'auto', paddingHorizontal: spacing.xl, paddingBottom: spacing.md, gap: spacing.md },
  holdBtn: {
    overflow: 'hidden',
    borderRadius: radius.pill, paddingVertical: spacing.lg,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center', justifyContent: 'center',
  },
  holdFill: {
    position: 'absolute', top: 0, bottom: 0, left: 0,
    backgroundColor: 'rgba(239,154,154,0.35)',
  },
  holdText: { color: colors.onSurfaceInverse, fontSize: font.lg, fontWeight: '500' },
  endBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    paddingVertical: spacing.lg, borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
  },
  endText: { color: colors.onSurfaceInverse, fontSize: font.lg, fontWeight: '500' },
  footHint: { textAlign: 'center', color: 'rgba(253,251,247,0.5)', fontSize: font.sm },
});
