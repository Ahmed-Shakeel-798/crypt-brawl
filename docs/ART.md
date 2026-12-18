# Crypt Brawl — Card Art

All 120 cards are drawn from the card data, so there is no image per card. Each hero has
**one painting**; the app draws the classic card frame around it.

```
┌──────────────────────────────┐
│ HAMMER BLOW              (◆) │  name plate, with the hero's crest
│ ┌──────────────────────────┐ │
│ │      hero painting       │ │  art window: the hero's painting (about half the card)
│ └──────────────────────────┘ │
│ ATTACK · Brakka     (⚔2)(⚡)  │  type line; symbol badges at the top-right of the text box
│ ┌──────────────────────────┐ │
│ │ Deal 2 damage to one     │ │  text box: rules text, one size on every card
│ │ opponent.                │ │
│ └──────────────────────────┘ │
│ CRYPT BRAWL  BRAKKA IRONHIDE │  footer
└──────────────────────────────┘
```

- **Type** comes from the card: Power for hero powers, otherwise its first symbol (Attack,
  Guard, Mend, Draw, Surge). **Rules text** for basic cards is built from their symbols
  ("Deal 1 damage to one opponent. Then play another card."); powers use their own text.
  Both are in `packages/game-data/src/rules-text.ts`.
- **Frames** are tinted per hero: bronze (Brakka), ember copper (Sella), violet pewter
  (Mortis), steel blue (Ryn). See `apps/web/src/components/card.css`.
- **Sizes**: the whole card scales with its width. Cards up to 150 px wide (your hand) switch
  to a compact layout: bigger name, big badges, no type line, rules text or footer.
- **Reading a card**: press and hold any card (or right-click it), tap the last card played,
  or tap a card in the gallery, to open it full size. While playing a card, its rules text
  is also shown in the play bar.
- **Typography**: Cinzel (names, type line, badges) and EB Garamond (rules text), both open
  licence, bundled with the app via `@fontsource`.
- A hero without a painting shows its SVG emblem in the art window, so new heroes can be
  added before their art exists.

| Piece          | Where                                              | Notes                                                    |
| -------------- | -------------------------------------------------- | -------------------------------------------------------- |
| Hero artwork   | `apps/web/src/art/heroes/<hero>.webp`              | Picked up automatically; also cropped into round avatars |
| Avatar framing | `apps/web/src/art/hero-art.ts` (`FOCUS`)           | Where to centre the round avatar on each painting        |
| Hero emblems   | `apps/web/src/art/HeroEmblem.tsx`                  | SVG fallback for heroes without artwork                  |
| Symbol icons   | `apps/web/src/art/SymbolIcon.tsx`                  | Strike, guard, mend, draw, surge, power                  |
| Card layout    | `apps/web/src/components/CardFace.tsx`, `card.css` | Frame, sizes, per-hero colours                           |

See every card at **`/?cards`**. A browser test checks every card fits at 96, 128, 224 and
360 px wide.

| Hero             | Artwork         |
| ---------------- | --------------- |
| Brakka Ironhide  | ✓ `brakka.webp` |
| Sella Cinderveil | ✓ `sella.webp`  |
| Mortis Vane      | ✓ `mortis.webp` |
| Ryn Quickwind    | ✓ `ryn.webp`    |

## Adding a hero's artwork

1. Make the image (prompts below). **Portrait, 5:7** (the card's shape), at least
   768×1075. No text, logos or borders: the app adds the name, symbols and game name.
2. Convert to WebP at 768×1075, under ~150 KB ([squoosh.app](https://squoosh.app) works in
   the browser), name it after the hero (`sella.webp`, `mortis.webp`, `ryn.webp`) and put
   it in `apps/web/src/art/heroes/`. `.png`/`.jpg` also work but are larger.
3. Run `pnpm dev` and open http://localhost:5173/?cards.
4. If the round avatar (lobby, player panels) doesn't show the face, adjust that hero's
   entry in `FOCUS` in `apps/web/src/art/hero-art.ts`: lower `y` moves the view up the
   image, higher moves it down; `zoom` sets how close it is.

### Composition

- **Character in the top two-thirds**, face in the upper third (it becomes the avatar).
- **Calm, darker bottom third** (shadow, floor, mist): the app darkens it further and puts
  the symbols and rules text there, so anything important there will be hidden.
- Keep weapons and hands at chest height rather than at the bottom edge.

## Prompts

The current hero portraits were made with ChatGPT's image generation (OpenAI) from these prompts.

Paste the **style block** into every prompt so the four look like one set.

> Vertical fantasy trading-card illustration, 5:7 portrait. Painterly digital art, bold
> shapes, clean edges, dramatic rim lighting, rich saturated colour on a dark background.
> The character stands in the upper two-thirds of the image, waist-up, centred, facing the
> viewer, holding their weapons at chest height. The bottom third is darker and calm (deep
> shadow, stone floor or drifting mist) with no important detail. Absolutely no text,
> letters, numbers, logos, frames or borders.

| Hero                                          | Colours          | Prompt                                                                                                                                                                                                                                                                        |
| --------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Brakka Ironhide**, the Iron Warden _(done)_ | amber, steel     | A broad-shouldered dwarven woman warrior in battered iron plate armour, braided copper hair, gripping a huge tower shield and a heavy war hammer, calm unbreakable expression. Behind her, a torch-lit stone crypt gateway. Warm amber firelight, sparks and dust in the air. |
| **Sella Cinderveil**, the Ember Witch         | orange, crimson  | A young fire witch with ember-red hair drifting like smoke, glowing orange eyes, a tattered dark red cloak, flames curling up from her open hands. Behind her, a burning crypt hall with cracked pillars. Orange and crimson light, floating embers.                          |
| **Mortis Vane**, the Gravecaller              | violet, bone     | A gaunt necromancer in a hooded violet robe, pale face half in shadow, holding a staff topped with a small skull. Behind him, crooked tombstones in a misty crypt. Cold purple ghost-light, faint wisps rising from the ground.                                               |
| **Ryn Quickwind**, the Gale Duelist           | sky blue, silver | A nimble duelist with short wind-swept silver hair and a light blue scarf whipping sideways, a slim curved dagger held ready, confident half-smile. Behind them, a moonlit crypt archway with dust swirling in the wind. Cool blue light, streaks of wind.                    |

In Midjourney add `--ar 5:7`; in other tools choose a portrait/tall size and the app crops
to fit.

**Optional, for later — card back** (not used by the game yet; draw piles are shown as
counts). Same style block without the character sentences, plus:

> A symmetrical ornate card back: a stylised sealed crypt door with a glowing sigil in the
> centre, dark stone with tarnished gold inlay, faint purple and amber glow at the edges.
> Perfectly symmetrical, no characters.

### Tips

1. **Use an existing painting as the reference** (e.g. for a new hero later). If your tool
   accepts a reference image, give it one of the current four so the set matches.
2. **Check details** before choosing: hands, weapons and faces are where tools go wrong.
3. **Keep it original:** no names of existing games, franchises or living artists in the
   prompts, and check results don't resemble known characters.
4. **Check the tool's terms** for using images in a public game, and record the tool and
   prompt in `apps/web/src/art/heroes/README.md`.

## Changing the look without images

- Hero colours: `HERO_THEME` in `apps/web/src/lib/cards.ts`.
- Symbol colours: `SYMBOL_COLOR` in `CardFace.tsx`.
- Emblems: the SVG paths in `HeroEmblem.tsx` (a 64×64 grid; `currentColor` is the hero
  colour).
