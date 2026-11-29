type SessionExpiredListener = () => void;

const listeners = new Set<SessionExpiredListener>();

export function subscribeToSessionExpired(listener: SessionExpiredListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifySessionExpired(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch (error) {
      console.warn('[CifraWealth] Não foi possível processar o encerramento da sessão:', error);
    }
  }
}
