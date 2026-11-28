import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyRound } from 'lucide-react-native';
import { Button } from '../common/Button';
import { GoogleIcon } from '../icons/GoogleIcon';
import { AuthMethod } from '../../types';
import { radii, spacing, ThemeColors, useColors } from '../../theme';

interface AccountDeletionDialogProps {
  visible: boolean;
  authMethod: AuthMethod | null;
  password: string;
  onPasswordChange: (value: string) => void;
  confirmation: string;
  onConfirmationChange: (value: string) => void;
  loading: boolean;
  preparingGoogle: boolean;
  googleChallengeReady: boolean;
  googleReady: boolean;
  googleLoading: boolean;
  error: string | null;
  onPrepareGoogle: () => void;
  onConfirmPassword: () => void;
  onConfirmGoogle: () => void;
  onCancel: () => void;
}

export function AccountDeletionDialog({
  visible,
  authMethod,
  password,
  onPasswordChange,
  confirmation,
  onConfirmationChange,
  loading,
  preparingGoogle,
  googleChallengeReady,
  googleReady,
  googleLoading,
  error,
  onPrepareGoogle,
  onConfirmPassword,
  onConfirmGoogle,
  onCancel,
}: AccountDeletionDialogProps) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isGoogleAccount = authMethod === 'google';
  const confirmationValid = confirmation.trim().toUpperCase() === 'EXCLUIR';
  const busy = loading || preparingGoogle || googleLoading;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={busy ? undefined : onCancel}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={busy ? undefined : onCancel}
        />
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title} accessibilityRole="header">
            Excluir conta
          </Text>
          <Text style={styles.message}>
            Todos os seus dados financeiros, transações, categorias e metas serão apagados permanentemente. Esta ação não pode ser desfeita.
          </Text>

          {isGoogleAccount ? (
            <>
              <View style={styles.infoRow}>
                <GoogleIcon size={20} />
                <Text style={styles.infoText}>
                  Confirme novamente com a mesma conta Google usada no CifraWealth.
                </Text>
              </View>
              {!googleChallengeReady ? (
                <Button
                  title="Preparar confirmação Google"
                  variant="secondary"
                  icon={<KeyRound size={17} color={colors.textSecondary} />}
                  onPress={onPrepareGoogle}
                  loading={preparingGoogle}
                  disabled={!confirmationValid || busy}
                />
              ) : (
                <Button
                  title="Continuar com Google"
                  variant="secondary"
                  icon={<GoogleIcon size={18} />}
                  onPress={onConfirmGoogle}
                  loading={googleLoading}
                  disabled={!confirmationValid || !googleReady || busy}
                />
              )}
              {googleChallengeReady && !googleReady ? (
                <Text style={styles.helperText}>Preparando a confirmação segura do Google…</Text>
              ) : null}
            </>
          ) : (
            <>
              <Text style={styles.label}>Confirme sua senha</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={onPasswordChange}
                placeholder="Sua senha atual"
                placeholderTextColor={colors.textSubtle}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                editable={!busy}
                returnKeyType="done"
              />
              <Button
                title="Confirmar exclusão"
                variant="danger"
                onPress={onConfirmPassword}
                loading={loading}
                disabled={!password || !confirmationValid || busy}
              />
            </>
          )}

          <Text style={styles.label}>
            Digite <Text style={styles.confirmWord}>EXCLUIR</Text> para confirmar
          </Text>
          <TextInput
            style={styles.input}
            value={confirmation}
            onChangeText={onConfirmationChange}
            placeholder="EXCLUIR"
            placeholderTextColor={colors.textSubtle}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!busy}
            maxLength={16}
          />

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Button
            title="Cancelar"
            variant="ghost"
            onPress={onCancel}
            disabled={busy}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.62)',
      justifyContent: 'center',
      padding: spacing.lg,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radii.xl,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      padding: spacing.lg,
      width: '100%',
      maxWidth: 440,
      alignSelf: 'center',
      gap: spacing.md,
    },
    title: { fontSize: 19, fontWeight: '800', color: colors.text },
    message: { fontSize: 14, lineHeight: 21, color: colors.textSecondary },
    infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    infoText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.textSecondary },
    label: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
    confirmWord: { color: colors.text, fontWeight: '800' },
    input: {
      height: 48,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.fieldBorder,
      borderRadius: radii.md,
      paddingHorizontal: spacing.base,
      color: colors.text,
      fontSize: 15,
    },
    helperText: { color: colors.textSubtle, fontSize: 12, textAlign: 'center' },
    errorBox: {
      backgroundColor: colors.negativeBg,
      borderColor: colors.negative,
      borderWidth: 1,
      borderRadius: radii.md,
      padding: spacing.sm,
    },
    errorText: { color: colors.negative, fontSize: 12 },
  });
