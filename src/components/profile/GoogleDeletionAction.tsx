import React from 'react';
import { Text, View } from 'react-native';
import { Button } from '../common/Button';
import { GoogleIcon } from '../icons/GoogleIcon';
import { useGoogleAuth } from '../../hooks/useGoogleAuth';
import { ThemeColors, useColors } from '../../theme';

interface GoogleDeletionActionProps {
  nonce: string;
  disabled: boolean;
  onIdToken: (idToken: string) => Promise<void>;
  onError: (message: string) => void;
}

export function GoogleDeletionAction({
  nonce,
  disabled,
  onIdToken,
  onError,
}: GoogleDeletionActionProps) {
  const colors = useColors();
  const { start, loading, ready } = useGoogleAuth(onIdToken, onError, nonce);

  return (
    <View>
      <Button
        title="Continuar com Google"
        variant="secondary"
        icon={<GoogleIcon size={18} />}
        onPress={start}
        loading={loading}
        disabled={disabled || !ready}
      />
      {!ready ? (
        <Text style={{ color: colors.textSubtle, fontSize: 12, textAlign: 'center', marginTop: 8 }}>
          Preparando a confirmação segura do Google…
        </Text>
      ) : null}
    </View>
  );
}
