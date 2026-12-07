const config = Bun.file(new URL("../.changeset/config.json", import.meta.url));
const original = await config.text();
const settings = await config.json();

// Keep Storybook in the version PR and omit it from automatic npm publishing.
settings.ignore.push("@effect-boxes/storybook");
try {
  await config.write(JSON.stringify(settings));
  const publish = Bun.spawn(["bunx", "--no-install", "changeset", "publish"], {
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
  });
  process.exitCode = await publish.exited;
} finally {
  await config.write(original);
}
