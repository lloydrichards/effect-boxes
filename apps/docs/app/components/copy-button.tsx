"use client";

import { Check, Copy } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

interface CopyButtonProps {
  getValue: () => string;
  label: string;
}

export function CopyButton({ getValue, label }: CopyButtonProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [pending, setPending] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(null);

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    []
  );

  const handleCopy = useCallback(async () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setStatus("idle");
    setPending(true);
    try {
      await navigator.clipboard.writeText(getValue());
      setStatus("copied");
      timeoutRef.current = setTimeout(() => setStatus("idle"), 2000);
    } catch {
      setStatus("failed");
    } finally {
      setPending(false);
    }
  }, [getValue]);

  return (
    <>
      <output className={status === "failed" ? "py-2" : "sr-only"}>
        {status === "copied"
          ? "Code copied"
          : status === "failed"
            ? "Copy failed. Select and copy the text manually."
            : ""}
      </output>
      <button
        type="button"
        onClick={handleCopy}
        disabled={pending}
        className="flex size-11 shrink-0 items-center justify-center hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-wait"
        aria-label={status === "copied" ? "Copied" : label}
      >
        {status === "copied" ? (
          <Check size={16} aria-hidden="true" />
        ) : (
          <Copy size={16} aria-hidden="true" />
        )}
      </button>
    </>
  );
}
