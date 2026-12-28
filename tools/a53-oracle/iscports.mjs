// iscports DISFILE...: from `objdump -d` text of 32-bit ARM daemons, list ISC_* calls with the r0/r1 immediates set just
// before.
// A register counts as known only when the last write to it before the call, within 14 lines and on the straight line of
// code to it, is an unconditional mov of an immediate; else it prints as `?`.
import fs from 'node:fs';

const COND = '(?:eq|ne|cs|cc|hs|lo|mi|pl|vs|vc|hi|ls|ge|lt|gt|le|al)?';
const CALL = new RegExp(`^blx?${COND}$`), BRANCH = new RegExp(`^(?:b|bx|bxj)${COND}$|^cbn?z$|^tb[bh]$`), ENDS = /^(?:b|bx|tb[bh]|udf)$/;
const READS = /^(?:str(?!ex)|stl(?!ex)|stm|push|cmp|cmn|tst|teq|nop|pld|pli|dmb|dsb|isb|it[te]*$|mcr|vstr|vstm|vpush|vldr|vldm|vpop)/;
const PAIR = /^(?:[us]mull|[us]mlal|umaal|smlald|smlsld|mrrc)/;
const list = (s) => s.split(',').flatMap((x) => {
  const m = x.trim().match(/^r(\d+)(?:-r(\d+))?$/);
  return m ? Array.from({ length: Number(m[2] ?? m[1]) - Number(m[1]) + 1 }, (_, i) => `r${Number(m[1]) + i}`) : [];
});
// {op, args} of an instruction's line, or null (a function's label, an empty line)
const insn = (line) => {
  const m = line.match(/^\s*[0-9a-f]+:\s+(?:[0-9a-f]{4}(?:[0-9a-f]{4})?\s+(?:[0-9a-f]{4}\s+)?)?([a-z][a-z0-9.]*)\s*([^;@]*)/);
  return m && { op: m[1].replace(/\.[nw]$/, ''), args: m[2].trim() };
};
// an unconditional write of the pc (a return's pop, a jump table's ldr): what follows is reached from elsewhere
const leaves = ({ op, args }) => /^(?:pop|ldm(?:ia|ib|da|db|fd)?|ldr|mov|add)$/.test(op) && /^pc\b|\{[^}]*\bpc\}/.test(args);
// the registers an instruction writes
function writes({ op, args }) {
  const out = [], regs = args.split(',').map((x) => x.trim()), braces = args.match(/\{(.*)\}/);
  const base = args.match(/\[(r\d+)[^\]]*\](?:!|,)/) ?? args.match(/^(r\d+)!/);      // a write-back
  if (base) out.push(base[1]);
  if (/^(?:pop|ldm)/.test(op)) return [...out, ...list(braces?.[1] ?? '')];
  if (READS.test(op) || BRANCH.test(op)) return out;
  if (/^(?:mrc|mrrc)/.test(op)) return [...out, ...regs.slice(2, 4)];
  out.push(regs[0]);
  if (/^ldr(?:ex)?d/.test(op)) out.push(`r${Number(regs[0].slice(1)) + 1}`);
  if (PAIR.test(op) || (op.startsWith('vmov') && /^r\d+$/.test(regs[0]) && /^r\d+$/.test(regs[1]))) out.push(regs[1]);
  return out;
}

for (const f of process.argv.slice(2)) {
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  const res = new Map();
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/bl\s+(?:0x)?[0-9a-f]+ <(ISC_[a-z_]+|OlyISC_[a-z_]+)@plt>/);
    if (!m) continue;
    const regs = {}, seen = new Set();
    for (let k = i - 1; k >= Math.max(0, i - 14); k--) {
      const x = insn(lines[k]);
      if (!x || ENDS.test(x.op) || leaves(x)) break;     // what follows is reached from elsewhere
      if (CALL.test(x.op) || /^(?:svc|swi)/.test(x.op)) break;     // a call leaves r0..r3 unknown
      for (const r of writes(x)) {
        if (seen.has(r)) continue;
        seen.add(r);
        const imm = /^mov[sw]?$/.test(x.op) && x.args.match(/^r\d+,\s*#(-?\d+)$/);
        if (imm) regs[r] = Number(imm[1]);
      }
    }
    const fn = m[1];
    const key = fn.includes('send') ? `${fn}(node ${regs.r0 ?? '?'}, port ${regs.r1 ?? '?'})` : fn.includes('receive') ? `${fn}(port ${regs.r0 ?? '?'})` : `${fn}(r0 ${regs.r0 ?? '?'})`;
    res.set(key, (res.get(key) || 0) + 1);
  }
  console.log(f.split('/').pop(), [...res].map(([k, v]) => `${k} x${v}`).join('; '));
}
