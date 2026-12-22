import { Fragment } from 'react';
import clsx from 'clsx';
import { AppWindow, Server, Terminal } from 'lucide-react';
import { providerIcons } from '@assets/icons';
import { PROVIDERS } from '@src/pages/shared/providers';
import { useApiUrl, useConnection, useProvider } from './useExtensionState';

/** The route a request takes. The line turns orange once the route is open. */
export const RequestPath = () => {
  const provider = useProvider();
  const { baseUrl } = useApiUrl();
  const { status } = useConnection();
  const open = status === 'connected';

  const stops = [
    { icon: <Terminal size={22} />, name: 'Your app', detail: 'sends a request' },
    { icon: <Server size={22} />, name: 'Server', detail: new URL(baseUrl).host },
    { icon: <AppWindow size={22} />, name: 'This browser', detail: 'types it into the chat' },
    {
      icon: <img src={providerIcons[provider]} alt="" className="size-6" />,
      name: PROVIDERS[provider].name,
      detail: 'writes the reply',
    },
  ];

  return (
    <ol className="flex flex-col sm:flex-row sm:items-start">
      {stops.map((stop, index) => (
        <Fragment key={stop.name}>
          {index > 0 && (
            <li
              aria-hidden
              className={clsx(
                'ml-6 h-4 w-0.5 transition-colors sm:mt-6 sm:ml-0 sm:h-0.5 sm:w-auto sm:flex-1',
                open ? 'bg-beam' : 'bg-line'
              )}
            />
          )}
          <li className="flex items-center gap-3 sm:w-36 sm:flex-col sm:gap-2 sm:text-center">
            <span
              className={clsx(
                'grid size-12 shrink-0 place-items-center rounded-full border-2 bg-white transition-colors',
                open ? 'border-beam' : 'border-line'
              )}
            >
              {stop.icon}
            </span>
            <span className="min-w-0 sm:w-full">
              <span className="block text-sm font-semibold">{stop.name}</span>
              <span className="block text-[13px] break-words text-muted">{stop.detail}</span>
            </span>
          </li>
        </Fragment>
      ))}
    </ol>
  );
};
