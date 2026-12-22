/**
 * Runs matches between two local Ollama models and saves everything.
 *
 *   pnpm arena --a llama3.2:3b --b llama3.2:3b --matches 100 --out runs/night1
 *
 * Re-running the same command carries on where it stopped: matches that are already in
 * <out>/summary.jsonl are skipped. Use the model name "random" to play without Ollama.
 */
import { HERO_IDS, isHeroId, type HeroId } from '@crypt-brawl/engine';
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { playLlmMatch, type MoveRecord } from './arena.js';
import { DEFAULT_HOST, OllamaClient, OllamaUnavailableError } from './ollama.js';
import { createOllamaPlayer, createRandomPlayer, type Player } from './players.js';
import { buildSystemPrompt } from './prompt.js';
import { formatReport, readSummaries } from './report.js';
import { planMatch } from './schedule.js';

const HELP = `Usage: pnpm arena [options]

  --a <model>          model for player A          (default llama3.2:3b)
  --b <model>          model for player B          (default llama3.2:3b)
  --matches <n>        matches to play in total    (default 20)
  --out <folder>       where results are saved     (default runs/default)
  --heroes <x,y>       always use these two heroes (default: rotate through every pair)
  --host <url>         Ollama address              (default ${DEFAULT_HOST})
  --temperature <t>    sampling temperature        (default 0.6)
  --retries <n>        retries after an illegal answer (default 2)
  --timeout <seconds>  per-request timeout         (default 180)
  --max-actions <n>    abandon a match after n plays (default 400)
  --verbose            print every move and the model's reasoning

Use the model name "random" for a random-move player (no Ollama needed).
`;

const { values } = parseArgs({
  options: {
    a: { type: 'string', default: 'llama3.2:3b' },
    b: { type: 'string', default: 'llama3.2:3b' },
    matches: { type: 'string', default: '20' },
    out: { type: 'string', default: 'runs/default' },
    heroes: { type: 'string' },
    host: { type: 'string', default: DEFAULT_HOST },
    temperature: { type: 'string', default: '0.6' },
    retries: { type: 'string', default: '2' },
    timeout: { type: 'string', default: '180' },
    'max-actions': { type: 'string', default: '400' },
    verbose: { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
  allowPositionals: false,
});

if (values.help) {
  console.log(HELP);
  process.exit(0);
}

const total = Number(values.matches);
if (!Number.isInteger(total) || total < 1) throw new Error('--matches must be a positive number');

let fixedHeroes: [HeroId, HeroId] | undefined;
if (values.heroes) {
  const [x, y, ...rest] = values.heroes.split(',').map((h) => h.trim());
  if (!x || !y || rest.length > 0 || !isHeroId(x) || !isHeroId(y) || x === y) {
    throw new Error(`--heroes needs two different heroes from: ${HERO_IDS.join(', ')}`);
  }
  fixedHeroes = [x, y];
}

const out = resolve(values.out!);
mkdirSync(join(out, 'matches'), { recursive: true });
const summaryFile = join(out, 'summary.jsonl');
const movesFile = join(out, 'moves.jsonl');

const client = new OllamaClient({
  host: values.host!,
  timeoutMs: Number(values.timeout) * 1000,
});

async function preflight(models: string[]): Promise<void> {
  const needed = [...new Set(models.filter((m) => m !== 'random'))];
  if (needed.length === 0) return;
  const installed = await client.listModels();
  for (const model of needed) {
    const found = installed.some((name) => name === model || name === `${model}:latest`);
    if (!found) {
      throw new Error(
        `Model "${model}" is not downloaded. Run:  ollama pull ${model}\nInstalled: ${installed.join(', ') || '(none)'}`,
      );
    }
  }
}

function makePlayer(model: string): Player {
  if (model === 'random') return createRandomPlayer('random');
  return createOllamaPlayer({
    model,
    backend: client,
    temperature: Number(values.temperature),
    maxRetries: Number(values.retries),
  });
}

async function main() {
  const models = [values.a!, values.b!] as const;
  await preflight([...models]);
  const playerFor = [makePlayer(models[0]), makePlayer(models[1])] as const;

  if (!existsSync(join(out, 'system-prompt.txt'))) {
    writeFileSync(join(out, 'system-prompt.txt'), buildSystemPrompt() + '\n');
  }
  writeFileSync(
    join(out, 'config.json'),
    JSON.stringify(
      { ...values, modelA: models[0], modelB: models[1], startedAt: new Date() },
      null,
      2,
    ),
  );

  const done = new Set(readSummaries(out).map((s) => s.id));
  const runName = out.split('/').filter(Boolean).at(-1) ?? 'run';
  let stopRequested = false;
  process.on('SIGINT', () => {
    if (stopRequested) process.exit(130);
    stopRequested = true;
    console.log('\nStopping after this match finishes (press Ctrl-C again to quit now)...');
  });

  console.log(`Run folder: ${out}`);
  console.log(
    `Models: A = ${models[0]}, B = ${models[1]}. ${done.size} of ${total} matches already done.\n`,
  );

  for (let index = 0; index < total && !stopRequested; index++) {
    const id = `${runName}-${String(index + 1).padStart(4, '0')}`;
    if (done.has(id)) continue;
    const plan = planMatch(index, fixedHeroes);
    const players = plan.modelOrder.map((m) => playerFor[m]) as [Player, Player];
    const label = `[${index + 1}/${total}] ${plan.heroes.join(' vs ')}`;
    console.log(`${label}: ${players[0].label} (seat 1) vs ${players[1].label} (seat 2)`);

    const output = await playLlmMatch({
      id,
      seed: id,
      heroes: plan.heroes,
      players,
      maxActions: Number(values['max-actions']),
      onMove: (m: MoveRecord) => {
        if (values.verbose) {
          const note = m.fallback ? ' [FALLBACK]' : m.attempts > 1 ? ` [${m.attempts} tries]` : '';
          console.log(`  t${m.turn} ${m.hero}: ${m.card}${note} - ${m.reasoning}`);
        }
      },
    });

    // Write the match first, then the lines that mark it as done.
    writeFileSync(join(out, 'matches', `${id}.json`), JSON.stringify(output.matchFile));
    appendFileSync(movesFile, output.moves.map((m) => JSON.stringify(m)).join('\n') + '\n');
    appendFileSync(summaryFile, JSON.stringify(output.summary) + '\n');

    const s = output.summary;
    const result =
      s.status === 'finished'
        ? `${s.winnerHero} won in ${s.turns} turns${s.winnerSeat === s.firstSeat ? ' (went first)' : ''}`
        : `abandoned after ${s.actions} plays`;
    console.log(
      `  ${result}; ${s.retries} retries, ${s.fallbacks} fallbacks; ${(s.durationMs / 60_000).toFixed(1)} min\n`,
    );
  }

  const rows = readSummaries(out);
  if (rows.length > 0) console.log(formatReport(rows));
}

main().catch((error: unknown) => {
  if (error instanceof OllamaUnavailableError) {
    console.error(
      `\n${error.message}\nFinished matches are saved; run the same command again to continue.`,
    );
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exit(1);
});
