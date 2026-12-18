import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLongPress } from './useLongPress.js';

function Probe({ onLong, onClick }: { onLong: () => void; onClick: () => void }) {
  const press = useLongPress(onLong, 450);
  return (
    <button
      type="button"
      {...press.handlers}
      onClick={() => {
        if (press.consumeClick()) return;
        onClick();
      }}
    >
      card
    </button>
  );
}

describe('useLongPress', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = () => {
    const onLong = vi.fn();
    const onClick = vi.fn();
    render(<Probe onLong={onLong} onClick={onClick} />);
    return { onLong, onClick, button: screen.getByRole('button') };
  };

  it('fires after holding, and the click that ends the hold is ignored', () => {
    const { onLong, onClick, button } = setup();
    fireEvent.pointerDown(button, { button: 0, clientX: 10, clientY: 10 });
    vi.advanceTimersByTime(450);
    expect(onLong).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(button);
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.click(button); // the next tap is a normal tap again
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('a quick tap is a click, not a hold', () => {
    const { onLong, onClick, button } = setup();
    fireEvent.pointerDown(button, { button: 0, clientX: 10, clientY: 10 });
    vi.advanceTimersByTime(200);
    fireEvent.pointerUp(button);
    fireEvent.click(button);
    vi.advanceTimersByTime(1_000);
    expect(onLong).not.toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('moving the finger (scrolling the hand) cancels the hold', () => {
    const { onLong, button } = setup();
    fireEvent.pointerDown(button, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(button, { clientX: 40, clientY: 10 });
    vi.advanceTimersByTime(1_000);
    expect(onLong).not.toHaveBeenCalled();
  });

  it('after a hold that ended elsewhere, the next tap and right-click still work', () => {
    const { onLong, onClick, button } = setup();
    fireEvent.pointerDown(button, { button: 0, clientX: 10, clientY: 10 });
    vi.advanceTimersByTime(450); // hold: zoom opens; the release lands on the overlay, no click here
    expect(onLong).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(button, { button: 2 });
    fireEvent.contextMenu(button);
    expect(onLong).toHaveBeenCalledTimes(2);
    fireEvent.pointerDown(button, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(button);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('right-click fires straight away', () => {
    const { onLong, button } = setup();
    fireEvent.contextMenu(button);
    expect(onLong).toHaveBeenCalledTimes(1);
  });
});
