import { providerIcons } from '@assets/icons';
import { PROVIDERS } from '@src/pages/shared/providers';
import type { Provider } from '@src/pages/shared/providers';
import { useProvider } from './useExtensionState';

export const ProviderPicker = () => {
  const selected = useProvider();
  return (
    <fieldset>
      <legend className="text-lg font-semibold">Who should answer?</legend>
      <p className="mt-1 text-sm text-muted">
        ApiBeam uses this site in your browser, with the account you’re signed in to there.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(Object.keys(PROVIDERS) as Provider[]).map((id) => (
          <label
            key={id}
            className="flex items-center gap-3 rounded-lg border border-line p-3 transition-colors hover:border-neutral-400 has-checked:border-beam has-checked:bg-beam-soft has-checked:ring-1 has-checked:ring-beam"
          >
            <input
              type="radio"
              name="provider"
              value={id}
              checked={selected === id}
              onChange={() => chrome.runtime.sendMessage({ type: 'set_provider', content: id })}
              className="sr-only"
            />
            <img src={providerIcons[id]} alt="" className="size-7 shrink-0" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{PROVIDERS[id].name}</span>
              <span className="block truncate text-[13px] text-muted" title={PROVIDERS[id].host}>
                {PROVIDERS[id].host}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
};
