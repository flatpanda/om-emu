// The process table the checks look for their children's survivors in, on any POSIX host (ps, as on Linux and macOS).
import { execFileSync } from 'node:child_process';

// [{pid, state, args}] of every process, from one ps call
function processes() {
  const out = execFileSync('ps', ['-A', '-o', 'pid=,stat=,args='], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const rows = [];
  for (const line of out.split('\n')) {
    const m = /^\s*(\d+)\s+(\S+)\s?(.*)$/.exec(line);
    if (m) rows.push({ pid: Number(m[1]), state: m[2], args: m[3] });
  }
  return rows;
}
const zombie = (p) => p.state.startsWith('Z');
// the live processes whose command line names text
export function naming(text) { return processes().filter((p) => !zombie(p) && p.args.includes(text)).map((p) => p.pid); }
