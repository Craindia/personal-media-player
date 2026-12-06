import { useLayoutEffect, useRef } from 'react';

export function useSwipeTransition(key, target) {
  const pendingDirection = useRef(0);

  useLayoutEffect(() => {
    const direction = pendingDirection.current;
    pendingDirection.current = 0;
    if (!direction || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const animation = target.current?.animate?.([
      { transform: `translateX(${direction * 12}px)`, opacity: 0.6 },
      { transform: 'translateX(0)', opacity: 1 },
    ], { duration: 220, easing: 'ease-out' });
    return () => animation?.cancel();
  }, [key, target]);

  return (direction) => { pendingDirection.current = direction; };
}
