---
name: effect-boxes-storybook
description: Add, improve, or review terminal stories and playback tests in the docs app and the Effect Boxes Storybook package.
---

# Show a terminal behavior in Storybook

Start with [the docs preview](../../../apps/docs/.storybook/preview.ts), [the stories](../../../apps/docs/stories), and the exported API of [the Storybook package](../../../packages/effect-boxes-storybook/package.json). Preserve existing story IDs and links when changing titles.

1. Choose one task per story. Show a useful state on first load. Give empty, error, or narrow terminal states separate stories when callers need to compare them.
2. Follow the nearest `preview.meta` and `meta.story` examples. Use the existing MDX example loader for code the guide already owns. Keep the controls tied to real, supported behavior.
3. For terminal input, use a deterministic local source. Wait for a visible state before sending the next key. Verify the result in the rendered region. Include a check that a second visit starts a clean session.
4. For playback, verify the control's role, name, enabled state, and visible terminal output. Check narrow and wide dimensions for clipping. Confirm that loading a static example removes controls that apply only to animations.
5. Run `bun run --cwd apps/docs test-storybook`. For toolbar, playback, or packaging changes, run `bun run --cwd apps/docs build-storybook` before `bun run --cwd apps/docs test-storybook:playback`. The playback check starts a local preview of the built site and uses Chromium.

Use the [test selection guidance](../package-test-design/SKILL.md) before adding a parallel replay. Let the story teach the interaction. Keep headless tests for distinct cases such as an interrupted request.

For an audit, report the story ID, what a user sees, and the smallest correction. Prioritize broken controls, misleading output, and examples readers cannot run.
