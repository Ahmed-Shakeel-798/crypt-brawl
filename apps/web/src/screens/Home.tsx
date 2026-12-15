import { useState, type FormEvent } from 'react';
import { Button, Panel } from '../components/ui.js';
import { useStore } from '../store.js';

export function Home() {
  const session = useStore((s) => s.session);
  const createRoom = useStore((s) => s.createRoom);
  const joinRoom = useStore((s) => s.joinRoom);
  const busy = useStore((s) => s.busy);
  const [code, setCode] = useState('');

  const join = async (event: FormEvent) => {
    event.preventDefault();
    if (code.trim()) await joinRoom(code);
  };

  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-6 px-6 py-12">
      <header className="text-center">
        <h1 className="text-4xl font-black tracking-tight">Crypt Brawl</h1>
        <p className="mt-2 text-stone-400">Welcome, {session?.displayName}.</p>
      </header>

      <Panel className="flex flex-col gap-3">
        <h2 className="font-bold">Start a new room</h2>
        <p className="text-sm text-stone-400">You'll get a code to share with 1–3 friends.</p>
        <Button onClick={() => void createRoom()} disabled={busy}>
          Create room
        </Button>
      </Panel>

      <Panel>
        <form onSubmit={join} className="flex flex-col gap-3">
          <label htmlFor="code" className="font-bold">
            Join a friend's room
          </label>
          <input
            id="code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="ABCDE"
            maxLength={5}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-center font-mono text-2xl tracking-[0.4em] uppercase outline-none focus:border-amber-400"
          />
          <Button type="submit" variant="secondary" disabled={busy || code.trim().length < 5}>
            Join room
          </Button>
        </form>
      </Panel>
    </main>
  );
}
