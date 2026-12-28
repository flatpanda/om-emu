// What a process must do however it ends: a child it started in a process group of its own (detached) gets neither the
// terminal's Ctrl-C nor a signal sent to the parent, and node ends on SIGINT, SIGTERM and SIGHUP without 'exit' unless
// they are handled.
//   const off = atEnd(fn)   fn() (synchronous) at the process's exit, also by one of those signals (exit code 128 + its
//                           number); off() takes it back
const SIGNALS = [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]];
export function atEnd(fn) {
  const on = SIGNALS.map(([sig, code]) => [sig, () => process.exit(code)]);
  process.on('exit', fn);
  for (const [sig, f] of on) process.on(sig, f);
  return () => {
    process.off('exit', fn);
    for (const [sig, f] of on) process.off(sig, f);
  };
}
