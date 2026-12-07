import { renderTerminalPreview } from "@effect-boxes/storybook/ansi";
import type { ReactElement } from "react";
import "./static-previews.css";

interface PreviewProps {
  readonly input: string;
  readonly label: string;
}

export function AnsiPreview({ input, label }: PreviewProps): ReactElement {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: The scrollable frame must be reachable by keyboard.
    <section className="effect-boxes-preview" aria-label={label} tabIndex={0}>
      <pre dangerouslySetInnerHTML={{ __html: renderTerminalPreview(input) }} />
    </section>
  );
}

export function PlainPreview({ input, label }: PreviewProps): ReactElement {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: The scrollable output must be reachable by keyboard.
    <section className="effect-boxes-preview" aria-label={label} tabIndex={0}>
      <pre>{input}</pre>
    </section>
  );
}

export function HtmlPreview({
  input,
  label,
  height = 180,
}: PreviewProps & { readonly height?: number }): ReactElement {
  return (
    <iframe
      className="docs-html-preview"
      title={label}
      sandbox="allow-same-origin"
      srcDoc={input}
      style={{ blockSize: height }}
    />
  );
}
