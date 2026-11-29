import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  ActivityIndicator,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Pressable,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import {
  Mail,
  Eye,
  EyeOff,
  LogOut,
  Trash2,
  KeyRound,
  Palette,
  Check,
  Sun,
  Moon,
  Camera,
  X,
} from 'lucide-react-native';
import { spacing, radii, useColors, useTheme, ThemeColors } from '../../theme';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { AccountDeletionDialog } from '../../components/profile/AccountDeletionDialog';
import { GoogleIcon } from '../../components/icons/GoogleIcon';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import { storage } from '../../services/storage';
import { AccountDeletionChallenge, ProfileStyle } from '../../types';

const PALETTE = [
  { name: 'Azul', value: '#2563EB' },
  { name: 'Teal', value: '#14B8A6' },
  { name: 'Índigo', value: '#4F46E5' },
  { name: 'Violeta', value: '#7C3AED' },
  { name: 'Esmeralda', value: '#059669' },
  { name: 'Âmbar', value: '#D97706' },
  { name: 'Vinho', value: '#9F1239' },
  { name: 'Grafite', value: '#334155' },
];

const DEFAULT_STYLE: ProfileStyle = {
  banner: PALETTE[0].value,
  avatar: PALETTE[1].value,
  headline: '',
};

function maskEmail(email: string) {
  const [user, domain] = email.split('@');
  if (!domain) return '••••••••';
  return `${user.slice(0, 2)}${'•'.repeat(Math.max(user.length - 2, 3))}@${domain}`;
}

export function ProfileScreen() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, authMethod, logout, deleteAccount, updateUser } = useAuth();
  const { name: themeName, setTheme } = useTheme();

  const [style, setStyle] = useState<ProfileStyle>(DEFAULT_STYLE);
  const [draft, setDraft] = useState<ProfileStyle>(DEFAULT_STYLE);
  const [editing, setEditing] = useState(false);
  const [photoDraft, setPhotoDraft] = useState<string | null>(user?.foto_perfil ?? null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoSaving, setPhotoSaving] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [emailHidden, setEmailHidden] = useState(true);
  const [dialog, setDialog] = useState<'logout' | 'delete' | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [deletionPassword, setDeletionPassword] = useState('');
  const [deletionConfirmation, setDeletionConfirmation] = useState('');
  const [deletionChallenge, setDeletionChallenge] = useState<AccountDeletionChallenge | null>(null);
  const [preparingGoogleDeletion, setPreparingGoogleDeletion] = useState(false);
  const deletionFlowActiveRef = useRef(false);
  const deletionChallengeRef = useRef<AccountDeletionChallenge | null>(null);

  const fullName = [user?.nome, user?.sobrenome].filter(Boolean).join(' ') || 'Usuário';
  const email = user?.email || '';
  const shown = editing ? draft : style;

  useEffect(() => {
    if (!user) return;
    storage.getProfileStyle(user.id_usuario).then((saved) => {
      if (saved) setStyle({ ...DEFAULT_STYLE, ...saved });
    });
  }, [user?.id_usuario]);

  useEffect(() => {
    setPhotoFailed(false);
  }, [user?.foto_perfil]);

  // Atualiza o perfil ao abrir esta tela, refletindo alterações feitas também no site.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      api.getProfile()
        .then((profile) => {
          if (active) void updateUser(profile);
        })
        .catch((error: unknown) => {
          if (active) console.warn('[CifraWealth] Não foi possível atualizar o perfil:', error);
        });
      return () => {
        active = false;
      };
    }, [updateUser])
  );

  function openEditor() {
    setDraft(style);
    setPhotoDraft(user?.foto_perfil ?? null);
    setPhotoChanged(false);
    setPhotoError(null);
    setEditing(true);
  }

  async function chooseProfilePhoto(uploadImmediately = false) {
    if (photoBusy || photoSaving) return;
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      // O seletor nativo permite escolher e recortar a foto em formato quadrado.
      const selection = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      const asset = selection.assets?.[0];
      if (selection.canceled || !asset) return;

      // Limita o arquivo de origem a 5 MB antes de decodificá-lo no aparelho.
      if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
        throw new Error('Escolha uma foto de até 5 MB.');
      }

      // Reduz a foto para 512 × 512 e comprime progressivamente até respeitar
      // o limite de 200 KB validado pelo backend.
      const context = ImageManipulator.ImageManipulator.manipulate(
        asset.uri,
        { maxWidth: 2048, maxHeight: 2048 }
      );
      context.resize({ width: 512, height: 512 });
      const rendered = await context.renderAsync();
      let prepared: string | null = null;

      for (const quality of [0.84, 0.72, 0.60, 0.48, 0.36]) {
        const result = await rendered.saveAsync({
          format: ImageManipulator.SaveFormat.JPEG,
          compress: quality,
          base64: true,
        });
        const encoded = result.base64;
        if (!encoded) continue;
        const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
        const byteLength = Math.floor((encoded.length * 3) / 4) - padding;
        if (byteLength <= 200 * 1024 && encoded.length <= 275000) {
          prepared = `data:image/jpeg;base64,${encoded}`;
          break;
        }
      }

      if (!prepared) {
        throw new Error('Não foi possível reduzir esta foto para até 200 KB. Escolha outra imagem.');
      }

      setPhotoDraft(prepared);
      setPhotoChanged(true);
      setPhotoFailed(false);

      // Ao tocar diretamente no avatar, a alteração é salva sem abrir o editor.
      // No editor de personalização, a foto continua sendo salva pelo botão Salvar.
      if (uploadImmediately) {
        if (!user) throw new Error('Entre novamente para atualizar sua foto de perfil.');
        setPhotoSaving(true);
        try {
          const updated = await api.updateProfile({ fullName, avatar: prepared });
          await updateUser(updated);
          setPhotoDraft(updated.foto_perfil ?? prepared);
          setPhotoChanged(false);
        } finally {
          setPhotoSaving(false);
        }
      }
    } catch (error: unknown) {
      setPhotoError(
        error instanceof Error && error.message
          ? error.message
          : 'Não foi possível preparar ou salvar a foto. Tente novamente.'
      );
    } finally {
      setPhotoBusy(false);
    }
  }

  function removeProfilePhoto() {
    setPhotoDraft(null);
    setPhotoChanged(true);
    setPhotoError(null);
  }

  async function saveEditor() {
    if (photoBusy || photoSaving) return;
    const next = { ...draft, headline: draft.headline.trim() };
    setPhotoSaving(true);
    setPhotoError(null);
    try {
      if (user && photoChanged) {
        const updated = await api.updateProfile({ fullName, avatar: photoDraft });
        await updateUser(updated);
      }
      setStyle(next);
      if (user) await storage.setProfileStyle(user.id_usuario, next);
      setEditing(false);
    } catch (error: unknown) {
      setPhotoError(
        error instanceof Error && error.message
          ? error.message
          : 'Não foi possível salvar sua foto. Verifique a conexão e tente novamente.'
      );
    } finally {
      setPhotoSaving(false);
    }
  }

  function openDialog(kind: 'logout' | 'delete') {
    setDialogError(null);
    setDialogBusy(false);
    if (kind === 'delete') {
      deletionFlowActiveRef.current = true;
      deletionChallengeRef.current = null;
      setDeletionPassword('');
      setDeletionConfirmation('');
      setDeletionChallenge(null);
      setPreparingGoogleDeletion(false);
    } else {
      deletionFlowActiveRef.current = false;
      deletionChallengeRef.current = null;
    }
    setDialog(kind);
  }

  function closeDialog() {
    if (dialogBusy || preparingGoogleDeletion) return;
    deletionFlowActiveRef.current = false;
    deletionChallengeRef.current = null;
    setDialog(null);
    setDialogError(null);
    setDeletionPassword('');
    setDeletionConfirmation('');
    setDeletionChallenge(null);
  }

  async function confirmLogout() {
    setDialogBusy(true);
    setDialogError(null);
    try {
      await logout();
      setDialog(null);
    } catch (e) {
      setDialogError(
        e instanceof Error && e.message
          ? e.message
          : 'Não foi possível encerrar a sessão. Tente novamente.'
      );
    } finally {
      setDialogBusy(false);
    }
  }

  async function confirmPasswordDeletion() {
    if (!deletionFlowActiveRef.current || !deletionPassword || deletionConfirmation.trim().toUpperCase() !== 'EXCLUIR') return;
    setDialogBusy(true);
    setDialogError(null);
    try {
      await deleteAccount({ password: deletionPassword });
      deletionFlowActiveRef.current = false;
      deletionChallengeRef.current = null;
      setDialog(null);
    } catch (e) {
      setDialogError(
        e instanceof Error && e.message
          ? e.message
          : 'Não foi possível excluir a conta. Confira sua senha e tente novamente.'
      );
    } finally {
      setDialogBusy(false);
    }
  }

  async function completeGoogleDeletion(idToken: string) {
    if (
      !deletionFlowActiveRef.current ||
      !deletionChallenge ||
      deletionChallengeRef.current !== deletionChallenge ||
      dialog !== 'delete'
    ) {
      throw new Error('A confirmação expirou. Feche esta janela e tente novamente.');
    }

    setDialogBusy(true);
    setDialogError(null);
    try {
      await deleteAccount({
        googleIdToken: idToken,
        challengeToken: deletionChallenge.challengeToken,
      });
      deletionFlowActiveRef.current = false;
      deletionChallengeRef.current = null;
      setDialog(null);
    } finally {
      setDialogBusy(false);
    }
  }

  async function prepareGoogleDeletion() {
    if (deletionConfirmation.trim().toUpperCase() !== 'EXCLUIR') return;
    setPreparingGoogleDeletion(true);
    setDialogError(null);
    try {
      const challenge = await api.createAccountDeletionChallenge();
      if (!deletionFlowActiveRef.current || dialog !== 'delete') return;
      deletionChallengeRef.current = challenge;
      setDeletionChallenge(challenge);
    } catch (e) {
      setDialogError(
        e instanceof Error && e.message
          ? e.message
          : 'Não foi possível preparar a confirmação Google. Tente novamente.'
      );
    } finally {
      setPreparingGoogleDeletion(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Banner + avatar */}
        <View style={[styles.banner, { backgroundColor: shown.banner }]}>
          <TouchableOpacity style={styles.editChip} onPress={openEditor} activeOpacity={0.85}>
            <Palette size={14} color="#FFFFFF" />
            <Text style={styles.editChipText}>Personalizar</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.identity}>
          <TouchableOpacity
            style={[styles.avatar, { backgroundColor: shown.avatar }]}
            onPress={() => void chooseProfilePhoto(true)}
            disabled={photoBusy || photoSaving}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Alterar foto do perfil"
            accessibilityHint="Escolha uma imagem de até 5 MB. Ela será recortada e armazenada em até 200 KB."
          >
            {user?.foto_perfil && !photoFailed ? (
              <Image
                source={{ uri: user.foto_perfil }}
                style={styles.avatarImage}
                resizeMode="cover"
                onError={() => setPhotoFailed(true)}
              />
            ) : (
              <Text style={styles.avatarText}>{fullName.charAt(0).toUpperCase()}</Text>
            )}
            <View style={styles.avatarCameraBadge}>
              {photoBusy || photoSaving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Camera size={14} color="#FFFFFF" />
              )}
            </View>
          </TouchableOpacity>
          <Text style={styles.userName}>{fullName}</Text>
          <Text style={styles.photoTapHint}>Toque na foto para alterá-la</Text>
          {photoError && !editing ? (
            <Text accessibilityRole="alert" style={styles.photoError}>{photoError}</Text>
          ) : null}
          {shown.headline ? <Text style={styles.headline}>{shown.headline}</Text> : null}
        </View>

        <View style={styles.body}>
          <Text style={styles.sectionTitle}>Conta</Text>
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <Mail size={18} color={colors.primary} />
                <View style={styles.rowTexts}>
                  <Text style={styles.rowLabel}>E-mail</Text>
                  <Text style={styles.rowValue} numberOfLines={1}>
                    {emailHidden ? maskEmail(email) : email}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setEmailHidden((v) => !v)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={emailHidden ? 'Mostrar e-mail' : 'Ocultar e-mail'}
              >
                {emailHidden ? (
                  <Eye size={20} color={colors.textMuted} />
                ) : (
                  <EyeOff size={20} color={colors.textMuted} />
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.divider} />

            <View style={styles.row}>
              <View style={styles.rowLeft}>
                {authMethod === 'google' ? (
                  <GoogleIcon size={18} />
                ) : (
                  <KeyRound size={18} color={colors.info} />
                )}
                <View style={styles.rowTexts}>
                  <Text style={styles.rowLabel}>Forma de acesso</Text>
                  <Text style={styles.rowValue}>
                    {authMethod === 'google'
                      ? 'Conta Google'
                      : authMethod === 'email'
                        ? 'E-mail e senha'
                        : 'Não identificada'}
                  </Text>
                </View>
              </View>
            </View>
          </Card>

          <Text style={styles.sectionTitle}>Aparência</Text>
          <Card style={styles.card}>
            <View style={styles.themeRow}>
              {([
                { value: 'light', label: 'Claro', Icon: Sun },
                { value: 'dark', label: 'Escuro', Icon: Moon },
              ] as const).map(({ value, label, Icon }) => {
                const selected = themeName === value;
                return (
                  <TouchableOpacity
                    key={value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setTheme(value)}
                    activeOpacity={0.85}
                    style={[styles.themeOption, selected && styles.themeOptionSelected]}
                  >
                    <Icon size={18} color={selected ? colors.textInverse : colors.textMuted} />
                    <Text style={[styles.themeLabel, selected && styles.themeLabelSelected]}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Card>

          <Button
            title="Encerrar sessão"
            variant="secondary"
            icon={<LogOut size={18} color={colors.textSecondary} />}
            onPress={() => openDialog('logout')}
            style={styles.logoutButton}
          />

          <Text style={[styles.sectionTitle, styles.dangerTitle]}>Zona de risco</Text>
          <Button
            title="Excluir conta"
            variant="danger"
            icon={<Trash2 size={18} color={colors.negative} />}
            onPress={() => openDialog('delete')}
          />
          <Text style={styles.dangerHint}>
            Apaga sua conta e todos os dados permanentemente.
          </Text>
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={dialog === 'logout'}
        title="Encerrar sessão"
        message="Deseja realmente sair da sua conta neste aparelho?"
        confirmLabel="Encerrar"
        loading={dialogBusy}
        error={dialogError}
        onConfirm={confirmLogout}
        onCancel={closeDialog}
      />
      <AccountDeletionDialog
        visible={dialog === 'delete'}
        authMethod={authMethod}
        password={deletionPassword}
        onPasswordChange={setDeletionPassword}
        confirmation={deletionConfirmation}
        onConfirmationChange={setDeletionConfirmation}
        loading={dialogBusy}
        preparingGoogle={preparingGoogleDeletion}
        googleChallengeReady={Boolean(deletionChallenge)}
        googleNonce={deletionChallenge?.nonce ?? null}
        onGoogleIdToken={completeGoogleDeletion}
        onGoogleError={setDialogError}
        error={dialogError}
        onPrepareGoogle={prepareGoogleDeletion}
        onConfirmPassword={confirmPasswordDeletion}
        onCancel={closeDialog}
      />

      {/* Editor de personalização */}
      <Modal visible={editing} transparent animationType="slide" onRequestClose={() => setEditing(false)}>
        <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={styles.backdrop}
            onPress={() => {
              if (!photoBusy && !photoSaving) setEditing(false);
            }}
          />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Personalizar perfil</Text>

            <ScrollView
              style={styles.editorScroll}
              contentContainerStyle={styles.editorScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.fieldLabel}>Foto do perfil</Text>
              <View style={styles.photoEditRow}>
                <View style={[styles.photoPreview, { backgroundColor: draft.avatar }]}>
                  {photoDraft ? (
                    <Image source={{ uri: photoDraft }} style={styles.photoPreviewImage} resizeMode="cover" />
                  ) : (
                    <Text style={styles.photoPreviewInitial}>{fullName.charAt(0).toUpperCase()}</Text>
                  )}
                </View>
                <View style={styles.photoInfo}>
                  <Text style={styles.photoDescription}>
                    JPG, PNG ou WebP. Arquivo original de até 5 MB; a foto é ajustada para 512 × 512 e armazenada em até 200 KB.
                  </Text>
                  <View style={styles.photoActions}>
                    <TouchableOpacity
                      style={styles.photoAction}
                      onPress={() => void chooseProfilePhoto()}
                      disabled={photoBusy || photoSaving}
                      accessibilityRole="button"
                      accessibilityLabel="Escolher foto do perfil"
                    >
                      {photoBusy ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                      ) : (
                        <Camera size={15} color={colors.primary} />
                      )}
                      <Text style={styles.photoActionText}>Escolher foto</Text>
                    </TouchableOpacity>
                    {photoDraft ? (
                      <TouchableOpacity
                        style={styles.photoAction}
                        onPress={removeProfilePhoto}
                        disabled={photoBusy || photoSaving}
                        accessibilityRole="button"
                        accessibilityLabel="Remover foto do perfil"
                      >
                        <X size={15} color={colors.negative} />
                        <Text style={[styles.photoActionText, { color: colors.negative }]}>Remover</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              </View>
              {photoError ? <Text accessibilityRole="alert" style={styles.photoError}>{photoError}</Text> : null}

              <Text style={styles.fieldLabel}>Cor do banner</Text>
            <View style={styles.swatches}>
              {PALETTE.map((c) => (
                <Swatch
                  key={c.value}
                  color={c.value}
                  label={c.name}
                  selected={draft.banner === c.value}
                  onPress={() => setDraft((d) => ({ ...d, banner: c.value }))}
                />
              ))}
            </View>

            <Text style={styles.fieldLabel}>Cor do avatar</Text>
            <View style={styles.swatches}>
              {PALETTE.map((c) => (
                <Swatch
                  key={c.value}
                  color={c.value}
                  label={c.name}
                  selected={draft.avatar === c.value}
                  onPress={() => setDraft((d) => ({ ...d, avatar: c.value }))}
                />
              ))}
            </View>

            <Text style={styles.fieldLabel}>Cargo ou ocupação</Text>
            <TextInput
              style={styles.input}
              value={draft.headline}
              onChangeText={(t) => setDraft((d) => ({ ...d, headline: t }))}
              placeholder="Ex.: Analista Financeiro"
              placeholderTextColor={colors.textSubtle}
              maxLength={40}
            />

              <View style={styles.sheetActions}>
                <Button
                  title="Cancelar"
                  variant="secondary"
                  disabled={photoSaving || photoBusy}
                  onPress={() => setEditing(false)}
                  style={styles.sheetButton}
                />
                <Button
                  title="Salvar"
                  onPress={saveEditor}
                  loading={photoSaving}
                  disabled={photoBusy}
                  style={styles.sheetButton}
                />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function Swatch({
  color,
  label,
  selected,
  onPress,
}: {
  color: string;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={[styles.swatch, { backgroundColor: color }, selected && styles.swatchSelected]}
    >
      {selected ? <Check size={18} color="#FFFFFF" /> : null}
    </TouchableOpacity>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  scrollContent: { paddingBottom: spacing.xxl },
  banner: {
    height: 120,
    marginHorizontal: spacing.screenPadding,
    marginTop: spacing.sm,
    borderRadius: radii.xl,
    alignItems: 'flex-end',
    padding: spacing.md,
  },
  editChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.28)',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  editChipText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  identity: {
    alignItems: 'center',
    marginTop: -44,
    paddingHorizontal: spacing.screenPadding,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: colors.background,
  },
  avatarCameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 29,
    height: 29,
    borderRadius: radii.full,
    borderWidth: 2,
    borderColor: colors.background,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 36, fontWeight: '800', color: '#FFFFFF' },
  avatarImage: { width: 80, height: 80, borderRadius: radii.full },
  photoEditRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  photoPreview: {
    width: 68,
    height: 68,
    borderRadius: radii.full,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoPreviewImage: { width: 64, height: 64, borderRadius: radii.full },
  photoPreviewInitial: { fontSize: 26, fontWeight: '800', color: '#FFFFFF' },
  photoInfo: { flex: 1, minWidth: 0 },
  photoDescription: { fontSize: 12, lineHeight: 17, color: colors.textMuted },
  photoActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  photoAction: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
  },
  photoActionText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  photoError: { color: colors.negative, fontSize: 12, lineHeight: 17, marginTop: spacing.sm },
  editorScroll: { flexGrow: 0, flexShrink: 1, maxHeight: '100%' },
  editorScrollContent: { paddingBottom: spacing.sm },
  userName: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: spacing.sm },
  photoTapHint: { fontSize: 11, color: colors.textSubtle, marginTop: 3 },
  headline: { fontSize: 14, color: colors.textMuted, marginTop: 2 },
  body: { padding: spacing.screenPadding, marginTop: spacing.base },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
  },
  dangerTitle: { marginTop: spacing.xl },
  card: { padding: spacing.md, marginBottom: spacing.base },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 },
  rowTexts: { flex: 1 },
  rowLabel: { fontSize: 12, color: colors.textSubtle, fontWeight: '600' },
  rowValue: { fontSize: 15, color: colors.text, fontWeight: '500', marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.borderSubtle },
  themeRow: { flexDirection: 'row', gap: spacing.sm },
  themeOption: {
    flex: 1,
    height: 44,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceElevated,
  },
  themeOptionSelected: { backgroundColor: colors.primary },
  themeLabel: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  themeLabelSelected: { color: colors.textInverse },
  logoutButton: { marginTop: spacing.xs },
  dangerHint: { fontSize: 12, color: colors.textSubtle, marginTop: spacing.sm, textAlign: 'center' },

  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    maxHeight: '88%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    overflow: 'hidden',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: spacing.base,
  },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: spacing.base },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
    marginBottom: spacing.sm,
    marginTop: spacing.sm,
  },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchSelected: { borderWidth: 2, borderColor: colors.text },
  input: {
    height: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: spacing.base,
    color: colors.text,
    fontSize: 15,
  },
  sheetActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  sheetButton: { flex: 1 },
});
