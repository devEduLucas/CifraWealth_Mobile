import { useState, useEffect, useCallback, createContext, useContext, ReactNode } from 'react';
import { Platform } from 'react-native';
import { storage } from '../services/storage';
import { api } from '../services/api';
import { AuthMethod, DeleteAccountCredentials, User } from '../types';
import { API_BASE_URL } from '../services/config';
import { subscribeToSessionExpired } from '../services/sessionEvents';
import {
  clearCifraWidgetAccess,
  setCifraWidgetFavorites,
  setCifraWidgetSessionToken,
} from '../../modules/cifra-widget';

interface AuthContextData {
  user: User | null;
  isAuthenticated: boolean;
  authMethod: AuthMethod | null;
  loading: boolean;
  login: (email: string, pass: string, remember?: boolean) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: (credentials: DeleteAccountCredentials) => Promise<void>;
  updateUser: (updatedUser: User) => Promise<void>;
}

const AuthContext = createContext<AuthContextData>({} as AuthContextData);

let widgetProvisioningQueue: Promise<void> = Promise.resolve();

function provisionWidgetAccess(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();

  const task = widgetProvisioningQueue.then(async () => {
    // O identificador da sessão é estável mesmo quando o access token é renovado.
    const initialSessionId = await storage.getAuthSessionId();
    const initialToken = await storage.getToken();
    if (!initialSessionId && !initialToken) return;

    const isSameSession = async () => {
      const currentSessionId = await storage.getAuthSessionId();
      if (initialSessionId) return currentSessionId === initialSessionId;
      return (await storage.getToken()) === initialToken;
    };

    const deviceId = await storage.getWidgetDeviceId();
    const favorites = await api.listWidgetFavorites();
    if (!(await isSameSession())) return;

    const session = await api.createWidgetSession(deviceId);
    if (!(await isSameSession())) return;

    await setCifraWidgetFavorites(favorites);
    await setCifraWidgetSessionToken(session.token, API_BASE_URL);
  });

  // Keep provisioning serialized and prevent one failed request from blocking
  // a later login/restore attempt.
  widgetProvisioningQueue = task.catch(() => undefined);
  return task;
}

async function revokeWidgetAccess(): Promise<void> {
  if (Platform.OS !== 'android') return;

  // Wait for an in-flight provisioning operation so it cannot store a fresh
  // widget credential after logout has already cleared local access.
  await widgetProvisioningQueue;

  try {
    const deviceId = await storage.getWidgetDeviceId();
    await api.revokeWidgetSession(deviceId);
  } catch {
    // Always clear the local Keystore credential even if the device is offline.
  } finally {
    try {
      await clearCifraWidgetAccess();
    } catch (error) {
      console.warn('[CifraWealth] Não foi possível limpar o segredo local do widget:', error);
    }
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authMethod, setAuthMethod] = useState<AuthMethod | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return subscribeToSessionExpired(() => {
      setUser(null);
      setAuthMethod(null);
      void clearCifraWidgetAccess().catch((error) => {
        console.warn('[CifraWealth] Não foi possível limpar o widget após expiração da sessão:', error);
      });
    });
  }, []);

  useEffect(() => {
    async function loadStorageData() {
      try {
        const storedUser = await storage.getUser();
        const storedToken = await storage.getToken();
        const remember = await storage.getRemember();

        if (storedToken && storedUser) {
          if (remember) {
            setUser(storedUser);
            setAuthMethod(await storage.getAuthMethod());
            void provisionWidgetAccess().catch((error) => {
              console.warn('[CifraWealth] Não foi possível sincronizar o widget:', error);
            });
          } else {
            await clearCifraWidgetAccess();
            await storage.clear();
          }
        } else {
          await clearCifraWidgetAccess();
        }
      } catch (error) {
        console.error('Failed to restore auth session:', error);
      } finally {
        setLoading(false);
      }
    }

    loadStorageData();
  }, []);

  async function login(email: string, pass: string, remember = true) {
    const response = await api.login(email, pass);
    await storage.setRemember(remember);
    await storage.setAuthMethod('email');
    setAuthMethod('email');
    setUser(response.user);

    if (remember) {
      void provisionWidgetAccess().catch((error) => {
        console.warn('[CifraWealth] Não foi possível ativar os favoritos no widget:', error);
      });
    } else {
      await clearCifraWidgetAccess();
    }
  }

  async function loginWithGoogle(idToken: string) {
    const response = await api.googleLogin(idToken);
    await storage.setRemember(true);
    await storage.setAuthMethod('google');
    setAuthMethod('google');
    setUser(response.user);
    void provisionWidgetAccess().catch((error) => {
      console.warn('[CifraWealth] Não foi possível ativar os favoritos no widget:', error);
    });
  }

  const updateUser = useCallback(async (updatedUser: User) => {
    await storage.setUser(updatedUser);
    setUser(updatedUser);
  }, []);

  async function logout() {
    await revokeWidgetAccess();
    try {
      await api.revokeAuthSession();
    } catch (error) {
      // Logout local deve funcionar mesmo sem rede; o refresh token expira por inatividade.
      console.warn('[CifraWealth] Não foi possível revogar a sessão no servidor agora:', error);
    }
    await storage.clear();
    setAuthMethod(null);
    setUser(null);
  }

  async function deleteAccount(credentials: DeleteAccountCredentials) {
    await api.deleteAccount(credentials);

    // A exclusão remota já foi concluída. Falhas na limpeza local de preferências
    // não devem manter o usuário autenticado em uma conta que não existe mais.
    if (user) {
      try {
        await storage.clearProfileStyle(user.id_usuario);
      } catch (error) {
        console.warn('[CifraWealth] Não foi possível limpar a personalização local do perfil:', error);
      }
    }

    await logout();
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        authMethod,
        loading,
        login,
        loginWithGoogle,
        logout,
        deleteAccount,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
