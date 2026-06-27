import React, { useCallback, useState } from 'react';
import { View, Text, Pressable, StyleSheet, FlatList, ActivityIndicator, Switch, TextInput, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { api } from '@/src/lib/api';
import { colors, spacing, radius, font } from '@/src/lib/theme';

type BlockedApp = {
  id: string;
  name: string;
  icon_key?: string | null;
  blocked: boolean;
};

type Settings = {
  focus_minutes: number;
  short_break_minutes: number;
  long_break_minutes: number;
  sessions_before_long_break: number;
  deep_focus_mode: boolean;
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

export default function FocusScreen() {
  const [apps, setApps] = useState<BlockedApp[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');

  const load = useCallback(async () => {
    try {
      const [a, s] = await Promise.all([
        api<BlockedApp[]>('/blocked-apps'),
        api<Settings>('/settings'),
      ]);
      setApps(a);
      setSettings(s);
    } catch {}
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggleApp = async (app: BlockedApp) => {
    const next = !app.blocked;
    setApps((prev) => prev?.map((x) => x.id === app.id ? { ...x, blocked: next } : x) ?? null);
    Haptics.selectionAsync().catch(() => {});
    try { await api(`/blocked-apps/${app.id}`, { method: 'PATCH', body: { blocked: next } }); } catch { load(); }
  };

  const removeApp = async (app: BlockedApp) => {
    setApps((prev) => prev?.filter((x) => x.id !== app.id) ?? null);
    try { await api(`/blocked-apps/${app.id}`, { method: 'DELETE' }); } catch { load(); }
  };

  const toggleDeepFocus = async (v: boolean) => {
    setSettings((prev) => prev ? { ...prev, deep_focus_mode: v } : prev);
    Haptics.selectionAsync().catch(() => {});
    try { await api('/settings', { method: 'PUT', body: { deep_focus_mode: v } }); } catch { load(); }
  };

  const addApp = async () => {
    const n = newName.trim();
    if (!n) return;
    try {
      const created = await api<BlockedApp>('/blocked-apps', {
        method: 'POST',
        body: { name: n, icon_key: 'custom', blocked: true },
      });
      setApps((prev) => prev ? [...prev, created] : [created]);
      setNewName('');
      setShowAdd(false);
    } catch {}
  };

  if (!apps || !settings) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.center}><ActivityIndicator color={colors.brandPrimary} /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="focus-screen">
      <View style={styles.header}>
        <Text style={styles.title}>Focus Mode</Text>
        <Text style={styles.subtitle}>Mute the noise. Make space for deep work.</Text>
      </View>

      <FlatList
        data={apps}
        keyExtractor={(a) => a.id}
        contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: 120 }}
        ListHeaderComponent={
          <View style={[styles.deepCard, { backgroundColor: colors.brandTertiary }]} testID="deep-focus-card">
            <View style={{ flex: 1 }}>
              <Text style={styles.deepTitle}>Deep Focus</Text>
              <Text style={styles.deepText}>
                When on, the timer auto-locks these apps from your routine and reminds you to stay present.
              </Text>
            </View>
            <Switch
              testID="deep-focus-switch"
              value={settings.deep_focus_mode}
              onValueChange={toggleDeepFocus}
              trackColor={{ false: colors.surfaceTertiary, true: colors.onSurface }}
              thumbColor={colors.surfaceSecondary}
            />
          </View>
        }
        renderItem={({ item }) => {
          const meta = ICONS[item.icon_key || 'custom'] || ICONS.custom;
          return (
            <View style={styles.row} testID={`app-row-${item.id}`}>
              <View style={[styles.iconWrap, { backgroundColor: meta.tint }]}>
                <Feather name={meta.icon} size={20} color={colors.onSurface} />
              </View>
              <Text style={styles.appName}>{item.name}</Text>
              <Pressable testID={`app-delete-${item.id}`} onPress={() => removeApp(item)} hitSlop={8} style={styles.miniBtn}>
                <Feather name="trash-2" size={16} color={colors.textMuted} />
              </Pressable>
              <Switch
                testID={`app-toggle-${item.id}`}
                value={item.blocked}
                onValueChange={() => toggleApp(item)}
                trackColor={{ false: colors.surfaceTertiary, true: colors.brandPrimary }}
                thumbColor={colors.surfaceSecondary}
              />
            </View>
          );
        }}
        ListFooterComponent={
          <Pressable testID="add-app-button" onPress={() => setShowAdd(true)} style={styles.addRow}>
            <Feather name="plus" size={18} color={colors.onSurface} />
            <Text style={styles.addRowText}>Add custom app</Text>
          </Pressable>
        }
      />

      <Modal visible={showAdd} transparent animationType="fade" onRequestClose={() => setShowAdd(false)}>
        <View style={styles.modalScrim}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ width: '100%' }}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Block a new app</Text>
              <TextInput
                testID="new-app-name-input"
                value={newName}
                onChangeText={setNewName}
                placeholder="e.g. Discord, Pinterest…"
                placeholderTextColor={colors.textSubtle}
                style={styles.modalInput}
                autoFocus
              />
              <View style={styles.modalActions}>
                <Pressable testID="cancel-new-app" onPress={() => { setShowAdd(false); setNewName(''); }} style={styles.modalSecondary}>
                  <Text style={styles.modalSecondaryText}>Cancel</Text>
                </Pressable>
                <Pressable testID="confirm-new-app" onPress={addApp} style={styles.modalPrimary}>
                  <Text style={styles.modalPrimaryText}>Add</Text>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.lg },
  title: { fontSize: font.xxl, color: colors.onSurface, fontWeight: '500' },
  subtitle: { fontSize: font.base, color: colors.textMuted, marginTop: spacing.xs },
  deepCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.lg,
    padding: spacing.lg, borderRadius: radius.lg, marginBottom: spacing.lg,
  },
  deepTitle: { fontSize: font.lg, color: colors.onSurface, fontWeight: '500' },
  deepText: { fontSize: font.sm, color: colors.onSurfaceTertiary, marginTop: spacing.xs },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg,
    padding: spacing.lg, marginBottom: spacing.sm,
    borderWidth: 1, borderColor: colors.border,
  },
  iconWrap: {
    width: 40, height: 40, borderRadius: radius.pill,
    alignItems: 'center', justifyContent: 'center',
  },
  appName: { flex: 1, color: colors.onSurface, fontSize: font.lg },
  miniBtn: { padding: spacing.xs },
  addRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm, paddingVertical: spacing.lg, marginTop: spacing.sm,
    borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong,
  },
  addRowText: { color: colors.onSurface, fontSize: font.base, fontWeight: '500' },
  modalScrim: { flex: 1, backgroundColor: 'rgba(45,42,38,0.5)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  modalCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.md },
  modalTitle: { fontSize: font.lg, color: colors.onSurface, fontWeight: '500' },
  modalInput: {
    backgroundColor: colors.surfaceTertiary, borderRadius: radius.pill,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md, fontSize: font.lg, color: colors.onSurface,
  },
  modalActions: { flexDirection: 'row', gap: spacing.md, justifyContent: 'flex-end' },
  modalSecondary: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.pill },
  modalSecondaryText: { color: colors.textMuted },
  modalPrimary: { paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: radius.pill, backgroundColor: colors.brandPrimary },
  modalPrimaryText: { color: colors.onBrand, fontWeight: '500' },
});
