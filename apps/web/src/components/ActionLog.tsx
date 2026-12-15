import { useEffect, useRef } from 'react';
import type { LogEntry } from '../store.js';

export function ActionLog({ entries }: { entries: LogEntry[] }) {
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' });
  }, [entries.length]);

  return (
    <section
      aria-label="Action log"
      className="flex h-full min-h-0 flex-col rounded-xl border border-stone-800 bg-stone-900/70"
    >
      <h2 className="border-b border-stone-800 px-3 py-2 text-xs font-bold uppercase tracking-wide text-stone-400">
        Action log
      </h2>
      <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-2 text-sm" aria-live="polite">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className={entry.important ? 'font-bold text-amber-200' : 'text-stone-300'}
          >
            {entry.text}
          </li>
        ))}
        <li ref={end} aria-hidden />
      </ol>
    </section>
  );
}
