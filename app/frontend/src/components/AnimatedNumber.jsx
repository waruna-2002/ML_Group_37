import React, { useEffect, useRef, useState } from "react";

// Smoothly animates a numeric KPI value from its previous number to the target
export default function AnimatedNumber({ value = 0, decimals = 0, suffix = "", duration = 520 }) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(0);

  useEffect(() => {
    const startVal = prevRef.current;
    const diff = target - startVal;
    if (Math.abs(diff) < 0.001) {
      setDisplay(target);
      prevRef.current = target;
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now) => {
      const elapsed = Math.min((now - startTime) / duration, 1);
      // Ease-out cubic curve for a crisp landing
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const current = startVal + diff * eased;
      setDisplay(current);

      if (elapsed < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(target);
        prevRef.current = target;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : Math.round(display);
  return (
    <span>
      {formatted}
      {suffix}
    </span>
  );
}
