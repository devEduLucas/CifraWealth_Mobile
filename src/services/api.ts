import { API_BASE_URL } from './config';
import { storage } from './storage';
import { notifySessionExpired } from './sessionEvents';
import {
  AccountDeletionChallenge,
  AuthResponse,
  Category,
  CategoryInput,
  DeleteAccountCredentials,
  DashboardData,
  DetailedReportResponse,
  FinancialGoal,
  GoalInput,
  MonthlyReportItem,
  Transaction,
  TransactionInput,
  User,
  WidgetFavorite,
  WidgetFavoriteInput,
} from '../types';

const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
const AUTH_REQUEST_TIMEOUT_MS = 60_000;
const SESSION_REVOKE_TIMEOUT_MS = 5_000;
const FILE_IMPORT_TIMEOUT_MS = 120_000;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function assertSecureApiUrl(url: string): void {
  const isDevelopment = typeof __DEV__ !== 'undefined' && __DEV__;
  if (!isDevelopment && !/^https:\/\//i.test(url)) {
    throw new ApiError('A conexão segura com o servidor não está configurada.', 0);
  }
}

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = await storage.getRefreshToken();
    if (!refreshToken) {
      await storage.clear();
      notifySessionExpired();
      return null;
    }

    const url = `${API_BASE_URL.replace(/\/+$/, '')}/auth/refresh`;
    assertSecureApiUrl(url);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), AUTH_REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        if (response.status === 400 || response.status === 401) {
          await storage.clear();
          notifySessionExpired();
          return null;
        }
        throw new ApiError(
          data?.message || 'Não foi possível renovar sua sessão agora. Tente novamente.',
          response.status
        );
      }

      if (
        typeof data?.token !== 'string' ||
        typeof data?.refreshToken !== 'string' ||
        typeof data?.sessionId !== 'string'
      ) {
        throw new ApiError('O servidor retornou uma renovação de sessão inválida.', 502);
      }

      // Não restaure uma sessão antiga se a pessoa saiu ou entrou em outra conta
      // enquanto a renovação estava em andamento.
      if ((await storage.getRefreshToken()) !== refreshToken) {
        return storage.getToken();
      }

      await storage.setAuthSessionTokens(data.token, data.refreshToken, data.sessionId);
      if (data.user) await storage.setUser(data.user);
      return data.token as string;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (controller.signal.aborted) {
        throw new ApiError('A renovação da sessão demorou demais. Verifique sua conexão e tente novamente.', 408);
      }
      throw new ApiError('Não foi possível renovar sua sessão por causa de uma falha de conexão.', 0);
    } finally {
      clearTimeout(timeout);
    }
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  requiresAuth = true,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (requiresAuth) {
    const token = await storage.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const baseUrl = API_BASE_URL.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const fullUrl = `${baseUrl}${cleanPath}`;

  // Never send credentials or financial data over cleartext outside development.
  assertSecureApiUrl(fullUrl);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const send = () => fetch(fullUrl, {
      ...options,
      headers,
      signal: controller.signal,
    });

    let response = await send();

    if (requiresAuth && response.status === 401) {
      const renewedToken = await refreshAccessToken();
      if (!renewedToken) {
        throw new ApiError('Sua sessão expirou. Faça login novamente.', 401);
      }

      headers.Authorization = `Bearer ${renewedToken}`;
      response = await send();

      if (response.status === 401) {
        await storage.clear();
        notifySessionExpired();
        throw new ApiError('Sua sessão não é mais válida. Faça login novamente.', 401);
      }
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const message = data?.message || data?.error || `Erro HTTP ${response.status}`;
      throw new ApiError(message, response.status);
    }

    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;

    if (controller.signal.aborted) {
      throw new ApiError(
        `O servidor demorou mais de ${Math.round(timeoutMs / 1000)} segundos para responder. Verifique sua conexão e tente novamente.`,
        408
      );
    }

    console.error(`[CifraMobile API Error] Falha de conexão em ${cleanPath}:`, err);
    throw new ApiError(
      'Não foi possível conectar ao servidor. Verifique sua conexão e se o backend está ativo.',
      0
    );
  } finally {
    clearTimeout(timeout);
  }
}

export const api = {
  // --- AUTENTICAÇÃO ---
  async createAccountDeletionChallenge(): Promise<AccountDeletionChallenge> {
    return request<AccountDeletionChallenge>('/users/me/deletion-challenge', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async deleteAccount(credentials: DeleteAccountCredentials): Promise<{ message: string }> {
    return request<{ message: string }>('/users/me', {
      method: 'DELETE',
      body: JSON.stringify(credentials),
    });
  },

  async login(email: string, senha: string): Promise<AuthResponse> {
    const res = await request<AuthResponse>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase(), password: senha, client: 'mobile' }),
      },
      false,
      AUTH_REQUEST_TIMEOUT_MS
    );
    if (res.token) {
      if (res.refreshToken && res.sessionId) {
        await storage.setAuthSessionTokens(res.token, res.refreshToken, res.sessionId);
      } else {
        // Compatibilidade temporária com servidores ainda não atualizados.
        await storage.setToken(res.token);
      }
      await storage.setUser(res.user);
    }
    return res;
  },

  async revokeAuthSession(): Promise<void> {
    const refreshToken = await storage.getRefreshToken();
    if (!refreshToken) return;

    const url = `${API_BASE_URL.replace(/\/+$/, '')}/auth/logout`;
    assertSecureApiUrl(url);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), SESSION_REVOKE_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok && response.status !== 401) {
      throw new ApiError('Não foi possível revogar a sessão no servidor.', response.status);
    }
  },

  async googleLogin(idToken: string): Promise<AuthResponse> {
    const res = await request<AuthResponse>(
      '/auth/google',
      {
        method: 'POST',
        body: JSON.stringify({ idToken, client: 'mobile' }),
      },
      false,
      AUTH_REQUEST_TIMEOUT_MS
    );
    if (res.token) {
      if (res.refreshToken && res.sessionId) {
        await storage.setAuthSessionTokens(res.token, res.refreshToken, res.sessionId);
      } else {
        // Compatibilidade temporária com servidores ainda não atualizados.
        await storage.setToken(res.token);
      }
      await storage.setUser(res.user);
    }
    return res;
  },

  async getProfile(): Promise<User> {
    return request<User>('/users/me', { method: 'GET' });
  },

  async updateProfile(input: { fullName: string; avatar?: string | null }): Promise<User> {
    return request<User>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  async register(
    nome: string,
    sobrenome: string,
    email: string,
    senha: string
  ): Promise<{ message: string; user?: User }> {
    const fullName = `${nome.trim()} ${(sobrenome || '').trim()}`.trim();
    return request<{ message: string; user?: User }>(
      '/users/register',
      {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          email: email.trim().toLowerCase(),
          password: senha,
        }),
      },
      false
    );
  },

  async verifyEmail(token: string, senha: string): Promise<{ message: string }> {
    return request<{ message: string }>(
      '/users/verify-email',
      {
        method: 'POST',
        body: JSON.stringify({ token, password: senha }),
      },
      false
    );
  },

  async resendVerification(email: string): Promise<{ message: string }> {
    return request<{ message: string }>(
      '/users/resend-verification',
      {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      },
      false
    );
  },

  async forgotPassword(email: string): Promise<{ message: string }> {
    return request<{ message: string }>(
      '/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      },
      false
    );
  },

  async resetPassword(token: string, senha: string): Promise<{ message: string }> {
    return request<{ message: string }>(
      '/auth/reset-password',
      {
        method: 'POST',
        body: JSON.stringify({ token, password: senha }),
      },
      false
    );
  },

  // --- DASHBOARD ---
  async getDashboard(): Promise<DashboardData> {
    return request<DashboardData>('/dashboard');
  },

  // --- TRANSAÇÕES ---
  async listTransactions(params?: {
    tipo?: 'receita' | 'despesa';
    status?: 'confirmada' | 'pendente';
    id_categoria?: number;
    data_inicio?: string;
    data_fim?: string;
    limit?: number;
    page?: number;
  }): Promise<Transaction[]> {
    const query = new URLSearchParams();
    if (params?.tipo) query.append('tipo', params.tipo);
    if (params?.status) query.append('status', params.status);
    if (params?.id_categoria) query.append('id_categoria', String(params.id_categoria));
    if (params?.data_inicio) query.append('data_inicio', params.data_inicio);
    if (params?.data_fim) query.append('data_fim', params.data_fim);
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.page) query.append('page', String(params.page));

    const qs = query.toString();
    const endpoint = `/transactions${qs ? `?${qs}` : ''}`;
    return request<Transaction[]>(endpoint);
  },

  async createTransaction(data: TransactionInput, idempotencyKey?: string): Promise<Transaction> {
    return request<Transaction>('/transactions', {
      method: 'POST',
      ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
      body: JSON.stringify(data),
    });
  },

  async updateTransaction(id: number, data: Partial<TransactionInput>): Promise<Transaction> {
    return request<Transaction>(`/transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteTransaction(id: number): Promise<void> {
    await request<void>(`/transactions/${id}`, { method: 'DELETE' });
  },

  async importBankStatement(fileName: string, content: string): Promise<{ total: number; imported: number; duplicates: number; pendingReview: number }> {
    return request<{ total: number; imported: number; duplicates: number; pendingReview: number }>('/bank-statements/import', {
      method: 'POST',
      body: JSON.stringify({ fileName, content }),
    }, true, FILE_IMPORT_TIMEOUT_MS);
  },

  async importBankStatementPdf(fileName: string, contentBase64: string): Promise<{ total: number; imported: number; duplicates: number; pendingReview: number }> {
    return request<{ total: number; imported: number; duplicates: number; pendingReview: number }>('/bank-statements/import', {
      method: 'POST',
      body: JSON.stringify({ fileName, contentBase64 }),
    }, true, FILE_IMPORT_TIMEOUT_MS);
  },

  // --- WIDGET / FAVORITOS DE LANÇAMENTO ---
  async createWidgetSession(deviceId: string): Promise<{ token: string; expiresAt: string | null }> {
    return request<{ token: string; expiresAt: string | null }>('/widgets/sessions', {
      method: 'POST',
      body: JSON.stringify({ deviceId }),
    });
  },

  async revokeWidgetSession(deviceId: string): Promise<void> {
    await request<void>(`/widgets/sessions/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
  },

  async listWidgetFavorites(): Promise<WidgetFavorite[]> {
    return request<WidgetFavorite[]>('/widgets/favorites');
  },

  async createWidgetFavorite(data: WidgetFavoriteInput): Promise<WidgetFavorite> {
    return request<WidgetFavorite>('/widgets/favorites', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateWidgetFavorite(id: number, data: Partial<WidgetFavoriteInput>): Promise<WidgetFavorite> {
    return request<WidgetFavorite>(`/widgets/favorites/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteWidgetFavorite(id: number): Promise<void> {
    await request<void>(`/widgets/favorites/${id}`, { method: 'DELETE' });
  },

  // --- CATEGORIAS ---
  async listCategories(): Promise<Category[]> {
    return request<Category[]>('/categories');
  },

  async createCategory(data: CategoryInput): Promise<Category> {
    return request<Category>('/categories', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async deleteCategory(id: number): Promise<void> {
    await request<void>(`/categories/${id}`, { method: 'DELETE' });
  },

  // --- METAS FINANCEIRAS ---
  async listGoals(): Promise<FinancialGoal[]> {
    return request<FinancialGoal[]>('/goals');
  },

  async createGoal(data: GoalInput): Promise<FinancialGoal> {
    return request<FinancialGoal>('/goals', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async contributeGoal(id: number, valor: number): Promise<FinancialGoal> {
    return request<FinancialGoal>(`/goals/${id}/contribute`, {
      method: 'POST',
      body: JSON.stringify({ valor }),
    });
  },

  async withdrawGoal(id: number, valor: number): Promise<FinancialGoal> {
    return request<FinancialGoal>(`/goals/${id}/withdraw`, {
      method: 'POST',
      body: JSON.stringify({ valor }),
    });
  },

  async deleteGoal(id: number): Promise<void> {
    await request<void>(`/goals/${id}`, { method: 'DELETE' });
  },

  // --- RELATÓRIOS ---
  async getMonthlyReport(ano: number): Promise<MonthlyReportItem[]> {
    return request<MonthlyReportItem[]>(`/reports/monthly?ano=${ano}`);
  },

  async getDetailedReport(dataInicio: string, dataFim: string): Promise<DetailedReportResponse> {
    const params = new URLSearchParams({ data_inicio: dataInicio, data_fim: dataFim });
    return request<DetailedReportResponse>(`/reports/detailed?${params}`);
  },
};
