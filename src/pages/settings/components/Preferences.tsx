import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { DEFAULT_API_BASE_URL, normalizeBaseUrl } from '@src/pages/shared/providers';
import { saveSettings, useApiUrl, useProvider, useSettings } from './useExtensionState';

const inputClass =
  'h-10 w-full rounded-md border border-line bg-white px-3 font-mono text-sm placeholder:text-neutral-500';

/** A text field that follows the saved value and shows Save once edited. */
const SavedField = ({
  id,
  saved,
  placeholder,
  onSave,
}: {
  id: string;
  saved: string;
  placeholder: string;
  onSave: (value: string) => string | void;
}) => {
  const [value, setValue] = useState(saved);
  const [error, setError] = useState('');

  useEffect(() => setValue(saved), [saved]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(onSave(value.trim()) ?? '');
  };

  return (
    <form onSubmit={submit}>
      <div className="flex gap-2">
        <input
          id={id}
          value={value}
          placeholder={placeholder}
          spellCheck={false}
          aria-describedby={`${id}-help`}
          aria-invalid={Boolean(error)}
          onChange={(event) => {
            setValue(event.target.value);
            setError('');
          }}
          className={inputClass}
        />
        {value.trim() !== saved && (
          <button type="submit" className="h-10 rounded-md bg-ink px-4 text-sm font-semibold text-white hover:bg-black">
            Save
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </form>
  );
};

const setBaseUrl = (url: string) =>
  chrome.runtime.sendMessage({ type: 'set_api_base_url', content: url });

export const Preferences = () => {
  const settings = useSettings();
  const provider = useProvider();
  const { baseUrl } = useApiUrl();

  return (
    <section>
      <h2 className="text-lg font-semibold">Options</h2>

      <label className="mt-4 flex items-start justify-between gap-6">
        <span>
          <span className="block text-sm font-semibold">Temporary chats</span>
          <span className="mt-1 block text-sm text-muted">
            Keep API requests out of your chat history. Add <code>?temporary=true</code> or <code>false</code> to a
            request’s URL to override this.
            {provider === 'gemini' && ' Gemini only offers this when you’re signed in.'}
            {provider === 'deepseek' && ' ApiBeam doesn’t support this on DeepSeek yet.'}
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={settings.useTemporaryChat ?? false}
          onChange={(event) => saveSettings({ useTemporaryChat: event.target.checked })}
          className="relative mt-0.5 h-6 w-11 shrink-0 appearance-none rounded-full bg-neutral-400 transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-5 before:rounded-full before:bg-white before:transition-transform checked:bg-beam-deep checked:before:translate-x-5"
        />
      </label>

      <div className="mt-7">
        <label htmlFor="method" className="block text-sm font-semibold">
          Library method
        </label>
        <p id="method-help" className="mt-1 mb-2 text-sm text-muted">
          The call you make, so replies match its format. Optional.
        </p>
        <SavedField
          id="method"
          saved={settings.method ?? ''}
          placeholder="client.responses.create"
          onSave={(method) => {
            saveSettings({ method });
          }}
        />
      </div>

      <div className="mt-7">
        <label htmlFor="server" className="block text-sm font-semibold">
          Server
        </label>
        <p id="server-help" className="mt-1 mb-2 text-sm text-muted">
          Change this only if you host ApiBeam yourself. You’ll need to connect again.
        </p>
        <SavedField
          id="server"
          saved={baseUrl}
          placeholder={DEFAULT_API_BASE_URL}
          onSave={(value) => {
            const url = normalizeBaseUrl(value);
            if (!url) return 'Enter a full address, such as http://localhost:3000';
            setBaseUrl(url);
          }}
        />
        {baseUrl !== DEFAULT_API_BASE_URL && (
          <button
            type="button"
            onClick={() => setBaseUrl(DEFAULT_API_BASE_URL)}
            className="mt-2 text-sm font-medium text-beam-deep underline underline-offset-4"
          >
            Use the default server
          </button>
        )}
      </div>
    </section>
  );
};
