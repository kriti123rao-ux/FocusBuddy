import React, { useCallback, useState } from 'react';
import { View, Text, Pressable, StyleSheet, TextInput, FlatList, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { api } from '@/src/lib/api';
import { colors, spacing, radius, font } from '@/src/lib/theme';

type Task = {
  id: string;
  title: string;
  notes?: string | null;
  completed: boolean;
  created_at: string;
};

export default function TasksScreen() {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const t = await api<Task[]>('/tasks');
      setTasks(t);
    } catch {}
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const add = async () => {
    const v = title.trim();
    if (!v) return;
    setBusy(true);
    try {
      const t = await api<Task>('/tasks', { method: 'POST', body: { title: v } });
      setTasks((prev) => prev ? [t, ...prev] : [t]);
      setTitle('');
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch {} finally { setBusy(false); }
  };

  const toggle = async (task: Task) => {
    const next = !task.completed;
    setTasks((prev) => prev?.map((x) => x.id === task.id ? { ...x, completed: next } : x) ?? null);
    if (next) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    try {
      await api<Task>(`/tasks/${task.id}`, { method: 'PATCH', body: { completed: next } });
    } catch { load(); }
  };

  const remove = async (task: Task) => {
    setTasks((prev) => prev?.filter((x) => x.id !== task.id) ?? null);
    try { await api(`/tasks/${task.id}`, { method: 'DELETE' }); } catch { load(); }
  };

  const pending = tasks?.filter(t => !t.completed) ?? [];
  const done = tasks?.filter(t => t.completed) ?? [];

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="tasks-screen">
      <View style={styles.header}>
        <Text style={styles.title}>Tasks</Text>
        <Text style={styles.subtitle}>{pending.length} pending · {done.length} done</Text>
      </View>

      {tasks === null ? (
        <View style={styles.center}><ActivityIndicator color={colors.brandPrimary} /></View>
      ) : tasks.length === 0 ? (
        <View style={styles.empty}>
          <View style={[styles.brandCircle, { backgroundColor: colors.brandSecondary }]}>
            <Feather name="coffee" size={28} color={colors.onBrand} />
          </View>
          <Text style={styles.emptyTitle}>No tasks yet</Text>
          <Text style={styles.emptyText}>Add your first study task below.</Text>
        </View>
      ) : (
        <FlatList
          data={[...pending, ...done]}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: 120 }}
          renderItem={({ item }) => (
            <View style={[styles.row, item.completed && { opacity: 0.55 }]} testID={`task-row-${item.id}`}>
              <Pressable
                testID={`task-toggle-${item.id}`}
                onPress={() => toggle(item)}
                style={[styles.check, item.completed && { backgroundColor: colors.success, borderColor: colors.success }]}
              >
                {item.completed && <Feather name="check" size={14} color={colors.onSurface} />}
              </Pressable>
              <Text style={[styles.taskText, item.completed && { textDecorationLine: 'line-through' }]} numberOfLines={2}>
                {item.title}
              </Text>
              <Pressable testID={`task-delete-${item.id}`} onPress={() => remove(item)} hitSlop={10}>
                <Feather name="x" size={18} color={colors.textMuted} />
              </Pressable>
            </View>
          )}
        />
      )}

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={80}>
        <View style={styles.composer}>
          <TextInput
            testID="task-input"
            value={title}
            onChangeText={setTitle}
            placeholder="Add a task…"
            placeholderTextColor={colors.textSubtle}
            style={styles.input}
            returnKeyType="done"
            onSubmitEditing={add}
          />
          <Pressable
            testID="task-add-button"
            onPress={add}
            disabled={busy || !title.trim()}
            style={({ pressed }) => [styles.addBtn, (pressed || busy || !title.trim()) && { opacity: 0.6 }]}
          >
            <Feather name="plus" size={22} color={colors.onBrand} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.lg },
  title: { fontSize: font.xxl, color: colors.onSurface, fontWeight: '500' },
  subtitle: { fontSize: font.sm, color: colors.textMuted, marginTop: spacing.xs },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, gap: spacing.md },
  brandCircle: { width: 64, height: 64, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  emptyTitle: { fontSize: font.lg, color: colors.onSurface, fontWeight: '500' },
  emptyText: { fontSize: font.base, color: colors.textMuted, textAlign: 'center' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.lg,
    marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border,
  },
  check: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 2,
    borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center',
  },
  taskText: { flex: 1, color: colors.onSurface, fontSize: font.lg },
  composer: {
    flexDirection: 'row', gap: spacing.sm, padding: spacing.lg,
    backgroundColor: colors.surfaceSecondary, borderTopWidth: 1, borderTopColor: colors.border,
  },
  input: {
    flex: 1, backgroundColor: colors.surfaceTertiary, borderRadius: radius.pill,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md, fontSize: font.lg, color: colors.onSurface,
  },
  addBtn: {
    width: 48, height: 48, borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary, alignItems: 'center', justifyContent: 'center',
  },
});
