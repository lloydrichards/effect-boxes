import type { Meta, StoryObj } from "@effect-boxes/storybook";
import { expect, waitFor, within } from "storybook/test";
import attributes from "../../../app/content/guides/using-html.mdx?storybook-example=attributes&as=text";
import composition from "../../../app/content/guides/using-html.mdx?storybook-example=composition&as=text";
import empty from "../../../app/content/guides/using-html.mdx?storybook-example=empty&as=text";
import escaped from "../../../app/content/guides/using-html.mdx?storybook-example=escaped&as=text";
import escapedString from "../../../app/content/guides/using-html.mdx?storybook-example=escapedString&as=text";
import formatting from "../../../app/content/guides/using-html.mdx?storybook-example=formatting&as=text";
import semantic from "../../../app/content/guides/using-html.mdx?storybook-example=semantic&as=text";
import { HtmlPreview, PlainPreview } from "../../support/StaticPreviews";

const meta = {
  id: "advanced-using-html",
  title: "Advanced/Using HTML/HTML preview",
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

function renderedBody(frame: HTMLElement): HTMLElement {
  if (!(frame instanceof HTMLIFrameElement) || !frame.contentDocument?.body) {
    throw new Error("The HTML preview is still loading");
  }
  return frame.contentDocument.body;
}

export const SemanticContentAndAttributes: Story = {
  render: () => (
    <>
      <HtmlPreview input={semantic} label="Heading and paragraph" />
      <HtmlPreview input={attributes} label="Link and container attributes" />
    </>
  ),
  play: async ({ canvas }) => {
    await waitFor(async () => {
      const page = within(
        renderedBody(canvas.getByTitle("Heading and paragraph"))
      );
      await expect(
        page.getByRole("heading", { level: 1, name: "Hello World" })
      ).toBeVisible();
      await expect(page.getByText("Welcome to the docs.")).toBeVisible();

      const link = within(
        renderedBody(canvas.getByTitle("Link and container attributes"))
      ).getByRole("link", { name: "Example website" });
      await expect(link).toHaveAttribute("href", "https://example.com");
      await expect(link).toHaveAttribute("title", "Examples & guides");
    });
  },
};

const docsOrigin = "https://effect-boxes.lloydrichards.dev/";

export const StyledComposition: Story = {
  render: () => (
    <HtmlPreview
      input={`<base href="${docsOrigin}">${composition}`}
      label="Styled navigation and article"
    />
  ),
  play: async ({ canvas }) => {
    await waitFor(async () => {
      const body = renderedBody(
        canvas.getByTitle("Styled navigation and article")
      );
      const article = within(body).getByRole("article");
      const nav = within(article).getByRole("navigation");
      const links = within(nav).getAllByRole("link");
      await expect(links.map((link) => link.textContent?.trim())).toEqual([
        "Using Box",
        "Using Html",
      ]);
      await expect(
        links.map(
          (link) => new URL(link.getAttribute("href") ?? "", body.baseURI).href
        )
      ).toEqual([
        "https://effect-boxes.lloydrichards.dev/guides/using-box",
        "https://effect-boxes.lloydrichards.dev/guides/using-html",
      ]);
      await expect(getComputedStyle(nav).display).toBe("flex");
      await expect(getComputedStyle(nav).columnGap).toBe("16px");
      await expect(
        within(article).getByRole("heading", { name: "Welcome" })
      ).toBeVisible();
    });
  },
};

export const EscapedTextAndAttributes: Story = {
  render: () => (
    <>
      <HtmlPreview input={escaped} label="Escaped text in the browser" />
      <PlainPreview input={escaped} label="Escaped markup" />
      <PlainPreview input={escapedString} label="Result of escaping a string" />
    </>
  ),
  play: async ({ canvas }) => {
    await waitFor(async () => {
      const body = renderedBody(
        canvas.getByTitle("Escaped text in the browser")
      );
      const text = within(body).getByText(/& friends/);
      await expect(text.textContent?.trim()).toBe(
        "<script>alert('xss')</script> & friends"
      );
      await expect(text).toHaveAttribute("title", 'A "quoted" value & more');
      await expect(body.querySelector("script")).toBeNull();
    });
  },
};

export const OutputFormatting: Story = {
  render: () => (
    <PlainPreview input={formatting} label="Default and pretty markup" />
  ),
};

export const EmptyElements: Story = {
  render: () => (
    <>
      <HtmlPreview input={empty} label="Rendered horizontal rule" />
      <PlainPreview input={empty} label="Horizontal rule markup" />
    </>
  ),
};
