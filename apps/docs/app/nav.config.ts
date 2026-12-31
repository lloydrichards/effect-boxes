export type DocPage = {
  label: string;
  href: string;
  description: string;
};

export type NavSection = {
  title: string;
  collapsible?: boolean;
  items: DocPage[];
};

export const storybookPages = [
  {
    label: "Configuration",
    href: "/api/storybook-config",
    description:
      "Configure the Storybook framework and load its terminal preset.",
    entries: ["./node", "./preset"],
  },
  {
    label: "Preview",
    href: "/api/storybook-preview",
    description: "Define a preview and set terminal options for a story.",
    entries: ["./preview"],
  },
  {
    label: "BoxPreview",
    href: "/api/storybook",
    description: "Render a Box in React and type your stories.",
    entries: ["."],
  },
  {
    label: "Terminal tests",
    href: "/api/storybook-test",
    description:
      "Drive the terminal in a play function and check the visible screen.",
    entries: ["./test"],
  },
  {
    label: "Playback",
    href: "/api/storybook-playback",
    description: "Connect a custom story to the terminal playback toolbar.",
    entries: ["./playback"],
  },
  {
    label: "ANSI previews",
    href: "/api/storybook-ansi",
    description: "Render ANSI text as HTML with terminal cell widths.",
    entries: ["./ansi"],
  },
];

/** Page labels, descriptions, and reading order shared by navigation and metadata. */
export const navigation: NavSection[] = [
  {
    title: "Start here",
    items: [
      {
        label: "What is Box?",
        href: "/what-is-box",
        description: "Understand rectangles, annotations, and output targets.",
      },
      {
        label: "Getting started",
        href: "/getting-started",
        description: "Install effect-boxes and render your first layout.",
      },
      {
        label: "Building with Storybook",
        href: "/guides/using-storybook",
        description: "Preview boxes and test terminal stories in the browser.",
      },
      {
        label: "Architecture",
        href: "/architecture",
        description: "Understand the box tree and renderer services.",
      },
      {
        label: "Common patterns",
        href: "/guides/common-patterns",
        description: "Apply reusable layouts to common terminal tasks.",
      },
    ],
  },
  {
    title: "Guides",
    items: [
      {
        label: "Using Box",
        href: "/guides/using-box",
        description: "Compose, align, and resize text boxes.",
      },
      {
        label: "Using Annotation",
        href: "/guides/using-annotation",
        description: "Attach metadata without changing layout.",
      },
      {
        label: "Using Ansi",
        href: "/guides/using-ansi",
        description: "Style terminal text with ANSI annotations.",
      },
      {
        label: "Rendering",
        href: "/guides/rendering",
        description: "Choose plain, ANSI, or HTML output.",
      },
      {
        label: "Using Layout",
        href: "/guides/using-layout",
        description: "Build rows, columns, grids, and tables.",
      },
      {
        label: "Using Effect UI",
        href: "/guides/using-effect-ui",
        description:
          "Handle keys, restore focus, and compare journeys in Swiss Rail.",
      },
      {
        label: "Style a typed layout",
        href: "/guides/typed-layouts",
        description:
          "Use annotations from different children in a group decorator.",
      },
    ],
  },
  {
    title: "Tutorials",
    items: [
      {
        label: "Directory tree",
        href: "/tutorials/directory-tree",
        description: "Build a styled directory tree.",
      },
      {
        label: "Select prompt",
        href: "/tutorials/select-prompt",
        description: "Build an interactive terminal selection menu.",
      },
      {
        label: "Build a ticket counter",
        href: "/tutorials/ticket-counter",
        description:
          "Run an Effect UI app, resize it, and test it without a terminal.",
      },
    ],
  },
  {
    title: "Advanced",
    items: [
      {
        label: "Render overlapping boxes",
        href: "/guides/stacking-boxes",
        description: "Compose overlapping boxes with a chosen render order.",
      },
      {
        label: "Using Cmd",
        href: "/guides/using-cmd",
        description: "Control terminal cursors and clear output.",
      },
      {
        label: "Using Reactive",
        href: "/guides/using-reactive",
        description: "Track the positions of annotated boxes.",
      },
      {
        label: "Using Html",
        href: "/guides/using-html",
        description: "Render annotated layouts as HTML.",
      },
    ],
  },
  {
    title: "Effect UI API reference",
    collapsible: true,
    items: [
      {
        label: "Boxes",
        href: "/api/boxes",
        description:
          "Component factories, layout builders, and keyboard focus.",
      },
      {
        label: "BoxesHost",
        href: "/api/boxeshost",
        description: "Terminal sessions, results, cleanup, and errors.",
      },
      {
        label: "BoxesTest",
        href: "/api/boxestest",
        description: "Headless sessions, simulated input, and frame capture.",
      },
      {
        label: "UI types",
        href: "/api/ui-types",
        description: "Content and Snapshot types for a committed layout.",
      },
    ],
  },
  {
    title: "Core API reference",
    collapsible: true,
    items: [
      {
        label: "Box",
        href: "/api/box",
        description: "Reference for the Box module.",
      },
      {
        label: "Annotation",
        href: "/api/annotation",
        description: "Reference for the Annotation module.",
      },
      {
        label: "Ansi",
        href: "/api/ansi",
        description: "Reference for the Ansi module.",
      },
      {
        label: "Cmd",
        href: "/api/cmd",
        description: "Reference for the Cmd module.",
      },
      {
        label: "Html",
        href: "/api/html",
        description: "Reference for the Html module.",
      },
      {
        label: "Layout",
        href: "/api/layout",
        description: "Reference for the Layout module.",
      },
      {
        label: "Reactive",
        href: "/api/reactive",
        description: "Reference for the Reactive module.",
      },
      {
        label: "Renderer",
        href: "/api/renderer",
        description: "Reference for the Renderer module.",
      },
      {
        label: "FrameEncoder",
        href: "/api/frameencoder",
        description: "Reference for the FrameEncoder module.",
      },
    ],
  },
  {
    title: "Storybook API reference",
    collapsible: true,
    items: storybookPages,
  },
];

export const pages: DocPage[] = [
  {
    label: "effect-boxes",
    href: "/",
    description: "Compose text layouts for terminals and HTML with Effect.",
  },
  ...navigation.flatMap((section) => section.items),
];

export function getPage(pathname: string): DocPage | undefined {
  return pages.find(
    (page) =>
      page.href === pathname.replace(/\/$/, "") ||
      (page.href === "/" && pathname === "/")
  );
}
