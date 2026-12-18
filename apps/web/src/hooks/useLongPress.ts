import { useRef, type MouseEvent, type PointerEvent } from 'react';

/**
 * Press and hold (touch or mouse), or right-click, to trigger `onLongPress`. A normal tap
 * or click still works as usual; `consumeClick()` tells the click handler to ignore the
 * click that ends a long press.
 */
export function useLongPress(onLongPress: () => void, delay = 450) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);

  const cancel = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    start.current = null;
  };
  const fire = () => {
    cancel();
    fired.current = true;
    onLongPress();
  };

  return {
    handlers: {
      onPointerDown: (e: PointerEvent) => {
        // Every new press starts fresh, whichever button: a hold whose click never arrived
        // (it ended over the zoom overlay) must not swallow the next tap or right-click.
        fired.current = false;
        if (e.button !== 0) return;
        start.current = { x: e.clientX, y: e.clientY };
        timer.current = setTimeout(fire, delay);
      },
      onPointerMove: (e: PointerEvent) => {
        // Moving (scrolling the hand) is not a press.
        if (
          start.current &&
          Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10
        ) {
          cancel();
        }
      },
      onPointerUp: cancel,
      onPointerLeave: cancel,
      onPointerCancel: cancel,
      onContextMenu: (e: MouseEvent) => {
        e.preventDefault();
        if (!fired.current) fire();
      },
    },
    /** True (once) if the current click is the end of a long press and should be ignored. */
    consumeClick: () => {
      const was = fired.current;
      fired.current = false;
      return was;
    },
  };
}
