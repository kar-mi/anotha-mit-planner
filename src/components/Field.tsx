/**
 * Minimal labelled form field. Primer's FormControl imports SelectPanel,
 * Autocomplete etc. (~90 KB minified) just to inspect its children, so we wire
 * label / caption / error ids ourselves.
 */
import "./Field.css";
import { useId, type ReactNode } from "react";
import { scoped } from "../lib/scopedClasses.ts";

const styles = scoped("fd");

export interface FieldInputProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

interface Props {
  label: ReactNode;
  caption?: ReactNode;
  error?: string | null;
  /** Render the input with the given ids/aria props spread onto it. */
  children: (input: FieldInputProps) => ReactNode;
}

export function Field({ label, caption, error, children }: Props) {
  const id = useId();
  const captionId = caption ? `${id}-caption` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [captionId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {caption && (
        <span id={captionId} className={styles.caption}>
          {caption}
        </span>
      )}
      {children({ id, "aria-describedby": describedBy, ...(error ? { "aria-invalid": true } : {}) })}
      {error && (
        <span id={errorId} className={styles.error} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/** A checkbox (or similar) followed by its label on one line. */
export function InlineField({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <label className={styles.inline}>
      {children}
      {label}
    </label>
  );
}
