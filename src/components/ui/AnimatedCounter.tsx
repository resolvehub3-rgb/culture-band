import React, { useEffect, useState } from 'react';

export const AnimatedCounter: React.FC<{
  value: number;
  formatter?: (val: number) => string;
  durationMs?: number;
}> = ({ value, formatter, durationMs = 550 }) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const target = Number.isFinite(value) ? value : 0;
    if (target === 0) {
      setDisplay(0);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  return <span className="tabular-nums">{formatter ? formatter(display) : display.toLocaleString()}</span>;
};
