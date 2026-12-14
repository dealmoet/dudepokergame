import { useEffect, useRef, useState } from 'react';
import { formatCompact, formatCredits } from '../../utils/format';

export default function RollingNumber({ value, compact = false, className = '' }) {
  const target = Math.trunc(Number(value || 0));
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    const startVal = currentRef.current;
    if (startVal === target) return;
    const duration = 620;
    const startTime = performance.now();
    let rafId = null;

    const tick = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(startVal + (target - startVal) * eased);
      currentRef.current = val;
      setDisplay(val);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [target]);

  return (
    <span className={`tabular-nums ${className}`}>
      {compact ? formatCompact(display) : formatCredits(display)}
    </span>
  );
}
