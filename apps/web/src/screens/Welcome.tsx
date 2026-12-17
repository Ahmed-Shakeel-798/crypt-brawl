import { DisplayNameSchema } from '@crypt-brawl/shared';
import { useState, type FormEvent } from 'react';
import { HERO_LIST } from '@crypt-brawl/game-data';
import { HeroEmblem } from '../art/HeroEmblem.js';
import { Button, Panel } from '../components/ui.js';
import { HERO_THEME } from '../lib/cards.js';
import { storage } from '../lib/storage.js';
import { useStore } from '../store.js';

export function Welcome() {
  const createSession = useStore((s) => s.createSession);
  const busy = useStore((s) => s.busy);
  const inviteCode = useStore((s) => s.inviteCode);
  const [name, setName] = useState(storage.getName());
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = DisplayNameSchema.safeParse(name);
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? 'Invalid name');
      return;
    }
    setProblem(null);
    await createSession(parsed.data);
  };

  return (
    <main className="mx-auto flex min-h-full max-w-3xl flex-col justify-center gap-8 px-6 py-12">
      <header className="flex flex-col gap-3 text-center">
        <h1 className="text-5xl font-black tracking-tight sm:text-6xl">Crypt Brawl</h1>
        <p className="text-stone-400">
          A 2–4 player free-for-all card game. Last hero standing wins.
        </p>
      </header>

      <Panel className="mx-auto w-full max-w-sm">
        <form onSubmit={submit} className="flex flex-col gap-3">
          <label htmlFor="name" className="text-sm font-semibold text-stone-300">
            {inviteCode
              ? `You're invited to room ${inviteCode}. What's your name?`
              : "What's your name?"}
          </label>
          <input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={20}
            autoComplete="nickname"
            autoFocus
            className="rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-lg outline-none focus:border-amber-400"
            aria-invalid={problem !== null}
            aria-describedby={problem ? 'name-problem' : undefined}
          />
          {problem && (
            <p id="name-problem" className="text-sm text-red-300">
              {problem}
            </p>
          )}
          <Button type="submit" disabled={busy}>
            {inviteCode ? 'Join the brawl' : 'Enter'}
          </Button>
        </form>
      </Panel>

      <p className="-mb-4 text-center text-sm">
        <a href="/?cards" className="text-amber-300 hover:underline">
          See all the cards
        </a>
      </p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Heroes">
        {HERO_LIST.map((hero) => (
          <li
            key={hero.id}
            className={`rounded-xl border border-stone-800 bg-gradient-to-b p-3 text-center ${HERO_THEME[hero.id].bg}`}
          >
            <HeroEmblem
              heroId={hero.id}
              className={`mx-auto mb-2 size-10 ${HERO_THEME[hero.id].text}`}
            />
            <p className={`font-bold ${HERO_THEME[hero.id].text}`}>{hero.name}</p>
            <p className="text-xs text-stone-400">{hero.style}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
