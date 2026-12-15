import { HERO_LIST } from '@crypt-brawl/game-data';
import { useServerConnection, type ConnectionStatus } from './useServerConnection.js';

const statusText: Record<ConnectionStatus['state'], string> = {
  connecting: 'Connecting to server…',
  connected: 'Server online',
  incompatible: 'Server version mismatch — refresh the page',
  offline: 'Server offline',
};

const statusColor: Record<ConnectionStatus['state'], string> = {
  connecting: 'bg-amber-400',
  connected: 'bg-emerald-400',
  incompatible: 'bg-red-500',
  offline: 'bg-red-500',
};

export function App() {
  const status = useServerConnection();

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-10 px-6 py-16">
      <header className="flex flex-col gap-3">
        <h1 className="text-5xl font-black tracking-tight">Crypt Brawl</h1>
        <p className="text-stone-400">
          A 2–4 player free-for-all card game. Last hero standing wins.
        </p>
        <p className="flex items-center gap-2 text-sm text-stone-300" role="status">
          <span className={`size-2.5 rounded-full ${statusColor[status.state]}`} aria-hidden />
          {statusText[status.state]}
        </p>
      </header>

      <section aria-labelledby="heroes-heading" className="flex flex-col gap-4">
        <h2 id="heroes-heading" className="text-xl font-bold">
          Heroes
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {HERO_LIST.map((hero) => (
            <li key={hero.id} className="rounded-xl border border-stone-800 bg-stone-900 p-4">
              <p className="font-semibold">{hero.name}</p>
              <p className="text-sm text-stone-400">{hero.title}</p>
              <p className="mt-2 text-sm text-stone-300">{hero.style}</p>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-sm text-stone-500">Rooms and matches arrive in the next phases.</p>
    </main>
  );
}
