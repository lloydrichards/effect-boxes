"use client";

import { useCallback, useRef } from "react";
import { CopyButton } from "~/components/copy-button";
import { cn } from "~/lib/utils";

interface CodeBlockProps extends React.HTMLAttributes<HTMLPreElement> {
  children: React.ReactNode;
  "data-file"?: string;
  "data-language"?: string;
}

export function CodeBlock({ className, children, ...props }: CodeBlockProps) {
  const language = props["data-language"];
  const output = language === "text" || language === "txt";
  const file = props["data-file"];
  const label =
    file ??
    (output ? "Output" : language === "sh" ? "Shell" : language || "Code");
  const preRef = useRef<HTMLPreElement>(null);

  const getValue = useCallback(() => {
    if (!preRef.current) return "";
    return preRef.current.textContent ?? "";
  }, []);

  return (
    <div className="mb-4">
      <div className="flex items-center gap-2 border border-b-0 border-code-block-border bg-code-block pl-4 text-xs text-code-block-foreground">
        <span className="mr-auto break-all py-2 font-mono">{label}</span>
        {!output && (
          <CopyButton
            getValue={getValue}
            label={file ? `Copy ${file}` : "Copy code"}
          />
        )}
      </div>
      <pre
        ref={preRef}
        className={cn(
          "syntax-code-block bg-code-block text-code-block-foreground border border-code-block-border overflow-x-auto py-4 font-mono text-[13px] sm:text-sm leading-[1.5] tabular-nums",
          className
        )}
        {...props}
      >
        {children}
      </pre>
    </div>
  );
}
