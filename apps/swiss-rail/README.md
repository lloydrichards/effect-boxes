# Swiss Rail

A terminal journey planner built with [Effect UI](https://effect.website/),
[@effect-boxes/ui](../../packages/effect-boxes-ui) and
[effect-boxes](../../packages/effect-boxes). Search for a Swiss station,
compare departures on one timeline, then open a trip to check
platforms and transfer times.

![Five departures from Zürich HB to Grindelwald in a 96 × 28 terminal, with the 07:38 train selected](screenshots/departures.png)

<details>
<summary>See eight departures in a 96 × 40 terminal</summary>

![The taller board shows three more departures and keeps the 07:38 train selected](screenshots/departures-tall.png)

</details>

## Run it

Use the Bun version pinned in the [root package.json](../../package.json).
From the repository root, install the workspace dependencies and start the app.

```sh
bun install
cd apps/swiss-rail
bun dev
```

`bun dev` runs [src/main.ts](src/main.ts) directly. The [TypeScript config](tsconfig.json)
points Bun, TypeScript and the linter at the local core and UI sources, so
development and linting work without a build.
You can also run `bun run --cwd apps/swiss-rail dev` from the root.
Resize to show more journeys or use **↑** and **↓** to reach the
rest without fetching again. Try 40 columns to see the compact layout.

The form opens offline. Station lookup and departures need an internet
connection to the [Transport API](https://transport.opendata.ch/docs.html).
The app displays scheduled times in Swiss local time. No API key is required.

## Try a journey

1. Press **Enter** to search Zürich HB → Grindelwald. To change the destination
   first, press **↑**, then **Enter** on **To**. Type `Laus`, choose Lausanne
   with **↑** or **↓**, and press **Enter** to confirm. Press **Enter** again
   on **Find departures**. **S** swaps the two stations.
2. Use **↑** and **↓** to compare departures. Blue bars show rides and gold
   segments show changes or walks. **R** refreshes the board. **C** reopens
   the route form.
3. Press **Enter** on a departure to see its itinerary. Scroll with **↑** and
   **↓** if needed. **Esc** returns to the same departure.

**Esc** also cancels an edit or a pending search. **Q** quits outside the
station editor. While typing a station, letters such as **Q** and **S** are
ordinary text. **Ctrl+C** exits from any screen.

### In a 40-column terminal

<p>
  <img src="screenshots/stations.png" width="49%" alt="Station matches for Laus with Lausanne selected in the destination field" />
  <img src="screenshots/detail.png" width="49%" alt="The 19:02 itinerary to Grindelwald with a five-minute change from platform 7 to 2B at Interlaken Ost" />
</p>

## How it works

Start in [src/main.ts](src/main.ts). It gives the Effect UI program a Node
terminal and leaves **Esc** available to the planner. The same program runs
in [Storybook](../docs/stories/guides/using-effect-ui/SwissRail.stories.tsx)
and in the headless tests with a different terminal.

Follow `init`, `update` and `view` in the single [`Boxes.component`](src/Rail.ts).

1. **Start with a route.** `init` loads [the initial model](src/Model.ts).
   The draft stays separate from the confirmed route so **Esc** can restore
   the previous board and selection.
2. **Handle a key.** The focused box sends a `Key` message to `update`.
   After two characters, the `Lookup` command waits 300 ms before searching.
   Typing again interrupts the timer or request. A revision check ignores
   late replies.
3. **Find departures.** Submitting the draft runs `Search`.
   [Live.ts](src/Live.ts) sends both station IDs to the API and validates
   the response with Effect Schema. The command sends back `Results` or
   `Failed` so `update` can change the model.
4. **Draw the screen.** [Views.ts](src/Views.ts) stacks the header, body
   and shortcuts. In [Layout.ts](src/Layout.ts), `row` uses `Box.hcat` and
   `stack` uses `Box.vcat`. [Timeline.ts](src/Timeline.ts) maps times to
   columns on a shared scale. Resizing redraws the same journeys offline.

## Test the planner

[Rail.test.ts](test/Rail.test.ts) shows two ways to test the same component offline.

- **Effect UI model.** `Story.make` starts the component. Send key messages,
  resolve the pending `Lookup` command with Lausanne and check the draft route.
  The story skips the timer and the network request.
- **Terminal output.** `BoxesTest.mount` runs the planner with a sample API
  response. Press Enter to search, wait for the board with `nextFrame`, then
  open the itinerary and read the platform. After **Q**, `join` waits for exit.

From the repository root, run the full Effect tsgo lint and type checks,
then run both tests.

```sh
bun run --cwd apps/swiss-rail lint
bun run test --filter=@repo/swiss-rail
```

The [Storybook walkthrough](../docs/stories/guides/using-effect-ui/SwissRail.stories.tsx)
uses `terminalFor` to press **S** in a browser and read the swapped stations.
Run the browser suite with `bun run --cwd apps/docs test-storybook`.

## Build for Node

From the repository root, build the app and its workspace dependencies.

```sh
bun run build --filter=@repo/swiss-rail
node apps/swiss-rail/dist/swiss-rail.mjs
```

The Node build uses the shared TypeScript config without the local source
paths so the bundle keeps npm imports external. To run it in a separate project,
follow the [installation guide](https://effect-boxes.lloydrichards.dev/guides/using-effect-ui#install-the-terminal-host).
