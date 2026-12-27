import { useEffect, useState } from 'react';

const QUERY = '(min-width: 768px)';

/**
 * Matches Tailwind's `md` breakpoint (>= 768px).
 * Used to truly unmount mobile vs desktop trees (preventing hidden duplicate
 * YouTube iframes/double audio and cutting mobile DOM/memory in half).
 */
export function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia(QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mql = window.matchMedia(QUERY);
    const onChange = (event) => setIsDesktop(event.matches);
    setIsDesktop(mql.matches);

    if (mql.addEventListener) {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    mql.addListener(onChange);
    return () => mql.removeListener(onChange);
  }, []);

  return isDesktop;
}
