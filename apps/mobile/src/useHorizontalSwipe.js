import { useRef } from 'react';

export function horizontalSwipeDirection(dx, dy) {
  return Math.abs(dx) >= 48 && Math.abs(dx) >= Math.abs(dy) * 1.35 ? (dx < 0 ? 1 : -1) : 0;
}

export function useHorizontalSwipe(onSwipe, ignore = 'input, select, textarea, [contenteditable=true]') {
  const start = useRef(null);
  const suppressClickUntil = useRef(0);

  return {
    onPointerDownCapture(event) {
      if (!event.isPrimary) return;
      start.current = null;
      suppressClickUntil.current = 0;
      if (event.pointerType !== 'touch' || event.target.closest(ignore)) return;
      start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    },
    onPointerUpCapture(event) {
      const point = start.current;
      if (point?.id !== event.pointerId) return;
      start.current = null;
      const direction = horizontalSwipeDirection(event.clientX - point.x, event.clientY - point.y);
      if (!direction) return;
      suppressClickUntil.current = performance.now() + 500;
      onSwipe(direction);
    },
    onPointerCancelCapture(event) {
      if (start.current?.id === event.pointerId) start.current = null;
    },
    onClickCapture(event) {
      if (event.detail === 0 || performance.now() > suppressClickUntil.current) return;
      suppressClickUntil.current = 0;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
