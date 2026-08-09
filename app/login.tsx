/**
 * Login — the real entry point (signups are closed on this instance).
 *
 * On success, useAuth().signIn stores the token, which flips the
 * Stack.Protected guard in app/_layout.tsx and swaps straight into the tabs
 * — no manual navigation call needed here.
 */
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react-native';
import { Button, Input, useToast } from '../components/ui';
import { useAuth } from '../lib/api';
import { colors, spacing, textStyles } from '../theme/tokens';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const { show } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = email.trim().length > 0 && password.length > 0 && !submitting;

  const onSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
    } catch (e) {
      show(e instanceof Error ? e.message : 'Could not sign in', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.content}>
          <View style={styles.brand}>
            <View style={styles.brandMark}>
              <ShieldCheck size={26} color={colors.goldhi} />
            </View>
            <Text style={styles.brandTitle}>NARCO PROTOCOL</Text>
            <Text style={styles.brandSubtitle}>Discipline, logged daily.</Text>
          </View>

          <View style={styles.form}>
            <Input
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="next"
            />
            <View style={styles.passwordField}>
              <Input
                label="Password"
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={onSubmit}
                style={styles.passwordInput}
              />
              <Pressable
                onPress={() => setShowPassword((v) => !v)}
                style={styles.eyeToggle}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} color={colors.faint} /> : <Eye size={18} color={colors.faint} />}
              </Pressable>
            </View>

            <Button variant="gold" onPress={onSubmit} disabled={!canSubmit} loading={submitting} style={styles.submit}>
              Enter the protocol
            </Button>
          </View>

          <View style={styles.footer}>
            <Lock size={12} color={colors.faint} />
            <Text style={styles.footerText}>Your session stays on this device.</Text>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.void },
  flex: { flex: 1 },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
    gap: spacing.xxxl,
  },
  brand: { alignItems: 'center', gap: spacing.xs },
  brandMark: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  brandTitle: {
    ...textStyles.displayNum,
    fontSize: 22,
    color: colors.cream,
  },
  brandSubtitle: { fontSize: 13.5, color: colors.faint },
  form: { gap: spacing.lg },
  passwordField: { position: 'relative', justifyContent: 'center' },
  passwordInput: { paddingRight: 44 },
  eyeToggle: {
    position: 'absolute',
    right: spacing.md,
    bottom: 0,
    height: 44,
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submit: { marginTop: spacing.sm },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  footerText: { fontSize: 12, color: colors.faint },
});
