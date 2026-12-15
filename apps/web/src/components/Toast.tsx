import { useStore } from '../store.js';

export function ErrorToast() {
  const error = useStore((s) => s.error);
  const dismiss = useStore((s) => s.dismissError);
  if (!error) return null;
  return (
    <div className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4" role="alert">
      <div className="flex max-w-md items-center gap-3 rounded-xl bg-red-900 px-4 py-3 text-sm text-red-50 shadow-2xl">
        <span>{error}</span>
        <button
          type="button"
          onClick={dismiss}
          className="text-red-200 hover:text-white"
          aria-label="Dismiss"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

export function ConnectionBanner() {
  const connection = useStore((s) => s.connection);
  if (connection === 'connected' || connection === 'connecting') return null;
  const text =
    connection === 'incompatible'
      ? 'A new version of the game is available. Refresh the page.'
      : 'Connection lost. Reconnecting…';
  return (
    <div
      className="bg-amber-500 px-4 py-2 text-center text-sm font-semibold text-stone-950"
      role="status"
    >
      {text}
    </div>
  );
}
