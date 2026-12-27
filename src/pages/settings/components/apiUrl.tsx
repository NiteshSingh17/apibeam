import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Copy } from 'lucide-react';
import { languageIcons } from '@assets/icons';
import { PROVIDERS } from '@src/pages/shared/providers';
import { saveSettings, useApiUrl, useConnection, useSettings } from './useExtensionState';

type Language = keyof typeof languageIcons;

const LANGUAGES: Record<Language, { name: string; example: (url: string) => string }> = {
  nodejs: {
    name: 'Node.js',
    example: (url) => `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${url}",
  apiKey: "not-needed",
});`,
  },
  python: {
    name: 'Python',
    example: (url) => `from openai import OpenAI

client = OpenAI(
    base_url="${url}",
    api_key="not-needed",
)`,
  },
  go: {
    name: 'Go',
    example: (url) => `client := openai.NewClient(
    option.WithBaseURL("${url}"),
    option.WithAPIKey("not-needed"),
)`,
  },
  ruby: {
    name: 'Ruby',
    example: (url) => `require "openai"

client = OpenAI::Client.new(
  base_url: "${url}",
  api_key: "not-needed"
)`,
  },
  php: {
    name: 'PHP',
    example: (url) => `$client = OpenAI::factory()
    ->withBaseUri('${url}')
    ->withApiKey('not-needed')
    ->make();`,
  },
};

const CopyButton = ({ text, label }: { text: string; label: string }) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      disabled={!text}
      onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
      className="flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-line bg-white px-3 text-sm font-medium transition-colors hover:bg-panel"
    >
      {copied ? <Check size={15} /> : <Copy size={15} />}
      <span aria-live="polite">{copied ? 'Copied' : label}</span>
    </button>
  );
};

export const ApiUrlSection = () => {
  const { apiUrl } = useApiUrl();
  const { status } = useConnection();
  const { language } = useSettings();
  const example = LANGUAGES[language as Language]?.example(apiUrl);
  const optionsUrl = `${apiUrl}?provider=claude&temporary=true`;

  return (
    <section>
      <h2 className="text-lg font-semibold">Your API address</h2>
      <p className="mt-1 text-sm text-muted">
        Use it as the base URL in any OpenAI-compatible library. Anyone who has it can use your chat
        account, so keep it private.
      </p>

      <div className="mt-4 flex items-center gap-3 rounded-lg border border-line py-2 pr-2 pl-4">
        <code className="min-w-0 flex-1 font-mono text-sm break-all">{apiUrl}</code>
        <CopyButton text={apiUrl} label="Copy" />
      </div>

      <div className="mt-3 text-sm">
        {status === 'connected' ? (
          <a
            href={`${apiUrl}/test-me?message=${encodeURIComponent('how to use apis')}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-beam-deep underline underline-offset-4"
          >
            Send a test request <ArrowUpRight size={15} />
          </a>
        ) : (
          <span className="text-muted">Connect first, then you can send a test request from here.</span>
        )}
      </div>

      <div className="mt-8">
        <h3 className="text-sm font-semibold">Choose per request</h3>
        <p className="mt-1 text-sm text-muted">
          Add options to the address to use another provider or a temporary chat, without changing
          your settings. <code>provider</code> can be {Object.keys(PROVIDERS).join(', ')}.
        </p>
        <div className="mt-3 flex items-center gap-3 rounded-lg border border-line py-2 pr-2 pl-4">
          <code className="min-w-0 flex-1 font-mono text-sm break-all">{optionsUrl}</code>
          <CopyButton text={apiUrl && optionsUrl} label="Copy" />
        </div>
      </div>

      <fieldset className="mt-8 min-w-0">
        <legend className="text-sm font-semibold">Your language</legend>
        <p className="mt-1 text-sm text-muted">
          Replies are shaped to match what this language’s library expects.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(LANGUAGES) as Language[]).map((id) => (
            <label
              key={id}
              className="flex h-10 items-center gap-2 rounded-md border border-line px-3 text-sm font-medium transition-colors hover:border-neutral-400 has-checked:border-beam has-checked:bg-beam-soft has-checked:ring-1 has-checked:ring-beam"
            >
              <input
                type="radio"
                name="language"
                value={id}
                checked={language === id}
                onChange={() => saveSettings({ language: id })}
                className="sr-only"
              />
              <img src={languageIcons[id]} alt="" className="size-5" />
              {LANGUAGES[id].name}
            </label>
          ))}
        </div>
      </fieldset>

      {example && (
        <div className="mt-4 rounded-lg bg-panel">
          <div className="flex items-center justify-between pt-2 pr-2 pl-4">
            <span className="text-sm text-muted">Client setup</span>
            <CopyButton text={example} label="Copy code" />
          </div>
          <pre className="overflow-x-auto px-4 pt-2 pb-4 font-mono text-[13px] leading-6">{example}</pre>
        </div>
      )}
    </section>
  );
};
