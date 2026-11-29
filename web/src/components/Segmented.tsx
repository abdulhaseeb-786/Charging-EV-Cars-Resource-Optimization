import { motion } from "motion/react";
import { useId } from "react";

interface Props<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** Pill toggle whose highlight slides to the chosen option. */
export function Segmented<T extends string>({ label, value, options, onChange }: Props<T>) {
  const id = useId();
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button key={option.value} type="button" aria-pressed={on} onClick={() => onChange(option.value)}>
            {on && (
              <motion.span
                className="seg-pill"
                layoutId={id}
                transition={{ type: "spring", stiffness: 420, damping: 36 }}
              />
            )}
            <span className="seg-text">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export const SCENARIO_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
] as const;

export const POLICY_OPTIONS = [
  { value: "P0", label: "No idle fee" },
  { value: "P1", label: "Idle fee" },
] as const;
