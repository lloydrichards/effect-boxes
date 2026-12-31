---
name: package-benchmarks
description: Design or compare Effect Boxes layout, rendering, and interactive terminal benchmarks. Use to evaluate performance claims and regressions.
---

# Compare equivalent work

1. Name the public operation, input dimensions, terminal size, data distribution, and unit. Record the two revisions, runtime version, runner, and command. Keep setup, warmup, and teardown consistent.
2. Verify equivalent output before timing. For layouts, compare dimensions and visible cells. For rendering, specify whether frame resolution, encoding, display, and Effect runtime startup count toward the measurement.
3. Use [the core benchmarks](../../../packages/effect-boxes/benchmarks) and run `bun run --cwd packages/effect-boxes benchmark` for layout changes. Keep small and large cases separate. Include wide text, nested layouts, and many annotations when they affect the changed path.
4. For an interactive replay, feed both programs the same ordered input and resize events. Record time to visible output, bytes written, and dropped frames. Include skipped paints in the report. Distinguish a pending update that can be replaced from an input that must be processed.
5. Repeat both revisions on the same idle host. Reverse the order for small differences. Compare medians and variation across runs. Keep raw samples with the environment and workload. Profile a warmed loop separately if the result needs an explanation.

Report the workload, units, before and after values, and the bounds of the comparison. A simulation with an in-memory display excludes terminal emulator and operating system latency.
