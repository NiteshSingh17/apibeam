import { useEffect, useState } from 'react';
import {
  DEFAULT_API_BASE_URL,
  PROVIDERS,
  normalizeBaseUrl,
} from '@src/pages/shared/providers';
import type { ConnectionStatus, Provider, SettingsSchema } from '@src/pages/shared/providers';

/** Follows one chrome.storage.local value, whichever page changes it. */
const useStored = <T,>(key: string): T | undefined => {
  const [value, setValue] = useState<T>();

  useEffect(() => {
    chrome.storage.local.get(key, (result) => setValue(result[key] as T));
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes[key]) setValue(changes[key].newValue as T);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [key]);

  return value;
};

export const useProvider = (): Provider => {
  const provider = useStored<Provider>('provider');
  return provider && provider in PROVIDERS ? provider : 'chatgpt';
};

export const useSettings = () => useStored<SettingsSchema>('settings') ?? {};

export const useApiUrl = () => {
  const stored = useStored<string>('apiBaseUrl');
  const roomId = useStored<string>('roomId');
  const baseUrl = (stored && normalizeBaseUrl(stored)) || DEFAULT_API_BASE_URL;
  return { baseUrl, apiUrl: roomId ? `${baseUrl}app/${roomId}` : '' };
};

export const useConnection = (): ConnectionStatus => {
  const [connection, setConnection] = useState<ConnectionStatus>({ status: 'disconnected' });

  useEffect(() => {
    const listener = (message: any) => {
      if (message?.type === 'get_connection_status' && message.content) setConnection(message.content);
    };
    chrome.runtime.onMessage.addListener(listener);
    chrome.runtime.sendMessage({ type: 'get_connection_status' }, listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  return connection;
};

export const saveSettings = (settings: SettingsSchema) =>
  chrome.runtime.sendMessage({ type: 'set_settings', content: settings });
