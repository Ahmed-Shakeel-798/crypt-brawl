# The Heuristic Bot

A guide to how Crypt Brawl's computer player thinks, and to heuristic bots in general.
The code is [`packages/simulator/src/heuristic-bot.ts`](../packages/simulator/src/heuristic-bot.ts);
read this first, then the code. Its numbered sections match the ones here.

## 1. What is a heuristic?

A **heuristic** is a rule of thumb: a quick way to get an answer that's _usually good_,
without proving it's the best. "Keep your guards up when you're low on HP" is a heuristic.
So is "attack whoever is winning."

Heuristics trade accuracy for speed. The perfect move in a card game depends on cards you
can't see and on what everyone will do for the rest of the game, which is far too much to
work out exactly. A heuristic gives a good-enough answer in a fraction of a millisecond.

## 2. What is a heuristic bot?

A computer player that picks its moves using heuristics. Almost every game AI, from chess
engines to strategy games, is built from the same three parts:

| Part                    | Question it answers                   | In our bot                                             |
| ----------------------- | ------------------------------------- | ------------------------------------------------------ |
| **Move generation**     | What moves can I make right now?      | `legalPlays()`: every card, with every sensible choice |
| **Search**              | What happens after each move?         | `bestLine()`: tries every sequence of plays this turn  |
| **Evaluation function** | How good is the position I end up in? | `evaluate()`: one number, bigger is better for me      |

The evaluation function _is_ the heuristic. Everything else is mechanics. The bot is
exactly as smart as that function.

In one sentence, our bot: **tries every move it could make this turn on a copy of the
game, scores each resulting position, and plays the move that leads to the best score.**

## 3. Why we need one

To check whether the four heroes are balanced, we simulate tens of thousands of matches
and compare win rates. Until now those matches were played by a **random bot**: it plays a
random card with random choices.

Random play gives a distorted picture. Cards that need good timing look much worse than
they are:

- **Shield Slam** deals damage equal to your guards. A random bot plays it with no guards
  up, for 0 damage.
- **Melt Armor** destroys a guard. A random bot plays it when there's no guard to destroy.
- **Kindling** swaps weak cards for new ones. A random bot throws away its best cards.

Simple cards ("deal 2 damage") work fine even when played randomly. So random simulations
favour heroes with simple cards (Ryn) and punish heroes with clever ones (Sella). To
measure balance between players who play well, the simulated players have to play well.

## 4. How our bot works, step by step

### Step 1: list every legal move (move generation)

A move is "play this card, with these choices." The engine's `cardNeeds()` says what each
card asks for, and the bot lists every combination:

| Card asks for                          | Options the bot tries                  |
| -------------------------------------- | -------------------------------------- |
| A target (most attacks)                | Each opponent still in the game        |
| Three separate hits (Flurry)           | Every way to spread them (at most 27)  |
| A guard to destroy (Melt Armor)        | Each opponent's guard, or none         |
| Cards to discard (Kindling)            | My 0, 1, 2 or 3 _weakest_ other cards  |
| A card to take back (Raise the Fallen) | Each different card in my discard pile |

Two copies of the same card give identical moves, so each card is listed once. Kindling
only considers throwing away the weakest cards (by the card values in section 6), which
keeps the list short without losing good options.

### Step 2: try each move on a copy, and look ahead through my turn (search)

The rules engine is a **pure function**: `applyAction(state, move)` returns a _new_ state
and never changes the old one. So the bot can try any move, look at the result, and throw
it away. That's what makes searching cheap.

Judging each card on its own isn't enough, because some cards give an extra play
("surge"), and then the **order** matters. So for each move, the bot also tries every
follow-up play it would get this turn: a small **depth-first search** over its own turn. A
move is worth as much as the best sequence it starts.

The search stops when the turn is over, when the game ends, or after 600 positions (so
each decision stays fast). The final position of each sequence gets a score.

### Step 3: score the position (evaluation)

The evaluation turns a whole game position into one number. It's a **weighted sum of
features**: things a player can see, each multiplied by how much it matters.

```
score =  1.0 × my HP
       − 1.5 × each HP I'm below 4            (danger: one big hit could end it)
       + 0.8 × my guard points
       + 0.6 × cards in my hand
       + 0.15 × how good those cards are
       + 1.0 × extra plays I still have this turn
       − 1.0 × each opponent's HP              (× 1.25 for the opponent in the lead)
       − 0.7 × each opponent's guard points
       − 0.3 × cards in each opponent's hand
       + 12  for each opponent knocked out
       ± 1000 for winning or losing
```

The numbers are the **weights**. They're hand-picked judgement calls: a guard point is
worth a bit less than an HP (guards can be destroyed), a card in hand is worth about half a
point (it's a future play), and so on. Changing the weights changes how the bot plays.

### A worked example

Brakka has two cards and one play. Neither player has guards, and both have 10 HP.

- **Shield Slam:** deal damage equal to your guards.
- **Hold the Line:** raise a 1-point guard, then play another card.

The bot tries both orders (these are the real scores from `evaluate()`):

| Line                               | What happens                                                    | Score     |
| ---------------------------------- | --------------------------------------------------------------- | --------- |
| A. Shield Slam                     | 0 guards, so 0 damage. Turn over, Hold the Line still in hand.  | **−0.31** |
| B. Hold the Line, then Shield Slam | Guard goes up, Shield Slam hits for 1, Brakka draws 2 new cards | **+2.41** |

Line B wins, so the bot plays **Hold the Line first**. Where B's score comes from:

| Feature                                       | Value | × Weight | Points    |
| --------------------------------------------- | ----- | -------- | --------- |
| My HP                                         | 10    | 1.0      | +10.00    |
| My guard points                               | 1     | 0.8      | +0.80     |
| Cards in my hand                              | 2     | 0.6      | +1.20     |
| Hand quality (2 unknown cards × average 2.03) | 4.06  | 0.15     | +0.61     |
| Sella's HP                                    | 9     | −1.0     | −9.00     |
| Cards in Sella's hand                         | 4     | −0.3     | −1.20     |
| **Total**                                     |       |          | **+2.41** |

Nobody wrote a rule saying "raise guards before Shield Slam." The bot finds it by
searching both orders and comparing the scores.

## 5. Playing fair: hidden information

The simulator gives the bot the complete game state, including everyone's hands and the
order of every deck. A real player can't see those, and a bot that peeks would be too
strong, which would skew the balance results. The bot plays fair in three ways:

1. **Determinization.** Before searching, it makes a "blind copy" of the game: every card
   it couldn't see is shuffled back among the cards it could be. Opponents keep the same
   number of cards, but which cards they are is a guess. Its own deck is reshuffled, and
   the game's random number generator is re-seeded, so random effects in the search don't
   reveal real outcomes.
2. **No planning with unseen cards.** If a card draws, the bot doesn't know what it'll
   draw until it plays it. So the search only plans with cards it already had. (After the
   real play the bot is asked again, and then it does see the new card.)
3. **Unknown cards count as average.** Cards in its hand it hasn't seen yet are scored as
   an average card from its deck. Opponents' hands only count as numbers of cards.

A test checks this: two positions with the same public information but different hidden
cards must get exactly the same move.

## 6. Card values

The evaluation also needs a rough idea of how good each card in hand is. `cardValue()`
estimates it from the card's effects: 1 point per damage, 0.9 per guard point, 0.8 per
heal, 1 for an extra play, a fixed amount for each hero power, and so on. It's used for
"hand quality" and to decide which cards Kindling throws away.

## 7. How we know it works

| Check                                                     | Result                                             |
| --------------------------------------------------------- | -------------------------------------------------- |
| Takes a knockout when it has one                          | ✓ test                                             |
| Doesn't play Shield Slam with no guards                   | ✓ test                                             |
| Plays Shield Slam when its guards make it the biggest hit | ✓ test                                             |
| Raises a guard before Shield Slam (plans the order)       | ✓ test                                             |
| Melts the biggest guard                                   | ✓ test                                             |
| Hits the leader when it has a choice                      | ✓ test                                             |
| Kindling only throws away its weakest cards               | ✓ test                                             |
| Same move whatever the hidden cards are                   | ✓ test                                             |
| Only legal moves in full 2, 3 and 4 player matches        | ✓ test (rules checked after every move)            |
| Beats the random bot                                      | **85.3%** of 600 matches (84.7% with the v2 cards) |

Run the head-to-head yourself: `pnpm --filter @crypt-brawl/simulator bots` (add a number
for more matches per pairing). 600 matches take about 2 seconds.

## 8. Limits: what it doesn't do

- **It doesn't learn.** No training, no memory. The same position always gets the same
  move, and it plays no better after a million games than after one. Its skill comes
  entirely from the weights, which a person chose.
- **It only looks at its own turn.** It doesn't imagine what opponents will do next. A
  Monte Carlo (lookahead) bot would add that, by playing the game out many times.
- **No table politics.** Beyond "hit the leader," it doesn't form alliances, hold back to
  avoid becoming the target, or read other players.
- **Fixed weights.** A different weight set plays differently. That's a weakness for
  balance testing (results reflect one style of play) and an opportunity: tuning the
  weights automatically through self-play would remove the human guesswork.

## 9. Interview questions, answered

**What's a heuristic, in one line?**
A rule of thumb that gives a good-enough answer fast, without guaranteeing the best one.

**How is a heuristic bot different from a random bot? From a machine-learning bot?**
A random bot picks any legal move. A heuristic bot scores moves with a formula a person
wrote. A machine-learning bot gets its scoring from training on lots of games instead of
from a person. Ours is heuristic: no training involved.

**What's an evaluation function?**
A function that turns a game position into one number saying how good it is for a player.
It's usually a weighted sum of features (HP, guards, cards in hand…). Chess engines use the
same idea (material, king safety, piece activity).

**Why search at all? Why not just score each card?**
Because moves interact. A card that gives an extra play is only as good as what you do
with that play, and the order of plays changes the outcome (guard, then Shield Slam).
Searching sequences captures that; scoring cards one by one can't.

**How do you stop the search from exploding?**
Three ways: only search my own turn (a few plays deep), list duplicate cards once and only
consider sensible Kindling discards, and cap each decision at 600 positions.

**How does the bot handle hidden information?**
Determinization: it replaces everything it can't see with a random but consistent guess
before searching, never plans with cards it hasn't drawn yet, and values unseen cards as
average. A test proves its moves don't depend on hidden cards.

**How did you test it?**
Unit tests that set up specific positions and check the move (it takes a knockout, it
plays guards before Shield Slam…), full matches where the rules are checked after every
move, and a head-to-head against the random bot: it wins about 85%.

**Why does the pure rules engine matter?**
`applyAction(state, move)` returns a new state without changing the old one, so the bot
can try thousands of moves safely. The same property makes matches replayable and the
server easy to test.

**How would you make it stronger?**
Tune the weights automatically (play weight variants against each other and keep the
winners), then add lookahead into opponents' turns with Monte Carlo simulation, using this
bot to play out the simulated games.

**What's it for, here?**
Balance testing. Random players hide how strong skill-based cards are; a bot that plays
sensibly gives win rates much closer to what real players would see.
