import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '@/src/lib/api';
import { colors, spacing, radius, font } from '@/src/lib/theme';
import { randomQuote } from '@/src/lib/quotes';
import { useAuth } from '@/src/lib/auth';

type Stats = {
  total_minutes: number;
  total_sessions: number;
  streak_days: number;
  last_7_days: { date: string; minutes: number }[];
};

type Settings = {
  focus_minutes: number;
  short_break_minutes: number;
  long_break_minutes: number;
  sessions_before_long_break: number;
  deep_focus_mode: boolean;
  strict_mode: boolean;
};

type Mode = 'focus' | 'short_break' | 'long_break';

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

const todayKey = () => new Date().toISOString().slice(0, 10);

export default function TimerScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [mode, setMode] = useState<Mode>('focus');
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [running, setRunning] = useState(false);
  const [completedFocus, setCompletedFocus] = useState(0);
  const [quote, setQuote] = useState(randomQuote());
  const [stats, setStats] = useState<Stats | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadSettings = useCallback(async () => {
    try {
      const [s, st] = await Promise.all([
        api<Settings>('/settings'),
        api<Stats>('/sessions/stats').catch(() => null as unknown as Stats),
      ]);
      setSettings(s);
      if (st) setStats(st);
      // initialize timer for current mode if not running
      setSecondsLeft((prev) => {
        if (running) return prev;
        return durationFor(mode, s) * 60;
      });
    } catch {}
  }, [mode, running]);

  useEffect(() => { loadSettings(); }, [loadSettings]);

  // Refresh settings when tab is focused
  useFocusEffect(useCallback(() => { loadSettings(); }, [loadSettings]));

  const durationFor = (m: Mode, s: Settings) => {
    if (m === 'focus') return s.focus_minutes;
    if (m === 'short_break') return s.short_break_minutes;
    return s.long_break_minutes;
  };

  const totalSeconds = useMemo(() => settings ? durationFor(mode, settings) * 60 : 0, [mode, settings]);
  const progress = totalSeconds > 0 ? 1 - secondsLeft / totalSeconds : 0;
  const todayMinutes = useMemo(() => {
    if (!stats) return 0;
    const today = todayKey();
    return stats.last_7_days.find((d) => d.date === today)?.minutes ?? 0;
  }, [stats]);

  const handleComplete = useCallback(async () => {
    setRunning(false);
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    try {
      await api('/sessions', {
        method: 'POST',
        body: {
          duration_minutes: settings ? durationFor(mode, settings) : 25,
          session_type: mode,
          completed: true,
        },
      });
    } catch {}
    if (mode === 'focus') {
      const next = completedFocus + 1;
      setCompletedFocus(next);
      const longBreakEvery = settings?.sessions_before_long_break ?? 4;
      const nextMode: Mode = next % longBreakEvery === 0 ? 'long_break' : 'short_break';
      setMode(nextMode);
      if (settings) setSecondsLeft(durationFor(nextMode, settings) * 60);
      setQuote(randomQuote());
    } else {
      setMode('focus');
      if (settings) setSecondsLeft(durationFor('focus', settings) * 60);
      setQuote(randomQuote());
    }
  }, [settings, mode, completedFocus]);

  useEffect(() => {
    if (!running) return;
    intervalRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          handleComplete();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running, handleComplete]);

  const start = () => {
    if (!settings) return;
    // If user has Deep Focus on and they're starting a focus session,
    // hand off to the immersive Focus Lock (it owns the countdown).
    if (mode === 'focus' && settings.deep_focus_mode) {
      router.push({
        pathname: '/focus-lock',
        params: {
          durationMinutes: String(settings.focus_minutes),
          strict: settings.strict_mode ? '1' : '0',
        },
      });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      return;
    }
    if (secondsLeft <= 0) setSecondsLeft(durationFor(mode, settings) * 60);
    setRunning(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };
  const pause = () => {
    setRunning(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };
  const reset = () => {
    if (!settings) return;
    setRunning(false);
    setSecondsLeft(durationFor(mode, settings) * 60);
    setQuote(randomQuote());
  };

  const switchMode = (m: Mode) => {
    if (running) return;
    setMode(m);
    if (settings) setSecondsLeft(durationFor(m, settings) * 60);
  };

  const accent = mode === 'focus' ? colors.brandPrimary : mode === 'short_break' ? colors.brandSecondary : colors.brandTertiary;

  if (!settings) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.center}><ActivityIndicator color={colors.brandPrimary} /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="timer-screen">
      <LinearGradient
        colors={[colors.surface, accent + '33', colors.surface]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>{greeting()}, {user?.full_name?.split(' ')[0] || 'friend'}</Text>
          <Text style={styles.title}>FocusBuddy</Text>
        </View>
        <Pressable testID="open-settings-button" onPress={() => router.push('/settings')} hitSlop={10} style={styles.iconBtn}>
          <Feather name="settings" size={20} color={colors.onSurface} />
        </Pressable>
      </View>

      <ScrollView
        testID="timer-scroll"
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.modeRow}>
          {(['focus', 'short_break', 'long_break'] as Mode[]).map((m) => (
            <Pressable
              key={m}
              testID={`mode-${m}-button`}
              onPress={() => switchMode(m)}
              style={[styles.modeChip, mode === m && { backgroundColor: colors.onSurface }]}
            >
              <Text style={[styles.modeChipText, mode === m && { color: colors.onSurfaceInverse }]}>
                {m === 'focus' ? 'Focus' : m === 'short_break' ? 'Short break' : 'Long break'}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.timerWrap}>
          <View style={[styles.ring, { borderColor: accent }]}>
            <View style={[styles.ringInner, { backgroundColor: colors.surfaceSecondary }]}>
              <Text testID="timer-display" style={styles.timerText}>{fmt(secondsLeft)}</Text>
              <Text style={styles.timerSub}>{Math.round(progress * 100)}% complete</Text>
              <View style={styles.cycleDots}>
                {Array.from({ length: settings.sessions_before_long_break }).map((_, i) => (
                  <View
                    key={i}
                    style={[
                      styles.cycleDot,
                      i < completedFocus % settings.sessions_before_long_break && { backgroundColor: accent },
                    ]}
                  />
                ))}
              </View>
            </View>
          </View>
        </View>

        <View style={styles.quoteWrap} testID="motivation-quote">
          <Feather name="cloud" size={18} color={colors.textMuted} style={{ marginBottom: spacing.sm }} />
          <Text style={styles.quoteText}>&ldquo;{quote.text}&rdquo;</Text>
          <Text style={styles.quoteAuthor}>— {quote.author}</Text>
        </View>

        <View style={styles.controls}>
          <Pressable testID="timer-reset-button" onPress={reset} style={styles.secondaryBtn}>
            <Feather name="rotate-ccw" size={20} color={colors.onSurface} />
          </Pressable>
          {running ? (
            <Pressable testID="timer-pause-button" onPress={pause} style={[styles.primaryBtn, { backgroundColor: accent }]}>
              <Feather name="pause" size={26} color={colors.onBrand} />
              <Text style={styles.primaryBtnText}>Pause</Text>
            </Pressable>
          ) : (
            <Pressable testID="timer-start-button" onPress={start} style={[styles.primaryBtn, { backgroundColor: accent }]}>
              <Feather name="play" size={26} color={colors.onBrand} />
              <Text style={styles.primaryBtnText}>Start</Text>
            </Pressable>
          )}
          <Pressable testID="timer-skip-button" onPress={handleComplete} style={styles.secondaryBtn}>
            <Feather name="skip-forward" size={20} color={colors.onSurface} />
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>Today's snapshot</Text>
        <View style={styles.snapshotRow}>
          <View style={[styles.snapshotCard, { backgroundColor: colors.brandPrimary }]} testID="snapshot-today">
            <Feather name="clock" size={18} color={colors.onSurface} />
            <Text style={styles.snapshotValue}>{todayMinutes}m</Text>
            <Text style={styles.snapshotLabel}>Focused today</Text>
          </View>
          <View style={[styles.snapshotCard, { backgroundColor: colors.brandSecondary }]} testID="snapshot-streak">
            <Feather name="zap" size={18} color={colors.onSurface} />
            <Text style={styles.snapshotValue}>{stats?.streak_days ?? 0}</Text>
            <Text style={styles.snapshotLabel}>Day streak</Text>
          </View>
          <View style={[styles.snapshotCard, { backgroundColor: colors.brandTertiary }]} testID="snapshot-sessions">
            <Feather name="check-circle" size={18} color={colors.onSurface} />
            <Text style={styles.snapshotValue}>{stats?.total_sessions ?? 0}</Text>
            <Text style={styles.snapshotLabel}>Total sessions</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Tiny rituals</Text>
        <View style={styles.tipCard} testID="tip-card">
          <View style={[styles.tipBadge, { backgroundColor: colors.brandSecondary }]}>
            <Feather name="wind" size={18} color={colors.onSurface} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.tipTitle}>Take a deep breath</Text>
            <Text style={styles.tipText}>
              Inhale for 4, hold for 4, exhale for 6. Settle in before you press play.
            </Text>
          </View>
        </View>

        <View style={styles.tipCard}>
          <View style={[styles.tipBadge, { backgroundColor: colors.brandTertiary }]}>
            <Feather name="shield" size={18} color={colors.onSurface} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.tipTitle}>Mute the noise</Text>
            <Text style={styles.tipText}>
              Visit the Focus tab to silence apps that pull you away from your study flow.
            </Text>
          </View>
        </View>

        <View style={styles.tipCard}>
          <View style={[styles.tipBadge, { backgroundColor: colors.brandPrimary }]}>
            <Feather name="bookmark" size={18} color={colors.onSurface} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.tipTitle}>Park a task</Text>
            <Text style={styles.tipText}>
              Drop one tiny goal in Tasks. Finishing a small thing is calming fuel.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.sm,
  },
  greeting: { fontSize: font.sm, color: colors.textMuted, marginBottom: spacing.xs },
  title: { fontSize: font.xxl, fontWeight: '500', color: colors.onSurface, letterSpacing: 0.3 },
  iconBtn: {
    width: 40, height: 40, borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.border,
  },
  scrollContent: { paddingBottom: 120 },
  modeRow: {
    flexDirection: 'row', justifyContent: 'center', gap: spacing.sm,
    marginTop: spacing.md, paddingHorizontal: spacing.xl,
  },
  modeChip: {
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary,
  },
  modeChipText: { color: colors.onSurfaceTertiary, fontSize: font.sm, fontWeight: '500' },
  timerWrap: { alignItems: 'center', justifyContent: 'center', marginTop: spacing.xl, marginBottom: spacing.lg },
  ring: {
    width: 280, height: 280, borderRadius: 140, borderWidth: 8,
    alignItems: 'center', justifyContent: 'center',
  },
  ringInner: {
    width: 248, height: 248, borderRadius: 124,
    alignItems: 'center', justifyContent: 'center',
  },
  timerText: { fontSize: 64, fontWeight: '500', color: colors.onSurface, letterSpacing: 1 },
  timerSub: { fontSize: font.base, color: colors.textMuted, marginTop: spacing.sm },
  cycleDots: { flexDirection: 'row', gap: 6, marginTop: spacing.md },
  cycleDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.surfaceTertiary },
  quoteWrap: {
    alignItems: 'center', paddingHorizontal: spacing.xxl,
    marginTop: spacing.lg, marginBottom: spacing.lg,
  },
  quoteText: {
    fontSize: font.lg, color: colors.onSurface, textAlign: 'center', lineHeight: 24, fontWeight: '400',
  },
  quoteAuthor: { fontSize: font.sm, color: colors.textMuted, marginTop: spacing.sm },
  controls: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.lg, paddingHorizontal: spacing.xl, marginBottom: spacing.xl,
  },
  secondaryBtn: {
    width: 52, height: 52, borderRadius: radius.pill,
    backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  primaryBtn: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingHorizontal: spacing.xxl, paddingVertical: spacing.lg,
    borderRadius: radius.pill,
  },
  primaryBtnText: { fontSize: font.lg, color: colors.onBrand, fontWeight: '500' },
  sectionTitle: {
    fontSize: font.sm, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 1,
    marginHorizontal: spacing.xl, marginTop: spacing.lg, marginBottom: spacing.md,
  },
  snapshotRow: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.xl },
  snapshotCard: {
    flex: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm,
    minHeight: 110, justifyContent: 'space-between',
  },
  snapshotValue: { fontSize: font.xxl, color: colors.onSurface, fontWeight: '500' },
  snapshotLabel: { fontSize: 11, color: colors.onSurface, opacity: 0.7 },
  tipCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    marginHorizontal: spacing.xl, marginBottom: spacing.md,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.lg,
    borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
  },
  tipBadge: {
    width: 40, height: 40, borderRadius: radius.pill,
    alignItems: 'center', justifyContent: 'center',
  },
  tipTitle: { fontSize: font.lg, color: colors.onSurface, fontWeight: '500' },
  tipText: { fontSize: font.sm, color: colors.textMuted, marginTop: spacing.xs, lineHeight: 18 },
});
