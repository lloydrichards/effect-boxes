import { Boxes, BoxesHost } from "@effect-boxes/ui";
import { Option, Schema, Stream } from "effect";
import { Subscription, UiSchema } from "effect/ui";
import { Ansi, Box } from "effect-boxes";
import { Place } from "effect-boxes/Layout";

export type Row = typeof Row.Type;

/** Treat log fields as one line of data before measuring them for layout. */
const singleLine = (value: string): string => value.replace(/\p{Cc}+/gu, " ");

interface Options {
  readonly events: Stream.Stream<Row>;
  readonly title: string;
  readonly height: number;
}

const Row = Schema.Tuple([
  Schema.String,
  Schema.Literal("INFO"),
  Schema.String,
]);
const Msg = UiSchema.TaggedEnum({
  Row: { entry: Row },
  Key: { name: Schema.String },
  Resize: { previousHeight: Schema.Finite },
});
const Events = UiSchema.TaggedEnum({ Submitted: { count: Schema.Finite } });

const renderRow = ([time, level, message]: Row) =>
  Box.hsep(
    [
      Box.text(singleLine(time)).pipe(Box.annotate(Ansi.dim)),
      ...["●", level.padEnd(5), singleLine(message)].map((s) =>
        Box.text(s).pipe(Box.annotate(Ansi.cyan))
      ),
    ],
    1,
    Box.top
  );

// The two benchmark viewers accept the same INFO rows and submit on Enter.
export const LogViewer = ({ title, height, events }: Options) => {
  const List = Boxes.component({
    name: "LogList",
    props: Schema.Struct({ width: Schema.Finite, height: Schema.Finite }),
    model: Schema.Struct({ rows: Schema.Array(Row), offset: Schema.Finite }),
    message: Msg,
    events: Events,
  }).make({
    init: () => ({ rows: [], offset: 0 }),
    subscriptions: () => [
      Subscription.make(
        "rows",
        events.pipe(Stream.map((entry) => Msg.Row({ entry })))
      ),
    ],
    onPropsChange: (_, previous) =>
      Msg.Resize({ previousHeight: previous.height }),
    update: {
      Row: ($, { entry }) => {
        const { rows, offset } = $.model;
        const atEnd = offset >= rows.length - $.props.height;
        return {
          rows: [...rows, entry],
          offset: atEnd
            ? Math.max(0, rows.length + 1 - $.props.height)
            : offset,
        };
      },
      Resize: ($, { previousHeight }) => {
        const { rows, offset } = $.model;
        const max = Math.max(0, rows.length - $.props.height);
        return $.evolve({
          offset:
            offset >= rows.length - previousHeight
              ? max
              : Math.min(offset, max),
        });
      },
      Key: ($, { name }) => {
        const { rows, offset } = $.model;
        switch (name) {
          case "up":
            return $.evolve({ offset: Math.max(0, offset - 1) });
          case "down":
            return $.evolve({
              offset: Math.min(
                Math.max(0, rows.length - $.props.height),
                offset + 1
              ),
            });
          case "enter":
          case "return":
            return $.emit(Events.Submitted({ count: rows.length }));
          default:
            return $.model;
        }
      },
    },
    view: (h, { rows, offset }) => {
      const { width, height } = h.props;
      const column = h.column.on("key", ({ key }) =>
        Msg.Key({ name: key.name })
      );
      if (width < 8 || height === 0) {
        return column.children("Resize to view logs");
      }
      const slice = rows.slice(offset, offset + height);
      const lines = slice.length
        ? Box.vcat(slice.map(renderRow), Box.left)
        : Box.text("Waiting for log data...").pipe(Box.annotate(Ansi.dim));
      const range = `[${rows.length ? offset + 1 : 0}–${offset + slice.length} / ${rows.length}]`;
      return column.children(
        h.row.children(
          h.box.value(Box.text(title).pipe(Box.annotate(Ansi.bold))),
          " ",
          h.box.value(Box.text(range).pipe(Box.annotate(Ansi.dim)))
        ),
        h.box.value(
          Place.make(lines, { width: Math.max(0, width - 4), height }).pipe(
            Box.pad(0, 1),
            Box.border("rounded")
          )
        ),
        h.box.value(
          Box.text("↑/↓ scroll · enter exit").pipe(Box.annotate(Ansi.dim))
        )
      );
    },
  });
  return BoxesHost.run(
    List,
    ({ columns, rows }) => ({
      width: Math.max(0, columns - 1),
      height: Math.max(0, Math.min(height, rows - 4)),
    }),
    ({ count }) => Option.some(count)
  );
};
