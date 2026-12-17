/**
 * Replay a recorded match.
 *
 *   replay --latest                    most recent match in DATABASE_URL
 *   replay <match id>                  a match in DATABASE_URL
 *   replay --file match.json           an exported match file
 *   replay ... --export match.json     also save the match as a file
 *   replay ... --quiet                 summary only
 *
 * Exits with code 1 if the replay doesn't match the recording.
 */
import { parseMatchFile, type MatchFile } from '@crypt-brawl/shared';
import { readFileSync, writeFileSync } from 'node:fs';
import { createPgDb } from './db/db.js';
import { latestMatchId, loadMatch } from './db/match-log.js';
import { replayReport } from './replay-tool.js';

function arg(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i === -1 ? undefined : process.argv[i + 1];
}

async function load(): Promise<MatchFile> {
  const file = arg('--file');
  if (file) return parseMatchFile(JSON.parse(readFileSync(file, 'utf8')));

  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('Set DATABASE_URL, or use --file <match.json>');
  const db = createPgDb(url);
  try {
    const id = process.argv.includes('--latest')
      ? await latestMatchId(db)
      : process.argv.slice(2).find((a) => /^[0-9a-f-]{36}$/i.test(a));
    if (!id) throw new Error('Give a match id, --latest, or --file <match.json>');
    const match = await loadMatch(db, id);
    if (!match) throw new Error(`No match ${id}`);
    return match;
  } finally {
    await db.close();
  }
}

try {
  const match = await load();
  const report = replayReport(match);
  const quiet = process.argv.includes('--quiet');
  console.log(
    (quiet ? [...report.lines.slice(0, 2), ...report.lines.slice(-1)] : report.lines).join('\n'),
  );
  for (const problem of report.problems) console.log(`! ${problem}`);
  console.log(
    report.matches ? '✓ Replay matches the recording.' : '✗ Replay does NOT match the recording.',
  );
  const out = arg('--export');
  if (out) {
    writeFileSync(out, JSON.stringify(match, null, 2) + '\n');
    console.log(`Saved to ${out}`);
  }
  process.exitCode = report.matches ? 0 : 1;
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 2;
}
