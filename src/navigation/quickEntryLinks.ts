export type QuickEntryType = 'receita' | 'despesa';

export type QuickAction =
  | { kind: 'transaction'; tipo: QuickEntryType }
  | { kind: 'widget-favorites' }
  | { kind: 'voice-transaction' };

export type QuickEntryNavigationParams =
  | { openWidgetFavorites: true }
  | { openModal: true; quickEntry: true; openVoiceCapture: true }
  | { openModal: true; quickEntry: true; filter: QuickEntryType };

/**
 * Converts only CifraWealth app-scheme links into internal quick actions.
 *
 * Android AppFunctions opens the voice composer through
 * cifrawealth://assistente-voz. Financial data is never carried in this URL.
 */
export function parseQuickEntryUrl(url: string | null): QuickAction | null {
  if (!url) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'cifrawealth:' && parsed.protocol !== 'com.cifrawealth.app:') {
    return null;
  }

  // Custom-scheme URLs expose the route as the host; path-only links are also supported.
  const route = (parsed.hostname || parsed.pathname)
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase();

  if (route === 'assistente-voz') {
    return { kind: 'voice-transaction' };
  }

  if (route === 'favoritos-widget') {
    return { kind: 'widget-favorites' };
  }

  if (route !== 'nova-transacao') return null;

  return {
    kind: 'transaction',
    tipo: parsed.searchParams.get('tipo') === 'receita' ? 'receita' : 'despesa',
  };
}

/**
 * Keeps deep-link interpretation separate from React Navigation.
 * The voice AppFunction always opens a reviewable draft, never saves a transaction.
 */
export function getQuickEntryNavigationParams(action: QuickAction): QuickEntryNavigationParams {
  if (action.kind === 'widget-favorites') {
    return { openWidgetFavorites: true };
  }

  if (action.kind === 'voice-transaction') {
    return {
      openModal: true,
      quickEntry: true,
      openVoiceCapture: true,
    };
  }

  return {
    openModal: true,
    quickEntry: true,
    filter: action.tipo,
  };
}
