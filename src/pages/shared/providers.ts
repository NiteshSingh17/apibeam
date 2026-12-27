// Shared by the background worker, settings page and popup. Keep it free of
// side effects: importing the background script runs a second copy of it.
export const DEFAULT_API_BASE_URL = 'https://apibeam.seoziller.com/';

export const PROVIDERS = {
  chatgpt: {
    name: 'ChatGPT',
    host: 'chatgpt.com',
    newChat: 'https://chatgpt.com',
    temporaryChat: 'https://chatgpt.com?temporary-chat=true',
  },
  claude: {
    name: 'Claude',
    host: 'claude.ai',
    newChat: 'https://claude.ai/new',
    temporaryChat: 'https://claude.ai/new?incognito=',
  },
  gemini: {
    name: 'Gemini',
    host: 'gemini.google.com',
    newChat: 'https://gemini.google.com/app',
    // Gemini has no link for this; its content script clicks the button.
    temporaryChat: 'https://gemini.google.com/app',
  },
  zai: {
    name: 'Z.ai',
    host: 'chat.z.ai',
    newChat: 'https://chat.z.ai',
    temporaryChat: 'https://chat.z.ai?temporary-chat=true',
  },
  deepseek: {
    name: 'DeepSeek',
    host: 'chat.deepseek.com',
    newChat: 'https://chat.deepseek.com',
    // Temporary chats are not supported here, so this opens a normal one.
    temporaryChat: 'https://chat.deepseek.com',
  },
} as const;

export type Provider = keyof typeof PROVIDERS;

export type SettingsSchema = {
  language?: string;
  method?: string;
  useTemporaryChat?: boolean;
};

export type ConnectionStatus = {
  status: 'pending' | 'connected' | 'failed' | 'disconnected';
  errorMessage?: string;
};

/** Returns the server URL ending in "/", or null when it is not a web URL. */
export const normalizeBaseUrl = (value: string): string | null => {
  try {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    const path = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
    return `${url.origin}${path}`;
  } catch {
    return null;
  }
};
