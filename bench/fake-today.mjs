// Preloaded by the benchmark's `plancia` shim (run.ts): the clock starts at BENCH_TODAY, so "due in 7 days"
// and "overdue" are counted from the benchmark's day, as the agent is told, and not from the real one.
const Real = Date;
const start = Real.now();
const fixed = Real.parse(`${process.env.BENCH_TODAY}T09:00:00Z`);
const now = () => fixed + (Real.now() - start);
globalThis.Date = class extends Real {
  constructor(...args) {
    if (args.length === 0) super(now());
    else super(...args);
  }
  static now() {
    return now();
  }
};
