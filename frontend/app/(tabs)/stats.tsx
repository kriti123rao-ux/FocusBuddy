import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { api } from '@/src/lib/api';
import { colors, spacing, radius, font } from '@/src/lib/theme';

type Stats = {
  total_minutes: number;
  total_sessions: number;
  streak_days: number;
  last_7_days: { date: string; minutes: number }[];
};

const dayLabel = (iso: string) => {
  const d = new Date(iso + 'T00:00:00Z');
  return d.toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' });
};

export default function StatsScreen() {
  const [stats, setStats] = useState<Stats | null>(null);

  const load = useCallback(async () => {
    try {
      const s = await api<Stats>('/sessions/stats');
      setStats(s);
    } catch {}
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!stats) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.center}><ActivityIndicator color={colors.brandPrimary} /></View>
      </SafeAreaView>
    );
  }

  const maxMin = Math.max(1, ...stats.last_7_days.map((d) => d.minutes));
  const hours = (stats.total_minutes / 60).toFixed(1);

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="stats-screen">
      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingBottom: 120 }}>
        <Text style={styles.title}>Your journey</Text>
        <Text style={styles.subtitle}>A quiet record of your focus.</Text>

        <View style={styles.cardsRow}>
          <View style={[styles.metricCard, { backgroundColor: colors.brandPrimary }]} testID="stat-total-time">
            <Feather name="clock" size={20} color={colors.onSurface} />
            <Text style={styles.metricValue}>{hours}h</Text>
            <Text style={styles.metricLabel}>Total focus</Text>
          </View>
          <View style={[styles.metricCard, { backgroundColor: colors.brandSecondary }]} testID="stat-sessions">
            <Feather name="check-circle" size={20} color={colors.onSurface} />
            <Text style={styles.metricValue}>{stats.total_sessions}</Text>
            <Text style={styles.metricLabel}>Sessions</Text>
          </View>
        </View>

        <View style={[styles.streakCard]} testID="stat-streak">
          <View style={[styles.streakBadge, { backgroundColor: colors.brandTertiary }]}>
            <Feather name="zap" size={20} color={colors.onSurface} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.streakValue}>{stats.streak_days} day{stats.streak_days === 1 ? '' : 's'} streak</Text>
            <Text style={styles.streakLabel}>Keep your gentle rhythm going.</Text>
          </View>
        </View>

        <View style={styles.chartCard} testID="stat-chart">
          <Text style={styles.chartTitle}>Last 7 days</Text>
          <View style={styles.bars}>
            {stats.last_7_days.map((d) => {
              const h = Math.max(6, (d.minutes / maxMin) * 140);
              return (
                <View key={d.date} style={styles.barCol}>
                  <View style={[styles.bar, { height: h, backgroundColor: d.minutes > 0 ? colors.brandPrimary : colors.surfaceTertiary }]} />
                  <Text style={styles.barLabel}>{dayLabel(d.date)}</Text>
                  <Text style={styles.barValue}>{d.minutes}m</Text>
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: font.xxl, color: colors.onSurface, fontWeight: '500' },
  subtitle: { fontSize: font.base, color: colors.textMuted, marginTop: spacing.xs, marginBottom: spacing.xl },
  cardsRow: { flexDirection: 'row', gap: spacing.md },
  metricCard: {
    flex: 1, padding: spacing.lg, borderRadius: radius.lg, gap: spacing.sm,
  },
  metricValue: { fontSize: font.xxxl, color: colors.onSurface, fontWeight: '500' },
  metricLabel: { fontSize: font.sm, color: colors.onSurface, opacity: 0.7 },
  streakCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.lg,
    backgroundColor: colors.surfaceSecondary, padding: spacing.lg,
    borderRadius: radius.lg, marginTop: spacing.lg,
    borderWidth: 1, borderColor: colors.border,
  },
  streakBadge: { width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  streakValue: { fontSize: font.lg, color: colors.onSurface, fontWeight: '500' },
  streakLabel: { fontSize: font.sm, color: colors.textMuted, marginTop: spacing.xs },
  chartCard: {
    backgroundColor: colors.surfaceSecondary, padding: spacing.lg, borderRadius: radius.lg,
    marginTop: spacing.lg, borderWidth: 1, borderColor: colors.border,
  },
  chartTitle: { fontSize: font.lg, color: colors.onSurface, fontWeight: '500', marginBottom: spacing.lg },
  bars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 200 },
  barCol: { alignItems: 'center', gap: spacing.xs, flex: 1 },
  bar: { width: 18, borderRadius: radius.sm },
  barLabel: { fontSize: font.sm, color: colors.textMuted, marginTop: spacing.xs },
  barValue: { fontSize: 10, color: colors.textSubtle },
});
