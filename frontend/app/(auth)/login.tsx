import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, Link } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '@/src/lib/auth';
import { colors, spacing, radius, font } from '@/src/lib/theme';

export default function LoginScreen() {
  const { login } = useAuth();
  const router = useRouter();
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
    setBusy(true);
    try {
      await login(email.trim(), password);
      router.replace('/(tabs)');
    } catch (e: any) {
      setError(e?.message || 'Login failed');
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
              <Feather name="moon" size={28} color={colors.onBrand} />
            </View>
            <Text style={styles.brandName}>FocusBuddy</Text>
            <Text style={styles.brandTag}>Your calm study companion</Text>
          </View>

          <View style={styles.form}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              testID="login-email-input"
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
              testID="login-password-input"
              style={styles.input}
              placeholder="••••••••"
              placeholderTextColor={colors.textSubtle}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            {error && <Text testID="login-error" style={styles.error}>{error}</Text>}
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            testID="login-submit-button"
            onPress={submit}
            disabled={busy}
            style={({ pressed }) => [styles.primaryBtn, (pressed || busy) && { opacity: 0.8 }]}
          >
            <Text style={styles.primaryBtnText}>{busy ? 'Signing in…' : 'Log in'}</Text>
          </Pressable>
          <View style={styles.switchRow}>
            <Text style={styles.switchText}>New here?</Text>
            <Link href="/(auth)/signup" asChild>
              <Pressable testID="goto-signup-button"><Text style={styles.switchLink}>Create account</Text></Pressable>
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
  brandWrap: { alignItems: 'center', marginTop: spacing.xxl, marginBottom: spacing.xxxl },
  brandCircle: {
    width: 72, height: 72, borderRadius: radius.pill,
    backgroundColor: colors.brandPrimary, alignItems: 'center', justifyContent: 'center',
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
