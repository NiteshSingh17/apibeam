import type { Provider } from '../../shared/providers';

type Lists<Name extends string> = Record<Name, string[]>;

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

const isSelector = (value: unknown): value is string => {
  if (!isText(value)) return false;
  try {
    document.createDocumentFragment().querySelector(value);
    return true;
  } catch {
    return false;
  }
};

/**
 * Returns what to look for on a provider's page. The server can replace any
 * list, so a site change needs no new version of the extension. The built-in
 * list is used when the server sends none, or nothing usable.
 */
export const getSiteConfig = async <Selector extends string, Label extends string = never>(
  provider: Provider,
  builtIn: { selectors: Lists<Selector>; labels?: Lists<Label> }
): Promise<{ selectors: Lists<Selector>; labels: Lists<Label> }> => {
  const { providerConfig } = await chrome.storage.local.get('providerConfig');
  const sent = (providerConfig as any)?.providers?.[provider];

  const merge = <Name extends string>(
    own: Lists<Name>,
    fromServer: any,
    isUsable: (value: unknown) => value is string
  ) => {
    const merged = { ...own };
    for (const name of Object.keys(own) as Name[]) {
      const list = fromServer?.[name];
      const usable = Array.isArray(list) ? list.filter(isUsable) : [];
      if (usable.length) merged[name] = usable;
    }
    return merged;
  };

  return {
    selectors: merge(builtIn.selectors, sent?.selectors, isSelector),
    labels: merge(builtIn.labels ?? ({} as Lists<Label>), sent?.labels, isText),
  };
};
