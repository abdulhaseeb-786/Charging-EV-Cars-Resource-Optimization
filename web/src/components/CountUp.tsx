import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

interface Props {
  value: number | undefined;
  decimals?: number;
  prefix?: string;
  suffix?: string;
}

export const formatNumber = (v: number, decimals = 0) =>
  v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

export function CountUp({ value, decimals = 0, prefix = "", suffix = "" }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const previous = useRef(0);
  const reduce = useReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node || value === undefined) return;
    const write = (v: number) => (node.textContent = prefix + formatNumber(v, decimals) + suffix);
    const from = previous.current;
    previous.current = value;
    if (reduce) {
      write(value);
      return;
    }
    const controls = animate(from, value, { duration: 0.8, ease: "easeOut", onUpdate: write });
    return () => {
      controls.stop();
      write(value);
    };
  }, [value, decimals, prefix, suffix, reduce]);

  return <span ref={ref}>–</span>;
}
