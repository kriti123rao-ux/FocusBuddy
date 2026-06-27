import React, { useCallback, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { api } from '@/src/lib/api';
import { useAuth } from '@/src/lib/auth';
import { colors, spacing, radius, font } from '@/src/lib/theme';

type Settings = {
  focus_minutes: number;
  short_break_minutes: number;
  long_break_minutes: number;
  sessions_before_long_break: number;
  deep_focus_mode: boolean;
};

const PRESETS: Record<string, number[]> = {
  focus_minutes: [15, 20, 25, 30, 45, 50, 60],
  short_break_minutes: [3, 5, 7, 10],
  long_break_minutes: [10, 15, 20, 30],
  sessions_before_long_break: [2, 3, 4, 5, 6],
};

const LABELS: Record<keyof Settings, string> = {
  focus_minutes: 'Focus duration',
  short_break_minutes: 'Short break',
  long_break_minutes: 'Long break',
  sessions_before_long_break: 'Sessions before long break',
  deep_focus_mode: 'Deep focus mode',
};

const SUFFIX: Record<string, string> = {
  focus_minutes: 'min',
  short_break_minutes: 'min',
  long_break_minutes: 'min',
  sessions_before_long_break: '',
};

export default function SettingsScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [settings, setSettings] = useState<Settings | null>(null);

  const load = useCallback(async () => {
    try { setSettings(await api<Settings>('/settings')); } catch {}
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const update = async (patch: Partial<Settings>) => {
    setSettings((prev) => prev ? { ...prev, ...patch } : prev);
    try { await api('/settings', { method: 'PUT', body: patch }); } catch { load(); }
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  if (!settings) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.center}><ActivityIndicator color={colors.brandPrimary} /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="settings-screen">
      <View style={styles.header}>
        <Pressable testID="settings-back-button" onPress={() => router.back()} hitSlop={10}>
          <Feather name="chevron-left" size={26} color={colors.onSurface} />
        </Pressable>
        <Text style={styles.title}>Settings</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingBottom: 80 }}>
        <View style={styles.userCard}>
          <View style={[styles.avatar, { backgroundColor: colors.brandPrimary }]}>
            <Feather name="user" size={22} color={colors.onSurface} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName}>{user?.full_name || 'Welcome'}</Text>
            <Text style={styles.userEmail}>{user?.email}</Text>
          </View>
        </View>

        <Text style={styles.section}>Timer</Text>
        {(['focus_minutes', 'short_break_minutes', 'long_break_minutes', 'sessions_before_long_break'] as const).map((k) => (
          <View style={styles.settingCard} key={k}>
            <Text style={styles.settingLabel}>{LABELS[k]}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.sm }}>
              {PRESETS[k].map((v) => {
                const active = settings[k] === v;
                return (
                  <Pressable
                    key={v}
                    testID={`setting-${k}-${v}`}
                    onPress={() => update({ [k]: v } as Partial<Settings>)}
                    style={[styles.chip, active && { backgroundColor: colors.onSurface }]}
                  >
                    <Text style={[styles.chipText, active && { color: colors.onSurfaceInverse }]}>{v}{SUFFIX[k] ? ' ' + SUFFIX[k] : ''}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ))}

        <Pressable testID="logout-button" onPress={handleLogout} style={styles.logoutBtn}>
          <Feather name="log-out" size={18} color={colors.onError} />
          <Text style={styles.logoutText}>Log out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.md,
  },
  title: { fontSize: font.xl, color: colors.onSurface, fontWeight: '500' },
  userCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.lg,
    backgroundColor: colors.surfaceSecondary, padding: spacing.lg, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border, marginBottom: spacing.lg,
  },
  avatar: { width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  userName: { fontSize: font.lg, color: colors.onSurface, fontWeight: '500' },
  userEmail: { fontSize: font.sm, color: colors.textMuted, marginTop: spacing.xs },
  section: { fontSize: font.sm, color: colors.textMuted, marginTop: spacing.md, marginBottom: spacing.sm, marginLeft: spacing.sm, textTransform: 'uppercase', letterSpacing: 1 },
  settingCard: {
    backgroundColor: colors.surfaceSecondary, padding: spacing.lg,
    borderRadius: radius.lg, marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  settingLabel: { fontSize: font.lg, color: colors.onSurface, marginBottom: spacing.sm },
  chip: {
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    backgroundColor: colors.surfaceTertiary, borderRadius: radius.pill,
  },
  chipText: { color: colors.onSurfaceTertiary, fontWeight: '500' },
  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm, padding: spacing.lg, borderRadius: radius.pill,
    backgroundColor: colors.error, marginTop: spacing.xl,
  },
  logoutText: { color: colors.onError, fontWeight: '500', fontSize: font.lg },
});
