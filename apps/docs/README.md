# Effect Boxes documentation

Run these commands from the repository root. The site uses the local core,
UI and Storybook packages. Build them on the first checkout.

```sh
bun install --frozen-lockfile
bun run build
bun run --cwd apps/docs dev
```

Open the URL printed by Vite. React Router prerenders the site into
`apps/docs/build/client` for static hosting. To preview the last build,
run `bun run --cwd apps/docs start`.

## Edit a page

- Edit guides and tutorials in [app/content](app/content). Register new pages
  in [app/nav.config.ts](app/nav.config.ts).
- Edit API documentation in the package's JSDoc. Regenerate the MDX with
  `bun run --cwd apps/docs scripts/generate-api-docs.ts`.
- Run `bun run docs:sync-installs` after changing package versions to update
  the marked install commands in guides, tutorials and package READMEs.
- Run `bun run docs:check` to validate examples and compare runnable snippets
  with their previews. Use `bun run --cwd apps/docs storybook` to inspect the
  interactive stories.

The [Swiss Rail demo](../scratchpad/14-swiss-rail.ts) is bundled for download
before development and production builds. Run `bun run --cwd apps/docs build:swiss-rail`
to refresh the download while the dev server is running.

## Analytics

Set `VITE_UMAMI_WEBSITE_ID` in the deployment environment before building to
enable Umami. The [root layout](app/root.tsx) loads
`https://umami.lloydrichards.dev/script.js` with the configured website ID.
Leave the variable unset to disable analytics.
