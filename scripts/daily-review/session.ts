import { createInterface } from "node:readline";

const indent = (text: string) => text.replace(/^/gm, "    ");

/** @internal */
export function sessionEntry(event: unknown, directory: string): string {
  if (!event || typeof event !== "object" || !("type" in event)) return "";
  if (event.type === "thread.started" && "thread_id" in event) {
    const id = event.thread_id;
    if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id)) return "";
    const path = directory.replaceAll("'", "'\\''");
    return [
      "# Codex review session",
      "",
      "Resume in the home-lab terminal with read-only access to the saved run files.",
      "",
      `    codex resume --sandbox read-only --cd '${path}' ${id}`,
      "",
      "## Activity",
      "",
    ].join("\n");
  }
  if (event.type !== "item.completed" || !("item" in event)) return "";
  const item = event.item;
  if (!item || typeof item !== "object" || !("type" in item)) return "";
  if (
    item.type === "agent_message" &&
    "text" in item &&
    typeof item.text === "string"
  ) {
    return `${item.text}\n`;
  }
  if (
    item.type === "command_execution" &&
    "command" in item &&
    typeof item.command === "string"
  ) {
    const exit =
      "exit_code" in item && typeof item.exit_code === "number"
        ? ` · exit ${item.exit_code}`
        : "";
    return `**Command${exit}**\n\n${indent(item.command)}\n`;
  }
  return "";
}

if (import.meta.main) {
  const directory = process.argv[2];
  if (!directory) throw new Error("Missing run directory");
  const lines = createInterface({ input: process.stdin });
  for await (const line of lines) {
    if (!line.trim()) continue;
    const entry = sessionEntry(JSON.parse(line), directory);
    if (entry) console.log(entry);
  }
}
