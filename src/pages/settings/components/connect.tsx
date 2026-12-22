import clsx from 'clsx';
import { useConnection } from './useExtensionState';

const LABELS = {
  connected: 'Connected',
  pending: 'Connecting…',
  disconnected: 'Not connected',
  failed: 'Not connected',
};

export const ConnectionLabel = () => {
  const { status } = useConnection();
  return (
    <span role="status" className="flex items-center gap-2 text-sm font-medium">
      <span
        className={clsx('size-2 rounded-full', {
          'bg-green-600': status === 'connected',
          'bg-beam': status === 'pending',
          'bg-neutral-400': status === 'disconnected' || status === 'failed',
        })}
      />
      {LABELS[status]}
    </span>
  );
};

export const ConnectButton = ({ className }: { className?: string }) => {
  const { status } = useConnection();
  const connected = status === 'connected';
  return (
    <button
      type="button"
      disabled={status === 'pending'}
      onClick={() => chrome.runtime.sendMessage({ type: connected ? 'disconnect' : 'connect' })}
      className={clsx(
        'h-10 rounded-md px-5 text-sm font-semibold transition-colors disabled:opacity-60',
        connected ? 'border border-line bg-white hover:bg-panel' : 'bg-ink text-white hover:bg-black',
        className
      )}
    >
      {connected ? 'Disconnect' : status === 'pending' ? 'Connecting…' : 'Connect'}
    </button>
  );
};

export const ConnectionError = () => {
  const { errorMessage } = useConnection();
  if (!errorMessage) return null;
  return (
    <p role="alert" className="mt-3 text-sm text-red-700">
      Couldn’t reach the server: {errorMessage}
    </p>
  );
};
