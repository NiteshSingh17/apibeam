import { githubIcon } from '@assets/icons';
import logo from '@assets/img/logo.png';
import { ApiUrlSection } from './apiUrl';
import { ConnectButton, ConnectionError, ConnectionLabel } from './connect';
import { Preferences } from './Preferences';
import { ProviderPicker } from './ProviderPicker';
import { RequestPath } from './RequestPath';

const REPOSITORY = 'https://github.com/NiteshSingh17/apibeam';

export const SettingPage = () => (
  <div className="mx-auto max-w-5xl px-5 pb-12 sm:px-8">
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-5">
      <h1>
        <img src={logo} alt="ApiBeam settings" className="h-16 w-auto" />
      </h1>
      <div className="flex items-center gap-5">
        <ConnectionLabel />
        <ConnectButton />
      </div>
    </header>

    <main>
      <div className="border-y border-line py-8">
        <RequestPath />
        <ConnectionError />
      </div>

      <div className="py-8">
        <ProviderPicker />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 border-t border-line py-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-14">
        <ApiUrlSection />
        <Preferences />
      </div>
    </main>

    <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5 text-sm text-muted">
      <p>Requests and replies pass through the server shown above on their way to your app.</p>
      <a
        href={REPOSITORY}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-2 font-medium text-ink underline-offset-4 hover:underline"
      >
        <img src={githubIcon} alt="" className="size-4" />
        Guide and source code
      </a>
    </footer>
  </div>
);
