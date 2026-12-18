import { SoundToggle } from '../components/SoundToggle.js';
import { playSound, SOUND_NAMES, type SoundName } from '../lib/sfx.js';
import { useStore } from '../store.js';

const WHEN: Record<SoundName, string> = {
  start: 'The match begins',
  play: 'Any card is played',
  hit: 'Another player takes damage',
  hurt: 'You take damage',
  clang: 'A guard absorbs damage',
  shatter: 'A guard is destroyed',
  guardUp: 'A guard is raised or repaired',
  heal: 'Someone heals',
  surge: 'Extra plays (surge)',
  draw: 'A card is drawn, discarded or taken back by an effect',
  shuffle: 'A discard pile is shuffled into a new deck',
  yourTurn: 'Your turn starts',
  knockout: 'A hero is knocked out',
  victory: 'You win',
  defeat: 'You lose',
};

/** Every sound effect with a button to hear it, at `/?sounds`. */
export function Sounds() {
  const muted = useStore((s) => s.muted);
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-8">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black">Sound effects</h1>
        <SoundToggle />
      </header>
      {muted && <p className="text-sm text-amber-300">Sound is off. Turn it on to listen.</p>}
      <ul className="flex flex-col gap-2">
        {SOUND_NAMES.map((name) => (
          <li key={name}>
            <button
              type="button"
              onClick={() => playSound(name)}
              className="flex w-full items-center justify-between gap-3 rounded-lg bg-stone-900 px-4 py-2 text-left hover:bg-stone-800"
            >
              <span>
                <span className="font-semibold">{name}</span>
                <span className="block text-sm text-stone-400">{WHEN[name]}</span>
              </span>
              <span aria-hidden="true">▶</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
