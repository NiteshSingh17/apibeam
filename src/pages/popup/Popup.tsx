import { Settings } from 'lucide-react';
import { providerIcons } from '@assets/icons';
import { PROVIDERS } from '@src/pages/shared/providers';
import { ConnectButton, ConnectionError, ConnectionLabel } from '../settings/components/connect';
import { useProvider } from '../settings/components/useExtensionState';

export default function Popup() {
  const provider = useProvider();
  return (
    <main className="p-5">
      <div className="flex items-center justify-between">
        <h1 className="text-base font-semibold">ApiBeam</h1>
        <ConnectionLabel />
      </div>
      <p className="mt-5 flex items-center gap-3 rounded-lg bg-panel p-3 text-sm">
        <img src={providerIcons[provider]} alt="" className="size-6" />
        <span>
          <span className="font-semibold">{PROVIDERS[provider].name}</span> answers your requests
        </span>
      </p>
      <ConnectButton className="mt-4 w-full" />
      <ConnectionError />
      <button
        type="button"
        onClick={() => chrome.tabs.create({ url: 'src/pages/settings/index.html' })}
        className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-md text-sm font-medium hover:bg-panel"
      >
        <Settings size={16} />
        Settings
      </button>
    </main>
  );
}
