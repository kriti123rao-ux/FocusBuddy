import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, Animated, TextInput, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '@/src/lib/api';
import { colors, spacing, radius, font } from '@/src/lib/theme';

type Pet = {
  name: string;
  xp: number;
  tokens: number;
  accessory: string;
  color: string;
  last_fed_at?: string | null;
  last_focus_at?: string | null;
  created_at: string;
};

// XP needed to reach next level. Curve: level n requires n*50 cumulative XP.
const xpForLevel = (lvl: number) => lvl * 50;
const levelFromXp = (xp: number) => {
  let lvl = 1;
  while (xp >= xpForLevel(lvl)) {
    xp -= xpForLevel(lvl);
    lvl += 1;
  }
  return { level: lvl, xpInLevel: xp, xpNeeded: xpForLevel(lvl) };
};

const stageFor = (lvl: number) => {
  if (lvl <= 2) return 'Baby';
  if (lvl <= 5) return 'Kid';
  if (lvl <= 9) return 'Teen';
  return 'Wise';
};

const COLOR_TINTS: Record<string, string> = {
  mint: colors.brandSecondary,
  lavender: colors.brandPrimary,
  peach: colors.brandTertiary,
};

const moodFor = (pet: Pet): { label: string; icon: keyof typeof Feather.glyphMap; bubble: string } => {
  const now = Date.now();
  const fed = pet.last_fed_at ? Date.parse(pet.last_fed_at) : 0;
  const focused = pet.last_focus_at ? Date.parse(pet.last_focus_at) : 0;
  const sinceFocus = now - focused;
  if (pet.tokens > 0) {
    return { label: 'Peckish', icon: 'coffee', bubble: 'I\'ve earned a treat! 🍃' };
  }
  if (sinceFocus < 1000 * 60 * 10) {
    return { label: 'Proud', icon: 'smile', bubble: 'Look at us — that was a lovely session.' };
  }
  if (focused === 0) {
    return { label: 'Curious', icon: 'sun', bubble: 'I\'m ready when you are. Let\'s start a session?' };
  }
  if (sinceFocus > 1000 * 60 * 60 * 24) {
    return { label: 'Sleepy', icon: 'moon', bubble: 'I\'ve been waiting… one short session today?' };
  }
  if (now - fed < 1000 * 60 * 5) {
    return { label: 'Happy', icon: 'heart', bubble: 'Yum! Thank you.' };
  }
  return { label: 'Content', icon: 'cloud', bubble: 'Whenever you\'re ready.' };
};

export default function PetScreen() {
  const [pet, setPet] = useState<Pet | null>(null);
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [feeding, setFeeding] = useState(false);
  const bounce = useRef(new Animated.Value(0)).current;

  const load = useCallback(async () => {
    try { setPet(await api<Pet>('/pet')); } catch {}
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Idle breathing animation
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounce, { toValue: 1, duration: 1800, useNativeDriver: true }),
        Animated.timing(bounce, { toValue: 0, duration: 1800, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bounce]);

  const playBounce = () => {
    Animated.sequence([
      Animated.timing(bounce, { toValue: 1.6, duration: 180, useNativeDriver: true }),
      Animated.spring(bounce, { toValue: 0, useNativeDriver: true, friction: 4 }),
    ]).start();
  };

  const feed = async () => {
    if (!pet || pet.tokens <= 0 || feeding) return;
    setFeeding(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    playBounce();
    try {
      const updated = await api<Pet>('/pet/feed', { method: 'POST' });
      setPet(updated);
    } catch {} finally { setFeeding(false); }
  };

  const startEdit = () => {
    if (!pet) return;
    setNameDraft(pet.name);
    setEditing(true);
  };

  const saveName = async () => {
    const v = nameDraft.trim();
    if (!v || !pet || v === pet.name) {
      setEditing(false);
      return;
    }
    try {
      const updated = await api<Pet>('/pet', { method: 'PATCH', body: { name: v } });
      setPet(updated);
    } catch {}
    setEditing(false);
  };

  const setColor = async (color: string) => {
    if (!pet || pet.color === color) return;
    Haptics.selectionAsync().catch(() => {});
    setPet({ ...pet, color });
    try { await api<Pet>('/pet', { method: 'PATCH', body: { color } }); } catch { load(); }
  };

  const setAccessory = async (accessory: string) => {
    if (!pet || pet.accessory === accessory) return;
    Haptics.selectionAsync().catch(() => {});
    setPet({ ...pet, accessory });
    try { await api<Pet>('/pet', { method: 'PATCH', body: { accessory } }); } catch { load(); }
  };

  if (!pet) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.center}><ActivityIndicator color={colors.brandPrimary} /></View>
      </SafeAreaView>
    );
  }

  const { level, xpInLevel, xpNeeded } = levelFromXp(pet.xp);
  const progress = Math.min(1, xpInLevel / xpNeeded);
  const stage = stageFor(level);
  const mood = moodFor(pet);
  const tint = COLOR_TINTS[pet.color] || COLOR_TINTS.mint;

  const lvlUnlocks = {
    glasses: 3,
    crown: 7,
    lavender: 2,
    peach: 4,
  };

  const bounceY = bounce.interpolate({ inputRange: [0, 1, 1.6], outputRange: [0, -8, -28] });
  const bounceScale = bounce.interpolate({ inputRange: [0, 1, 1.6], outputRange: [1, 1.02, 1.08] });

  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="pet-screen">
      <LinearGradient
        colors={[colors.surface, tint + '40', colors.surface]}
        style={StyleSheet.absoluteFill}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View>
            <Text style={styles.kicker}>Your study companion</Text>
            {editing ? (
              <TextInput
                testID="pet-name-input"
                style={styles.nameInput}
                value={nameDraft}
                onChangeText={setNameDraft}
                onBlur={saveName}
                onSubmitEditing={saveName}
                autoFocus
                maxLength={24}
              />
            ) : (
              <Pressable testID="pet-name" onPress={startEdit} hitSlop={8}>
                <Text style={styles.name}>{pet.name} <Feather name="edit-3" size={16} color={colors.textMuted} /></Text>
              </Pressable>
            )}
            <Text style={styles.stage}>Level {level} · {stage} · {mood.label}</Text>
          </View>
        </View>

        <Pressable onPress={playBounce} testID="pet-tap-area">
          <View style={[styles.stageCircle, { backgroundColor: tint }]}>
            <Animated.View style={{ transform: [{ translateY: bounceY }, { scale: bounceScale }] }}>
              <Image
                source={require('../../assets/images/icon.png')}
                style={styles.mascot}
                resizeMode="contain"
              />
            </Animated.View>
          </View>
        </Pressable>

        <View style={styles.bubble} testID="pet-bubble">
          <Feather name={mood.icon} size={14} color={colors.onSurface} style={{ marginRight: spacing.xs }} />
          <Text style={styles.bubbleText}>{mood.bubble}</Text>
        </View>

        <View style={styles.xpRow}>
          <Text style={styles.xpLabel}>XP</Text>
          <View style={styles.xpBar}>
            <View style={[styles.xpFill, { width: `${progress * 100}%`, backgroundColor: tint }]} />
          </View>
          <Text style={styles.xpValue}>{xpInLevel}/{xpNeeded}</Text>
        </View>

        <View style={styles.statRow}>
          <View style={[styles.statCard, { backgroundColor: colors.brandPrimary }]} testID="pet-tokens">
            <Feather name="gift" size={18} color={colors.onSurface} />
            <Text style={styles.statValue}>{pet.tokens}</Text>
            <Text style={styles.statLabel}>Treats</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.brandSecondary }]} testID="pet-xp">
            <Feather name="zap" size={18} color={colors.onSurface} />
            <Text style={styles.statValue}>{pet.xp}</Text>
            <Text style={styles.statLabel}>Total XP</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.brandTertiary }]} testID="pet-level">
            <Feather name="award" size={18} color={colors.onSurface} />
            <Text style={styles.statValue}>{level}</Text>
            <Text style={styles.statLabel}>Level</Text>
          </View>
        </View>

        <Pressable
          testID="pet-feed-button"
          onPress={feed}
          disabled={pet.tokens <= 0 || feeding}
          style={({ pressed }) => [
            styles.feedBtn,
            { backgroundColor: pet.tokens > 0 ? colors.onSurface : colors.surfaceTertiary },
            (pressed || feeding) && { opacity: 0.85 },
          ]}
        >
          <Feather name="gift" size={20} color={pet.tokens > 0 ? colors.onSurfaceInverse : colors.textMuted} />
          <Text style={[styles.feedText, { color: pet.tokens > 0 ? colors.onSurfaceInverse : colors.textMuted }]}>
            {pet.tokens > 0 ? `Feed ${pet.name} (+5 XP)` : 'Earn a treat by finishing a focus session'}
          </Text>
        </Pressable>

        <Text style={styles.sectionTitle}>Coat colour</Text>
        <View style={styles.chipsRow}>
          {(['mint', 'lavender', 'peach'] as const).map((c) => {
            const lockedAtLvl = c === 'mint' ? 1 : c === 'lavender' ? lvlUnlocks.lavender : lvlUnlocks.peach;
            const locked = level < lockedAtLvl;
            const active = pet.color === c;
            return (
              <Pressable
                key={c}
                testID={`color-${c}`}
                onPress={() => !locked && setColor(c)}
                disabled={locked}
                style={[
                  styles.chip,
                  { backgroundColor: COLOR_TINTS[c], opacity: locked ? 0.4 : 1 },
                  active && { borderWidth: 2, borderColor: colors.onSurface },
                ]}
              >
                <Text style={styles.chipText}>{c}{locked ? ` · L${lockedAtLvl}` : ''}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>Accessory</Text>
        <View style={styles.chipsRow}>
          {([
            { key: 'headphones', label: 'Headphones', icon: 'headphones', lvl: 1 },
            { key: 'glasses', label: 'Glasses', icon: 'eye', lvl: lvlUnlocks.glasses },
            { key: 'crown', label: 'Crown', icon: 'star', lvl: lvlUnlocks.crown },
            { key: 'none', label: 'None', icon: 'circle', lvl: 1 },
          ] as const).map((a) => {
            const locked = level < a.lvl;
            const active = pet.accessory === a.key;
            return (
              <Pressable
                key={a.key}
                testID={`accessory-${a.key}`}
                onPress={() => !locked && setAccessory(a.key)}
                disabled={locked}
                style={[
                  styles.chip,
                  { backgroundColor: colors.surfaceSecondary, opacity: locked ? 0.45 : 1, borderWidth: 1, borderColor: active ? colors.onSurface : colors.border },
                ]}
              >
                <Feather name={a.icon as keyof typeof Feather.glyphMap} size={14} color={colors.onSurface} />
                <Text style={[styles.chipText, { color: colors.onSurface }]}>{a.label}{locked ? ` · L${a.lvl}` : ''}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.tipCard}>
          <View style={[styles.tipBadge, { backgroundColor: tint }]}>
            <Feather name="info" size={16} color={colors.onSurface} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.tipTitle}>How {pet.name} grows</Text>
            <Text style={styles.tipText}>
              Every completed focus session feeds {pet.name} XP (one per minute) and one treat.
              Spend treats to feed and earn bonus XP. New colours and accessories unlock as your buddy levels up.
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
  header: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.md },
  kicker: { fontSize: font.sm, color: colors.textMuted, marginBottom: spacing.xs },
  name: { fontSize: font.xxl, color: colors.onSurface, fontWeight: '500' },
  nameInput: {
    fontSize: font.xxl, color: colors.onSurface, fontWeight: '500',
    borderBottomWidth: 1, borderBottomColor: colors.borderStrong, paddingBottom: 2,
  },
  stage: { fontSize: font.sm, color: colors.textMuted, marginTop: spacing.xs },
  stageCircle: {
    alignSelf: 'center', width: 220, height: 220, borderRadius: 110,
    alignItems: 'center', justifyContent: 'center',
    marginTop: spacing.md, marginBottom: spacing.lg,
    overflow: 'hidden',
  },
  mascot: { width: 200, height: 200 },
  bubble: {
    flexDirection: 'row', alignItems: 'center',
    alignSelf: 'center', backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border,
    marginBottom: spacing.lg,
  },
  bubbleText: { color: colors.onSurface, fontSize: font.base, fontStyle: 'italic' },
  xpRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingHorizontal: spacing.xl, marginBottom: spacing.lg,
  },
  xpLabel: { fontSize: font.sm, color: colors.textMuted, fontWeight: '500' },
  xpBar: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.surfaceTertiary, overflow: 'hidden' },
  xpFill: { height: '100%', borderRadius: 4 },
  xpValue: { fontSize: font.sm, color: colors.textMuted, minWidth: 60, textAlign: 'right' },
  statRow: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.xl, marginBottom: spacing.lg },
  statCard: { flex: 1, padding: spacing.lg, borderRadius: radius.lg, gap: spacing.sm, minHeight: 100, justifyContent: 'space-between' },
  statValue: { fontSize: font.xxl, color: colors.onSurface, fontWeight: '500' },
  statLabel: { fontSize: 11, color: colors.onSurface, opacity: 0.7 },
  feedBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    marginHorizontal: spacing.xl, paddingVertical: spacing.lg,
    borderRadius: radius.pill, marginBottom: spacing.lg,
  },
  feedText: { fontSize: font.lg, fontWeight: '500' },
  sectionTitle: {
    fontSize: font.sm, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 1,
    marginHorizontal: spacing.xl, marginTop: spacing.sm, marginBottom: spacing.sm,
  },
  chipsRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm,
    paddingHorizontal: spacing.xl, marginBottom: spacing.md,
  },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  chipText: { color: colors.onSurface, fontSize: font.sm, fontWeight: '500', textTransform: 'capitalize' },
  tipCard: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md,
    backgroundColor: colors.surfaceTertiary,
    marginHorizontal: spacing.xl, padding: spacing.lg,
    borderRadius: radius.lg, marginTop: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  tipBadge: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  tipTitle: { fontSize: font.base, color: colors.onSurface, fontWeight: '500' },
  tipText: { fontSize: font.sm, color: colors.onSurfaceTertiary, marginTop: spacing.xs, lineHeight: 18 },
});
