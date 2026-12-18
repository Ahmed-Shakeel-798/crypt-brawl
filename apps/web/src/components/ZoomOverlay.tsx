import { useEffect, useRef } from 'react';
import { cardDef } from '../lib/cards.js';
import { useStore } from '../store.js';
import { CardFace } from './CardFace.js';
import { Button } from './ui.js';

/** Any card full size, so its rules can be read. Opened by press-and-hold or right-click. */
export function ZoomOverlay() {
  const cardId = useStore((s) => s.zoomCardId);
  const close = useStore((s) => s.closeZoom);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!cardId) return;
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cardId, close]);

  if (!cardId) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-stone-950/85 p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={cardDef(cardId).name}
      onClick={close}
    >
      <div onClick={(e) => e.stopPropagation()}>
        {/* As large as the screen allows: up to 360 px wide, never taller than ~80% of the screen. */}
        <CardFace
          cardId={cardId}
          size="fill"
          className="w-[min(86vw,360px,57vh)]"
          zoomable={false}
        />
      </div>
      <Button ref={closeButton} variant="secondary" onClick={close}>
        Close
      </Button>
    </div>
  );
}
