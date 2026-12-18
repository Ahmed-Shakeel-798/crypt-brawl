import { CARD_LIST, HERO_LIST } from '@crypt-brawl/game-data';
import { HeroAvatar } from '../art/HeroAvatar.js';
import { CardFace } from '../components/CardFace.js';
import { HERO_THEME } from '../lib/cards.js';
import { useStore } from '../store.js';

/** Every card in the game, by hero (open with `?cards`). */
export function Gallery() {
  const zoomCard = useStore((s) => s.zoomCard);
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-3xl font-black">All cards</h1>
        <a href="/" className="text-sm text-amber-300 hover:underline">
          ← Back to the game
        </a>
      </header>
      {HERO_LIST.map((hero) => {
        const cards = CARD_LIST.filter((c) => c.heroId === hero.id);
        return (
          <section key={hero.id} className="mb-10" aria-labelledby={`hero-${hero.id}`}>
            <h2
              id={`hero-${hero.id}`}
              className={`mb-1 flex items-center gap-2 text-xl font-bold ${HERO_THEME[hero.id].text}`}
            >
              <HeroAvatar heroId={hero.id} className="size-10" />
              {hero.name}, {hero.title}
            </h2>
            <p className="mb-4 text-sm text-stone-400" data-hint>
              {hero.style} · {cards.reduce((n, c) => n + c.copies, 0)} cards
            </p>
            <ul className="flex flex-wrap gap-4">
              {cards.map((card) => (
                <li key={card.id} className="flex flex-col items-center gap-1">
                  <CardFace
                    cardId={card.id}
                    size="lg"
                    onClick={() => zoomCard(card.id)}
                    label={`Read ${card.name}`}
                  />
                  <span className="text-xs text-stone-400">× {card.copies}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
