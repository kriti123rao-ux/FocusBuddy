import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, Link } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '@/src/lib/auth';
import { colors, spacing, radius, font } from '@/src/lib/theme';

export default function SignupScreen() {
  const { signup } = useAuth();
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter email and password.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      await signup(email.trim(), password, name.trim() || undefined);
      router.replace('/(tabs)');
    } catch (e: any) {
      setError(e?.message || 'Sign up failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brandWrap}>
            <View style={styles.brandCircle}>
              <Feather name="feather" size={28} color={colors.onBrand} />
            </View>
            <Text style={styles.brandName}>Join FocusBuddy</Text>
            <Text style={styles.brandTag}>Quiet your phone. Reclaim your time.</Text>
          </View>

          <View style={styles.form}>
            <Text style={styles.label}>Name (optional)</Text>
            <TextInput
              testID="signup-name-input"
              style={styles.input}
              placeholder="Your name"
              placeholderTextColor={colors.textSubtle}
              value={name}
              onChangeText={setName}
            />
            <Text style={styles.label}>Email</Text>
            <TextInput
              testID="signup-email-input"
              style={styles.input}
              placeholder="you@example.com"
              placeholderTextColor={colors.textSubtle}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <Text style={styles.label}>Password</Text>
            <TextInput
              testID="signup-password-input"
              style={styles.input}
              placeholder="Min. 6 characters"
              placeholderTextColor={colors.textSubtle}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            {error && <Text testID="signup-error" style={styles.error}>{error}</Text>}
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            testID="signup-submit-button"
            onPress={submit}
            disabled={busy}
            style={({ pressed }) => [styles.primaryBtn, (pressed || busy) && { opacity: 0.8 }]}
          >
            <Text style={styles.primaryBtnText}>{busy ? 'Creating account…' : 'Create account'}</Text>
          </Pressable>
          <View style={styles.switchRow}>
            <Text style={styles.switchText}>Already have an account?</Text>
            <Link href="/(auth)/login" asChild>
              <Pressable testID="goto-login-button"><Text style={styles.switchLink}>Log in</Text></Pressable>
            </Link>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  scroll: { padding: spacing.xl, paddingBottom: spacing.xxxl },
  brandWrap: { alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.xl },
  brandCircle: {
    width: 72, height: 72, borderRadius: radius.pill,
    backgroundColor: colors.brandSecondary, alignItems: 'center', justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  brandName: { fontSize: font.xxl, color: colors.onSurface, fontWeight: '500' },
  brandTag: { fontSize: font.base, color: colors.textMuted, marginTop: spacing.xs },
  form: { gap: spacing.sm },
  label: { fontSize: font.sm, color: colors.textMuted, marginTop: spacing.md, marginLeft: spacing.sm },
  input: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    fontSize: font.lg,
    color: colors.onSurface,
    borderWidth: 1, borderColor: colors.border,
  },
  error: { color: colors.onError, marginTop: spacing.md, marginLeft: spacing.sm },
  footer: { padding: spacing.xl, gap: spacing.md },
  primaryBtn: {
    backgroundColor: colors.brandPrimary,
    paddingVertical: spacing.lg + 2,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: font.lg, color: colors.onBrand, fontWeight: '500' },
  switchRow: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm },
  switchText: { color: colors.textMuted },
  switchLink: { color: colors.onSurface, fontWeight: '500' },
});
