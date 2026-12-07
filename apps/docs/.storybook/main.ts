import { defineMain } from "@effect-boxes/storybook/node";
import { docsExamples } from "./docs-examples.ts";

const previewHost = process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS;
const previewUrl = process.env.LAB_PREVIEW_URL;
const enableMcp =
  process.env.STORYBOOK_MCP === "1" && !previewHost && !previewUrl;

export default defineMain({
  stories: ["../stories/**/*.stories.tsx"],
  addons: [
    "@storybook/addon-vitest",
    ...(enableMcp ? ["@storybook/addon-mcp"] : []),
  ],
  framework: {
    name: "@effect-boxes/storybook",
    options: { builder: { viteConfigPath: ".storybook/vite.config.ts" } },
  },
  features: { componentsManifest: true },
  typescript: { docgenSpecifier: "typescript-6" },
  core: { allowedHosts: previewHost ? [previewHost] : [] },
  viteFinal: (config) => {
    config.plugins = [...(config.plugins ?? []), docsExamples()];
    config.optimizeDeps = {
      ...config.optimizeDeps,
      include: [...(config.optimizeDeps?.include ?? []), "effect/cli"],
    };
    if (previewUrl) {
      config.server = {
        ...config.server,
        ws: {
          ...config.server?.ws,
          clientPort: Number(new URL(previewUrl).port || 443),
        },
      };
    }
    return config;
  },
});
