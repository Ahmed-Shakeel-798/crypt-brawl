# Crypt Brawl — Card Art

All 120 cards are drawn from the card data, so there is no image per card. A card is:

```
┌─────────────────┐
│ Card name       │  name banner (hero colour)
│                 │
│   [hero art]    │  art panel: the hero's portrait if there is one, else its SVG emblem
│                 │
│  ⚔2  ⚡         │  symbols as icons, or the power's rules text (★ in the corner)
│     HERO        │
└─────────────────┘
```

| Piece                                                           | Where                                  | Notes                                                   |
| --------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------- |
| Hero emblems (shield and hammer, flame, skull, wind and dagger) | `apps/web/src/art/HeroEmblem.tsx`      | Hand-written SVG; drawn in the hero's colour            |
| Symbol icons (strike, guard, mend, draw, surge, power)          | `apps/web/src/art/SymbolIcon.tsx`      | Replace the emoji, which look different on every device |
| Card frame                                                      | `apps/web/src/components/CardFace.tsx` | Layout and colours (Tailwind)                           |
| Hero portraits (optional)                                       | `apps/web/src/art/portraits/`          | Picked up automatically when present                    |

See every card at **`/?cards`** (also linked from the start screen).

## Adding hero portraits

1. Make one square image per hero (512×512 is plenty), ideally under ~150 KB each.
   WebP is smallest; [squoosh.app](https://squoosh.app) converts in the browser.
2. Name them `brakka.webp`, `sella.webp`, `mortis.webp`, `ryn.webp` (`.png`/`.jpg` also
   work) and put them in `apps/web/src/art/portraits/`.
3. Run `pnpm dev` and open http://localhost:5173/?cards. Heroes without a portrait keep
   their emblem, so you can add them one at a time.

The art panel is wider than it is tall and crops the image to fill it, so keep the face
and the important parts near the centre.

## Making portraits with an AI image tool

Any text-to-image tool works (for example Grok, ChatGPT's image generation, Midjourney,
Adobe Firefly, or Stable Diffusion on your own computer). The trick is **consistency**: all
four should look like they belong to the same game.

**1. Use the same style block in every prompt.** Paste it at the start or end of each:

> Fantasy card game character portrait, chest-up, facing the viewer, centred, painterly
> digital illustration with bold shapes and clean edges, dramatic rim lighting, dark
> moody background in the character's colour, no text, no border, no logo, square format.

**2. Add each hero:**

| Hero                              | Colour            | Prompt                                                                                                                                                                             |
| --------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Brakka Ironhide, the Iron Warden  | amber / steel     | A broad-shouldered dwarven woman warrior in battered iron plate armour, braided copper hair, a huge tower shield and a war hammer, calm and immovable expression, warm amber light |
| Sella Cinderveil, the Ember Witch | orange / crimson  | A young fire witch with ember-red hair drifting like smoke, glowing orange eyes, a tattered dark red cloak, flames curling from her open hands, sparks in the air                  |
| Mortis Vane, the Gravecaller      | violet / bone     | A gaunt necromancer in a hooded violet robe, pale face partly in shadow, a staff topped with a small skull, faint purple ghost-light and drifting mist                             |
| Ryn Quickwind, the Gale Duelist   | sky blue / silver | A nimble duelist with short wind-swept silver hair, a light blue scarf whipping in the wind, a slim curved dagger held ready, a confident half-smile, streaks of wind around them  |

**3. Generate several, pick the four that match best.** If the tool can take a reference
image, give it your first chosen portrait when making the others to keep the style.

**4. Keep it original.** Don't name existing games, franchises or living artists in
prompts ("in the style of…"), and check the result doesn't resemble a known character.

**5. Check the tool's terms** for using generated images in a public game, and note which
tool and prompts you used (for example in `portraits/README.md`), in case you need to show
where the art came from.

## Changing the look without images

- Hero colours: `HERO_THEME` in `apps/web/src/lib/cards.ts`.
- Symbol colours: `SYMBOL_COLOR` in `CardFace.tsx`.
- Emblems: edit the SVG paths in `HeroEmblem.tsx` (a 64×64 grid; `currentColor` is the
  hero colour).
