// Which blocks of bin/test.mjs a change needs: the record of what each block ran, and the choice made from it
// (bin/test-all.mjs --record and --changed; README "Tests").
//   The record (test/blockcode.json) is made by running every block under V8's own coverage (NODE_V8_COVERAGE, which
// child processes and worker threads inherit) and test/coverhook.cjs. For each file it holds git's id of its content, the
// blocks that read or loaded it and, for a module, the blocks that ran each of its items. No text of a file and nothing
// of the firmware is in it: the text a change is held against comes from git by that id.
//   An item is a part of a module that can change by itself (itemsOf), compared without comments and spacing:
//     fn      a function by its name: at the top level, a class's member, or a named one inside another function (its
//             text is then not part of the outer one's)
//     const   a name declared at the top level, each declarator by itself; class: a class without its members
//     import  one imported or re-exported name; stmt: any other statement of the top level; block: a block of
//             bin/test.mjs; main: the `if (import.meta.url === ...)` at a module's end; body: one body's entry in a
//             table by body (MODELS). A statement that works on the module's own constants alone (CONTROLS.push(...), a
//             loop that fills a table) is a change of these
//   What a change of an item asks for (choose):
//     fn      the blocks that ran it. A new or lost one: those that ran what names it
//     const, class, import   the blocks that ran a function that names it, through other constants and modules too (not
//             those that ran a function in its own text: each load of the module runs what makes a table)
//     stmt    the blocks that loaded the module; main: those that started it; block: that block
//     body    the blocks that ran a function that names the table; past a constant that does (MODEL_INFO), those of them
//             that ran the body
//     ports.mjs' tables are compared row by row: the blocks that ran the body and what names the address or the fact
//     a file read as data, or listed with its directory: the blocks that did so
//     anything but a test or a document: the blocks with a process that a signal ended (SIGKILL), whose code the record
//     has not seen whole (what such a process read it has), and those that said NOT RUN of a part of theirs when
//     the record was made (a body's firmware, another checkout or Chrome not there): the record has nothing of
//     that part. A test such a block loaded asks for it too
// Beside these always: a block the record does not have (new, or failed when it was made), one that asks git about the
// repository, and every block below CHEAP seconds.
//   It is a choice by names and by what ran, not a proof. It can miss: a block that takes another way than on the day
// of the record (time, the machine's load, what emu/out/ held); a name put together at run time (o[a + b]); a module
// that fails while it loads only on some body (test_portgate.mjs, always run, sees the usual cause); an order of
// module loads; the firmware, other checkouts (OM_CADUCEUS), node and Chrome themselves. The whole suite is the gate.
//   node emu/test/changed.mjs --digest DIR INDEX   one block's coverage directory as JSON on stdout (bin/test-all.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO = fileURLToPath(new URL('../../', import.meta.url)).replace(/\/$/, '');
export const RECORD_FILE = new URL('./blockcode.json', import.meta.url);
export const FORMAT = 2, CHEAP = 3;
const NOT_RUN = 'not run';                                      // in the record's `open`, beside 'git' and a count of processes
const PORTS = 'emu/src/fw/ports.mjs', OWN = new Set(['emu/test/blockcode.json', 'emu/test/blocktimes.json']);
const digest = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);

// ---- the source text as tokens
const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'catch', 'with', 'function', 'return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do', 'yield', 'await', 'instanceof', 'super', 'import']);
const REGEX_AFTER = new Set(['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do', 'yield', 'await', 'instanceof']);
const TOKEN = /\s+|\/\/[^\n]*|\/\*[^]*?\*\/|(?<id>#?[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*)|(?<num>\.?\d(?:[eE][+-]\d|[\w.])*)|(?<str>'(?:[^'\\\n]|\\[^])*'|"(?:[^"\\\n]|\\[^])*")|(?<punct>=>|\.\.\.|\?\.(?!\d)|\+\+|--|[-+*%&|^!=<>?~:;,.@/()[\]{}`])/uy;
const REGEX = /\/(?:[^/\\[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/\w*/y;
// {kind, text, at, end, match}: kind id, num, str, re, tpl (a template's text) or p; match: a bracket's other end.
// Throws where the text is not read to its end or a bracket has no other end
export function tokens(src) {
  const out = [], open = [];
  let i = src.startsWith('#!') ? src.indexOf('\n') : 0;
  const push = (kind, at, end) => { out.push({ kind, text: src.slice(at, end), at, end, match: -1 }); };
  const template = (at) => {                          // from a backtick or a `}` to the next `${` or the closing one
    let j = at + 1;
    for (; j < src.length; j++) {
      if (src[j] === '\\') j++;
      else if (src[j] === '`') { push('tpl', at, j + 1); return j + 1; }
      else if (src[j] === '$' && src[j + 1] === '{') { push('tpl', at, j); out.push({ kind: 'p', text: '${', at: j, end: j + 2, match: -1 }); open.push(out.length - 1); return j + 2; }
    }
    throw new Error(`a template without its end at ${at}`);
  };
  while (i < src.length) {
    if (src[i] === '/' && src[i + 1] !== '/' && src[i + 1] !== '*') {
      const p = out.at(-1);
      if (!p || (p.kind === 'p' ? ![')', ']', '}', '++', '--'].includes(p.text) : p.kind === 'id' && REGEX_AFTER.has(p.text))) {
        REGEX.lastIndex = i;
        const m = REGEX.exec(src);
        if (!m) throw new Error(`a regular expression not read at ${i}`);
        push('re', i, i + m[0].length); i += m[0].length;
        continue;
      }
    }
    TOKEN.lastIndex = i;
    const m = TOKEN.exec(src);
    if (!m) throw new Error(`not read at ${i}: ${JSON.stringify(src.slice(i, i + 20))}`);
    const g = m.groups, end = i + m[0].length;
    if (g.punct === '`') { i = template(i); continue; }
    if (g.punct && '([{'.includes(g.punct)) { push('p', i, end); open.push(out.length - 1); }
    else if (g.punct && ')]}'.includes(g.punct)) {
      const o = open.pop(), t = out[o]?.text;
      if (t === undefined || { '(': ')', '[': ']', '{': '}', '${': '}' }[t] !== g.punct) throw new Error(`a ${g.punct} with no other end at ${i}`);
      if (t === '${') { out.push({ kind: 'p', text: '}', at: i, end, match: o }); out[o].match = out.length - 1; i = template(i); continue; }
      push('p', i, end);
      out[o].match = out.length - 1; out.at(-1).match = o;
    } else if (g.id) push('id', i, end);
    else if (g.num) push('num', i, end);
    else if (g.str) push('str', i, end);
    else if (g.punct) push('p', i, end);
    i = end;
  }
  if (open.length) throw new Error(`a ${out[open.at(-1)].text} with no other end at ${out[open.at(-1)].at}`);
  return out;
}

// ---- the items
const numText = (t) => { const s = t.replaceAll('_', ''); return /^0[xX][0-9a-fA-F]+$/.test(s) ? '0x' + s.slice(2).toLowerCase().replace(/^0+(?=.)/, '') : s; };
const WORD = /^[\w$#.-]+$/;
// The items of a module: [{key, kind, name, at, end, hash, words, parent, bound}], in file order; words: the names,
// numbers and one-word strings of its own text; bound: what else a change of it gives a new meaning to
export function itemsOf(src) {
  const T = tokens(src), n = T.length, items = [], keys = new Map();
  const is = (i, text) => i >= 0 && i < n && T[i].kind === 'p' && T[i].text === text;
  const word = (i, text) => i >= 0 && i < n && T[i].kind === 'id' && (text === undefined || T[i].text === text);
  const add = (kind, name, a, b, parent, more = {}) => {            // tokens a..b, both of it
    let key = parent ? `${parent.key}/${name}` : name;
    const k = keys.get(key) ?? 0;
    keys.set(key, k + 1);
    if (k) key += `~${k + 1}`;
    const it = { key, kind, name, a, b, at: T[a].at, end: T[b].end, parent, kids: [], ...more };
    items.push(it); parent?.kids.push(it);
    return it;
  };
  // the named functions inside a..b
  const inner = (a, b, parent) => {
    for (let i = a; i <= b; i++) {
      let s = -1, e = -1, name = null;
      if (word(i, 'function')) {
        const nameAt = is(i + 1, '*') ? i + 2 : i + 1, args = word(nameAt) ? nameAt + 1 : nameAt;
        if (is(args, '(') && is(T[args].match + 1, '{')) {
          s = word(i - 1, 'async') ? i - 1 : i; e = T[T[args].match + 1].match;
          name = word(nameAt) ? T[nameAt].text : null;
        }
      } else if (is(i, '=>') && is(i + 1, '{')) {
        s = is(i - 1, ')') ? T[i - 1].match : i - 1; e = T[i + 1].match;
        if (word(s - 1, 'async')) s--;
      } else if (is(i, '(') && is(T[i].match + 1, '{') && i > a && !(T[i - 1].kind === 'id' && KEYWORDS.has(T[i - 1].text))) {
        let j = i - 1;                                                // a member: name(...) {, 'name'(...) {, [name](...) {
        if (is(j, ']')) { j = T[j].match; name = src.slice(T[j].at, T[i - 1].end); }
        else if (['id', 'str', 'num'].includes(T[j].kind)) name = T[j].text;
        while (is(j - 1, '*') || ((word(j - 1, 'async') || word(j - 1, 'get') || word(j - 1, 'set') || word(j - 1, 'static')) && !is(j - 2, '.'))) {
          if (word(j - 1, 'get') || word(j - 1, 'set')) name = `${T[j - 1].text} ${name}`;
          j--;
        }
        if (name === null || !(is(j - 1, '{') || is(j - 1, ',') || is(j - 1, ';') || is(j - 1, '}'))) { name = null; continue; }
        s = j; e = T[T[i].match + 1].match;
      }
      if (s < 0 || s < a || e > b || (s === a && e === b)) continue;
      if (name === null) {                                            // named by what it is given to
        if (is(s - 1, '=') && word(s - 2)) name = T[s - 2].text;
        else if (is(s - 1, ':') && ['id', 'str'].includes(T[s - 2]?.kind)) name = T[s - 2].text;
        else continue;                                                // no name: part of the outer one
      }
      // (a member's or a function's body is looked through from inside: its own items nest)
      const it = add('fn', name, s, e, parent);
      const from = is(i, '=>') ? i + 1 : is(i, '(') ? i : i + 1;
      inner(from, e, it);
      i = e;
    }
  };
  // a declarator's or a table's end: the next comma of its own level, or `end`
  const comma = (i, end) => { for (; i <= end; i++) { if (T[i].match > i) i = T[i].match; else if (is(i, ',')) return i; } return end + 1; };
  const exported = new Set();
  let i = 0;
  while (i < n) {
    // the statement a..b
    const a = i;
    let b = a;
    for (; b < n; b++) {
      if (T[b].match > b) b = T[b].match;
      if (is(b, ';')) break;
      if (b + 1 >= n) break;
      if (is(b, '}') && src[T[b + 1].at - 1] === '\n' && !['else', 'catch', 'finally', 'while', 'from'].includes(T[b + 1].text) && (T[b + 1].kind !== 'p' || ['(', '[', '{'].includes(T[b + 1].text))) break;
    }
    b = Math.min(b, n - 1);
    i = b + 1;
    if (a === b && is(a, ';')) continue;
    let s = a;
    const exp = word(s, 'export');
    if (exp) { s++; if (word(s, 'default')) s++; }
    const from = [...Array(b - a + 1).keys()].map((k) => a + k).find((k) => word(k, 'from') && T[k + 1]?.kind === 'str');
    if ((word(a, 'import') && !is(a + 1, '(') && !is(a + 1, '.')) || (exp && (is(s, '{') || is(s, '*')))) {
      const source = from !== undefined ? T[from + 1].text.slice(1, -1) : word(a, 'import') && T[a + 1].kind === 'str' ? T[a + 1].text.slice(1, -1) : '';
      const way = exp ? 'export' : 'import', one = (local, imported) => add('import', `${way} ${local}`, a, b, null, { local, imported, source, exp, own: `${way} ${local} ${imported} ${source}` });
      const list = [...Array(b - a + 1).keys()].map((k) => a + k).find((k) => is(k, '{'));
      if (T[a + 1].kind === 'str' || (exp && is(s, '*') && !word(s + 1, 'as'))) { one('*', '*'); continue; }
      if (!exp && word(a + 1) && T[a + 1].text !== 'from') one(T[a + 1].text, 'default');
      for (let k = a; k < (list ?? b); k++) if (is(k, '*') && word(k + 1, 'as')) one(T[k + 2].text, '*');
      if (list !== undefined) for (let k = list + 1, e = T[list].match; k < e; k = comma(k, e - 1) + 1) {
        const other = word(k + 1, 'as') ? T[k + 2].text : T[k].text;
        if (exp) { one(other, T[k].text); if (!source) exported.add(T[k].text); } else one(other, T[k].text);
      }
      continue;
    }
    if (word(s, 'const') || word(s, 'let') || word(s, 'var')) {
      const last = is(b, ';') ? b - 1 : b;
      for (let k = s + 1; k <= last;) {
        const e = comma(k, last) - 1, eq = (() => { let q = k; for (; q <= e; q++) { if (is(q, '=')) return q; if (T[q].match > q) q = T[q].match; } return e + 1; })();
        const names = T.slice(k, eq).filter((t) => t.kind === 'id').map((t) => t.text), name = T[k].kind === 'id' ? T[k].text : names.join(' ') || '{}';
        let v = eq + 1;
        if (word(v, 'async')) v++;
        const arrow = is(v, '(') ? T[v].match + 1 : v + 1;
        const fn = eq < e && (word(v, 'function') ? T[e].match >= 0 && is(e, '}') : is(arrow, '=>') && (!is(arrow + 1, '{') || T[arrow + 1].match === e));
        const table = !fn && is(eq + 1, '{') && T[eq + 1].match === e ? bodies(eq + 1, e) : null;
        const it = add(fn ? 'fn' : 'const', name, k, e, null, { names, exp, top: true });
        if (table) for (const [code, x, y] of table) add('body', code, x, y, it, { code });
        else inner(eq + 1, e, it);
        k = e + 2;
      }
      continue;
    }
    if (word(s, 'function') || (word(s, 'async') && word(s + 1, 'function'))) {
      const f = word(s, 'async') ? s + 1 : s, at = is(f + 1, '*') ? f + 2 : f + 1, name = word(at) ? T[at].text : 'default';
      const it = add('fn', name, a, b, null, { names: [name], exp, top: true });
      inner(at + 1, b, it);
      continue;
    }
    if (word(s, 'class')) {
      const name = word(s + 1) && T[s + 1].text !== 'extends' ? T[s + 1].text : 'default', it = add('class', name, a, b, null, { names: [name], exp, top: true });
      inner(s + 1, b, it);
      continue;
    }
    // `if (take("name")) {` of bin/test.mjs, and a module's part as a program
    const take = word(a, 'if') && is(a + 1, '(') && word(a + 2, 'take') && is(a + 3, '(') && T[a + 4]?.kind === 'str' ? T[a + 4].text.slice(1, -1) : null;
    const main = word(a, 'if') && word(a + 2, 'import') && word(a + 4, 'meta') && word(a + 6, 'url');
    if (take !== null) add('block', `block ${take}`, a, b, null, { block: take });
    else {
      // NAME.push(...), NAME[k] = v, Object.assign(NAME, ...): a change of NAME
      const eq = is(a + 1, '[') ? T[a + 1].match + 1 : a + 3, put = is(a + 1, '.') && is(a + 3, '(') && ['push', 'unshift', 'set', 'add'].includes(T[a + 2].text) && T[a + 3].match >= b - 1;
      const on = word(a, 'Object') && word(a + 2, 'assign') && word(a + 4) ? a + 4 : word(a) && (is(a + 1, '.') || is(a + 1, '[')) && (put || (is(eq, '=') && !word(a, 'process') && !word(a, 'globalThis'))) ? a : -1;
      add(main ? 'main' : 'stmt', main ? 'main' : `stmt ${T[a].kind === 'id' ? T[a].text : ''}`, a, b, null, !main && on >= 0 ? { names: [T[on].text], on: true } : {});
    }
  }
  function bodies(o, c) {
    const rows = [];
    for (let k = o + 1; k < c;) {
      const e = comma(k, c - 1) - 1;
      if (!(['id', 'str'].includes(T[k].kind) && /^['"]?E1\d\d['"]?$/.test(T[k].text) && is(k + 1, ':'))) return null;
      rows.push([T[k].text.replace(/['"]/g, ''), k, e]);
      k = e + 2;
    }
    return rows.length > 1 ? rows : null;
  }
  // each one's own text: a class says nothing of its members, another item names those it holds
  for (const it of items) {
    if (it.own === undefined) {
      const text = [], words = new Set(), kids = new Map(it.kids.map((x) => [x.a, x]));
      for (let k = it.a; k <= it.b; k++) {
        const kid = kids.get(k);
        if (kid) { if (it.kind !== 'class' && kid.kind !== 'body') text.push(`<${kid.name}>`); else if (it.kind === 'class' && IMPLICIT.has(kid.name)) text.push(`<${kid.name}>`); k = kid.b; continue; }
        const t = T[k];
        text.push(t.text);
        if (t.kind === 'id') words.add(t.text);
        else if (t.kind === 'num') words.add(numText(t.text));
        else if (t.kind === 'str') { const w = t.text.slice(1, -1); if (WORD.test(w)) for (const part of [w, ...w.split('.')]) words.add(part); }
      }
      it.own = text.join(' ');
      it.words = words;
    } else it.words = new Set([it.imported]);
    if ((it.top || it.on) && it.names.some((x) => exported.has(x) || items.some((y) => y.top && y.exp && y.names.includes(x)))) it.exp = true;
    it.hash = digest(it.own);
  }
  // a statement that calls no function by its name and takes nothing from another module: what it can change is what it
  // names
  const data = new Set(items.filter((x) => x.top && x.kind !== 'fn').flatMap((x) => x.names)), beyond = new Set([...items.filter((x) => x.kind === 'import' && !x.exp).map((x) => x.local), ...items.filter((x) => x.top && x.kind === 'fn').flatMap((x) => x.names), 'process', 'globalThis', 'console', 'throw']);
  for (const x of items) if (x.kind === 'stmt' && !x.names && ![...x.words].some((w) => beyond.has(w))) {
    const names = [...x.words].filter((w) => data.has(w));
    if (names.length) { x.names = names; x.on = true; x.exp = items.some((y) => y.top && y.exp && y.names.some((n) => names.includes(n))); }
  }
  return items.map(({ own, a, b, kids, ...x }) => x);
}
// a member called without its name: a new one changes the class
const IMPLICIT = new Set(['constructor', 'toString', 'valueOf', 'toJSON', 'then', 'next', 'return']);

// ---- the repository's files. A tree is {files, text(file), id(file)}: git's id of a file's content, its first 16 digits;
// null for a file that is not there. The record's own file is in none, nor the
// blocks' times, which only order them
export function repoFiles(root = REPO) {
  const git = (...a) => gitText(root, 'ls-files', '-z', ...a).split('\0').filter(Boolean);
  return [...new Set([...git(), ...git('--others', '--exclude-standard')])]
    .filter((f) => { try { return fs.statSync(path.join(root, f)).isFile(); } catch { return false; } }).filter((f) => !/^(fw|unpacked)\//.test(f) && !OWN.has(f)).sort();
}
const isModule = (f) => f.endsWith('.mjs');
const blobId = (bytes) => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex').slice(0, 16);
// the files as they are now, each read once
export function workTree(root = REPO) {
  const files = repoFiles(root), bytes = new Map(), read = (f) => { if (!bytes.has(f)) { let b = null; try { b = fs.readFileSync(path.join(root, f)); } catch { /* not there */ } bytes.set(f, b); } return bytes.get(f); };
  const ids = new Map(), texts = new Map(), once = (map, f, of) => { if (!map.has(f)) { const b = read(f); map.set(f, b === null ? null : of(b)); } return map.get(f); };
  return { files, text: (f) => once(texts, f, (b) => b.toString('utf8')), id: (f) => once(ids, f, blobId) };
}
// the tree the record was made of, its texts from git: null for one that is not at hand
export function recordTree(rec, root = REPO) {
  return { files: [...rec.files.keys()], id: (f) => rec.files.get(f)?.id ?? null, text: (f) => blobText(root, rec.files.get(f)?.id) };
}
export function commitTree(ref, root = REPO) {
  const ids = new Map(gitText(root, 'ls-tree', '-r', '-z', ref).split('\0').filter(Boolean).map((l) => /^\d+ (\w+) (\w+)\t([^]*)$/.exec(l)).filter((m) => m[1] === 'blob' && !OWN.has(m[3])).map((m) => [m[3], m[2]]));
  return { files: [...ids.keys()], id: (f) => ids.get(f)?.slice(0, 16) ?? null, text: (f) => blobText(root, ids.get(f)) };
}
const gitText = (root, ...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
const blobText = (root, id) => { try { return id ? gitText(root, 'cat-file', 'blob', id) : null; } catch { return null; } };

// ---- one block's coverage directory: {ran: {file: [item key]}, load, main, read, dir, tree, body, git, lost, procs}
// index: {file: {mod: [[key, at, end]]}} of the files as they are (indexOf)
export function indexOf({ files, text }) {
  const out = {};
  for (const f of files) if (isModule(f)) out[f] = f === PORTS ? [] : itemsOf(text(f)).filter((x) => x.kind !== 'import').map((x) => [x.key, x.at, x.end]);
  return out;
}
export function digestDir(dir, index, root = REPO) {
  const ran = new Map(), load = new Set(), main = new Set(), read = new Set(), trees = new Set(), dirs = new Set(), body = new Set(), procs = [];
  let git = false;
  const covered = new Map(), started = new Map(), files = fs.readdirSync(dir);
  const relOf = (url) => { if (!url.startsWith('file://')) return null; const p = path.relative(root, fileURLToPath(url.replace(/[?#].*$/, ''))); return p in index ? p : null; };
  // the innermost item that holds a place: they are in file order, an outer one before those in it
  const itemAt = (list, at) => { let hit = null; for (const [key, a, b] of list) { if (a > at) break; if (at < b) hit = key; } return hit; };
  for (const f of files.filter((x) => /^coverage-.*\.json$/.test(x))) {
    const m = /^coverage-(\d+)-\d+-(\d+)\.json$/.exec(f), who = `${m[1]}-${m[2]}`;
    covered.set(who, (covered.get(who) ?? 0) + 1);
    let doc;
    try { doc = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { covered.set(who, covered.get(who) - 1); continue; }     // cut short: as if it were not there
    for (const s of doc.result) {
      const rel = relOf(s.url);
      if (rel === null) continue;
      load.add(rel);
      const set = ran.get(rel) ?? new Set();
      ran.set(rel, set);
      for (const fn of s.functions) {
        if (!fn.ranges[0].count || (fn.functionName === '' && fn.ranges[0].startOffset === 0)) continue;
        const key = itemAt(index[rel], fn.ranges[0].startOffset);
        if (key !== null) set.add(key);
      }
    }
  }
  for (const f of files.filter((x) => x.endsWith('.log'))) {
    const [, pid, thread] = /^(\d+)-(\d+)-/.exec(f), who = `${pid}-${thread}`, p = { who };
    started.set(who, (started.get(who) ?? 0) + 1);
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean)) {
      let o;
      try { o = JSON.parse(line); } catch { continue; }
      if (o.start) { p.argv = o.start; p.env = o.env; const rel = o.start[0] && path.relative(root, path.resolve(o.start[0])); if (rel in index) main.add(rel); if (o.env.OM_EMU_MODEL) body.add(o.env.OM_EMU_MODEL); }
      if (o.read) { const m = /^unpacked\/(E\d+)\//.exec(o.read); if (m) body.add(m[1]); else read.add(o.read); }
      if (o.dir) dirs.add(o.dir);
      if (o.tree) trees.add(o.tree);
      if (o.git) git = true;
      if (o.cpu) p.cpu = o.cpu;
    }
    procs.push(p);
  }
  const lost = [...started].filter(([who, k]) => (covered.get(who) ?? 0) < k).map(([who]) => who);
  for (const p of procs) p.seen = !lost.includes(p.who);
  return { ran: Object.fromEntries([...ran].map(([f, s]) => [f, [...s]])), load: [...load], main: [...main], read: [...read], dir: [...dirs], tree: [...trees], body: [...body], git, lost: lost.length, procs };
}

// ---- the record, in memory: {blocks: [name], open: Map(name -> 'git' or the number of processes not seen), body: Map(code -> Set), dirs: Map(dir -> Set),
// files: Map(file -> {id, read, load, main, ran: Map(key -> Set)}), node}; the sets hold block names
export const emptyRecord = () => ({ node: process.version, blocks: [], open: new Map(), body: new Map(), files: new Map(), dirs: new Map() });
const setIn = (map, k) => { if (!map.has(k)) map.set(k, new Set()); return map.get(k); };
// old: the record to keep the other blocks of (null: none). digests: Map(block name -> digestDir's, or null: it failed)
export function makeRecord(names, digests, { files, id }, old = null) {
  const rec = emptyRecord(), known = new Set(files);
  rec.blocks = names.filter((b) => digests.get(b) || (!digests.has(b) && old?.blocks.includes(b)));
  const kept = new Set(rec.blocks.filter((b) => !digests.get(b))), keep = (s) => new Set([...s ?? []].filter((b) => kept.has(b)));
  const kept2 = (to, from) => { for (const [k, s] of from ?? []) { const x = keep(s); if (x.size) to.set(k, x); } return to; };
  for (const f of files) {
    const was = old?.files.get(f);
    rec.files.set(f, { id: id(f), read: keep(was?.read), load: keep(was?.load), main: keep(was?.main), ran: kept2(new Map(), was?.ran) });
  }
  kept2(rec.dirs, old?.dirs); kept2(rec.body, old?.body);
  for (const [b, why] of old?.open ?? []) if (kept.has(b)) rec.open.set(b, why);
  for (const [b, d] of digests) {
    if (!d) continue;
    for (const k of ['load', 'main', 'read']) for (const f of d[k]) rec.files.get(f)?.[k].add(b);
    for (const [f, ks] of Object.entries(d.ran)) if (known.has(f)) for (const k of ks) setIn(rec.files.get(f).ran, k).add(b);
    for (const x of d.dir) setIn(rec.dirs, x).add(b);
    for (const x of d.tree) {
      const under = (g) => x === '.' || g === x || g.startsWith(`${x}/`);
      setIn(rec.dirs, x).add(b);
      for (const g of files) if (under(g)) { rec.files.get(g).read.add(b); for (let q = path.dirname(g); under(q) && q !== '.'; q = path.dirname(q)) setIn(rec.dirs, q).add(b); }
    }
    for (const c of d.body) setIn(rec.body, c).add(b);
    if (d.git) rec.open.set(b, 'git');
    else if (d.not_run) rec.open.set(b, NOT_RUN);
    else if (d.lost) rec.open.set(b, d.lost);
  }
  return rec;
}

// ---- the record as a file: a set of blocks is written once and named by its number; a module's items by the set that
// ran them. A set is the ranges of its blocks' numbers in base 36, 'gap' or 'gap-more': the gap from the last range's
// end, and how many blocks follow the first. Where it is shorter, 'n:' and the ranges in which the set differs from the
// one n before it in the file: most sets are another one and a few blocks (374 KB of ranges in full were 90 KB so)
const BACK = 64, b36 = (n) => n.toString(36);
// marks: a byte for each block, 1 in the set
const rangesOf = (marks) => {
  const parts = [];
  for (let i = 0, end = 0; i < marks.length; i++) {
    if (!marks[i]) continue;
    let j = i; while (marks[j + 1]) j++;
    parts.push(j > i ? `${b36(i - end)}-${b36(j - i)}` : b36(i - end)); i = end = j + 1;
  }
  return parts.join(' ');
};
export function setsText(sets) {
  return sets.map((s, n) => {
    let best = rangesOf(s);
    for (let k = 1; k <= Math.min(BACK, n) && best.length > 4; k++) {
      const o = sets[n - k], x = s.map((v, i) => v ^ o[i]);
      let edges = 0; for (let i = 0; i < x.length && edges < best.length; i++) if (x[i] && !x[i - 1]) edges++;
      if (edges * 2 > best.length) continue;                 // (a range takes two characters at least)
      const t = `${b36(k)}:${rangesOf(x)}`;
      if (t.length < best.length) best = t;
    }
    return best;
  });
}
export function setsOf(texts, size) {
  const sets = [];
  for (const t of texts) {
    const [, back, ranges] = /^(?:([0-9a-z]+):)?(.*)$/.exec(t), s = back ? Uint8Array.from(sets[sets.length - parseInt(back, 36)]) : new Uint8Array(size);
    let at = 0;
    for (const p of ranges.split(' ').filter(Boolean)) { const [gap, more = 0] = p.split('-').map((x) => parseInt(x, 36)); at += gap; for (const end = at + more + 1; at < end; at++) s[at] ^= 1; }
    sets.push(s);
  }
  return sets;
}
export function recordText(rec) {
  const at = new Map(rec.blocks.map((b, i) => [b, i])), sets = [], byText = new Map();
  const ref = (s) => {
    const v = new Uint8Array(rec.blocks.length);
    for (const b of s) if (at.has(b)) v[at.get(b)] = 1;
    const t = rangesOf(v);
    if (!byText.has(t)) { byText.set(t, sets.length); sets.push(v); }
    return byText.get(t);
  };
  ref([]);
  const row = (o) => [...o].map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n'), refs = (m) => row([...m].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, s]) => [k, ref(s)]));
  const files = row([...rec.files].map(([f, e]) => {
    const by = new Map();
    for (const [k, s] of e.ran) { const r = ref(s); if (r) (by.get(r) ?? by.set(r, []).get(r)).push(k); }
    const uses = [ref(e.read), ref(e.load), ref(e.main)];
    return [f, by.size ? [e.id, ...uses, Object.fromEntries(by)] : uses.some(Boolean) ? [e.id, ...uses] : [e.id]];
  })), dirs = refs(rec.dirs), body = refs(rec.body);
  return `{"format": ${FORMAT}, "node": ${JSON.stringify(rec.node)},\n"blocks": [\n${rec.blocks.map((b) => ` ${JSON.stringify(b)}`).join(',\n')}],\n`
    + `"open": {\n${row(rec.open)}},\n"body": {\n${body}},\n"dirs": {\n${dirs}},\n"sets": [\n${setsText(sets).map((s) => ` ${JSON.stringify(s)}`).join(',\n')}],\n"files": {\n${files}}}\n`;
}
export function readRecord(text) {
  const d = JSON.parse(text);
  if (d.format !== FORMAT) throw new Error(`the record's format is ${d.format}, not ${FORMAT}`);
  const sets = setsOf(d.sets, d.blocks.length).map((s) => new Set(d.blocks.filter((_, i) => s[i])));
  const all = (o) => new Map(Object.entries(o).map(([k, i]) => [k, sets[i]]));
  return {
    node: d.node, blocks: d.blocks, open: new Map(Object.entries(d.open)), body: all(d.body), dirs: all(d.dirs),
    files: new Map(Object.entries(d.files).map(([f, [id, read = 0, load = 0, main = 0, by = {}]]) => [f, { id, read: sets[read], load: sets[load], main: sets[main],
      ran: new Map(Object.entries(by).flatMap(([i, ks]) => ks.map((k) => [k, sets[i]]))) }])),
  };
}

// ---- the choice
// The items of a tree's modules, read when asked for: of(file) -> items, or null where the text is not read
function modulesOf(text) {
  const kept = new Map();
  return (f) => {
    if (!kept.has(f)) { const t = text(f); let v = null; if (t !== null) { try { v = itemsOf(t); } catch { v = null; } } kept.set(f, v); }
    return kept.get(f);
  };
}
// the rows of ports.mjs that differ: [body, the name or number that a use of the row holds]
async function portRows(a, b) {
  const load = (t) => import(`data:text/javascript,${encodeURIComponent(t)}`), [x, y] = [await load(a), await load(b)], out = [];
  const bodies = (m) => new Set(['PORTS', 'SAME', 'KEPT', 'FACTS', 'KNOBS'].flatMap((k) => Object.keys(m[k] ?? {})));
  for (const code of new Set([...bodies(x), ...bodies(y)])) {
    const hex = (k) => '0x' + Number(k).toString(16);
    for (const [name, key] of [['PORTS', hex], ['FACTS', String], ['KNOBS', String]]) {
      const p = x[name]?.[code] ?? {}, q = y[name]?.[code] ?? {};
      for (const k of new Set([...Object.keys(p), ...Object.keys(q)])) if (JSON.stringify(p[k]) !== JSON.stringify(q[k])) out.push([code, key(k), k in p]);
    }
    for (const name of ['SAME', 'KEPT']) {
      const p = new Set(x[name]?.[code] ?? []), q = new Set(y[name]?.[code] ?? []);
      for (const v of new Set([...p, ...q])) if (p.has(v) !== q.has(v)) out.push([code, hex(v), p.has(v)]);
    }
  }
  return out;
}
// The blocks a change needs. rec: the record; now: the tree as it is; was: the tree before the change; names: the blocks
// of the suite now; times: test/blocktimes.json. {blocks: Map(name -> why), changed: [file], unread: [file] no block reads,
// never: [item] no block ran}
export async function choose({ rec, now, was, names, times = {} }) {
  const out = new Map(), unread = [], never = [], known = new Set(names);
  const pick = (set, why, only = null) => { let k = 0; for (const b of set ?? []) if (known.has(b) && (!only || only.set.has(b))) { k++; if (!out.has(b)) out.set(b, why); } return k; };
  for (const b of names) {
    if (!rec.blocks.includes(b)) out.set(b, 'not in the record');
    else if (rec.open.get(b) === 'git') out.set(b, 'always: asks git');
    else if ((times[b] ?? CHEAP) < CHEAP) out.set(b, `always: below ${CHEAP} s`);
  }
  const mods = now.files.filter((f) => isModule(f) && f !== PORTS), raw = now.text, of = modulesOf(now.text), before = modulesOf(was.text);
  const ranBy = (f, key) => rec.files.get(f)?.ran.get(key);
  // who loads a module: of a new one, who loads those that name its file
  const loaded = (f) => {
    const s = rec.files.get(f)?.load, base = path.basename(f), u = new Set(s);
    if (!s) for (const g of mods) if (g !== f && raw(g).includes(base)) for (const b of rec.files.get(g)?.load ?? []) u.add(b);
    return u;
  };
  // names to look for, each in one module (file) or everywhere (null: a member's), for the blocks of `only` or for all
  // (null), past a constant for those of `then`
  const work = [], asked = new Set();
  const look = (name, file, only, why, then = only) => { const k = [name, file, only?.id, then?.id].join('\0'); if (!asked.has(k) && !KEYWORDS.has(name)) { asked.add(k); work.push({ name, file, only, why, then }); } };
  // a module's own name for something, and where others take it from the module: under their name for it, or as
  // NAMESPACE.name, by a static import, through another module's export, or in a function by import()
  const taken = new Set(), base = (s) => s.slice(s.lastIndexOf('/') + 1);
  const lookOut = (name, f, exp, only, why, then = only) => {
    look(name, f, only, why, then);
    const k = [name, f, only?.id, then?.id].join('\0');
    if (!exp || taken.has(k)) return;
    taken.add(k);
    for (const g of mods) {
      if (g === f || !raw(g).includes(base(f))) continue;
      const items = of(g) ?? [];
      for (const x of items) {
        if (x.kind !== 'import' || base(x.source) !== base(f)) continue;
        if (x.imported === name) lookOut(x.local, g, x.exp, only, why, then);
        else if (x.imported === '*') lookOut(name, g, x.exp, only, why, then);
      }
      if (/\bimport\(/.test(raw(g))) look(name, g, only, why, then);
    }
  };
  const ranBody = (code) => ({ id: code, set: rec.body.get(code) ?? new Set() });
  // what a changed item asks for beside the blocks that ran it
  const spread = (f, x, only, why) => {
    if (x.kind === 'main') pick(rec.files.get(f)?.main, why, only);
    else if (x.kind === 'block') pick([x.block], why, only);
    else if (x.kind === 'body') lookOut(x.parent.name, f, x.parent.exp, only, why, ranBody(x.name));
    else if ((x.kind === 'stmt' && !x.names) || x.local === '*') pick(loaded(f), why, only);
    else if (x.kind === 'import') lookOut(x.local, f, x.exp, only, why);
    else if (x.top || x.on) for (const n of x.names) lookOut(n, f, x.exp, only, why);
    else look(x.name.replace(/^[gs]et /, ''), null, only, why);
  };
  const changed = [...new Set([...now.files, ...was.files])].filter((f) => was.id(f) !== now.id(f)).sort();
  const code = changed.find((f) => isModule(f) && !f.startsWith('emu/test/'));
  for (const [b, k] of rec.open) {
    const f = code ?? (k === NOT_RUN ? changed.find((g) => rec.files.get(g)?.load.has(b)) : undefined);
    if (f && k !== 'git') pick([b], `${f}, and ${k === NOT_RUN ? 'a part of it did not run for the record' : `${k} process${k > 1 ? 'es' : ''} not seen whole`}`);
  }
  for (const f of changed) {
    const e = rec.files.get(f), gone = now.id(f) === null, fresh = was.id(f) === null, mod = isModule(f);
    let touched = pick(e?.read, `reads ${f}`);
    if (gone || fresh || !e) touched += pick(rec.dirs.get(path.dirname(f)), `lists ${path.dirname(f)}`);
    if (!mod || (e && !e.load.size)) { if (!touched && !fresh) unread.push(f); continue; }
    const old = fresh ? '' : was.text(f);
    if (old === null) { pick(loaded(f), `${f}: its text of before is not in this repository`); continue; }
    if (f === PORTS) {
      if (fresh || gone) { for (const s of rec.body.values()) pick(s, f); continue; }
      const only = new Map();
      for (const [code, name, had] of await portRows(old, raw(f))) {
        if (!only.has(code)) only.set(code, ranBody(code));
        // a row that changed or went is seen by what goes through a table whole too
        for (const n of had ? [name, ...WHOLE_TABLE] : [name]) look(n, null, only.get(code), `${f}: ${code} ${name}`);
      }
      continue;
    }
    const items = gone ? [] : of(f), prior = fresh ? [] : before(f);
    if (items === null || prior === null) { pick(loaded(f), `${f}: not read item by item`); continue; }
    // a new module: whoever takes something from it has changed, but it also does what it does when it is loaded
    if (fresh) { if (items.some((x) => x.kind === 'stmt' && !x.names)) pick(loaded(f), `${f}, new`); continue; }
    const had = new Map(prior.map((x) => [x.key, x])), here = new Map(items.map((x) => [x.key, x]));
    for (const [key, x] of new Map([...had, ...here])) {
      const o = had.get(key), stays = here.has(key), why = `${f}: ${key}${!stays ? ', gone' : o ? '' : ', new'}`;
      if (o && stays && o.hash === x.hash) continue;
      const n = x.kind === 'const' ? 0 : pick(ranBy(f, key), why);
      if (x.kind === 'fn' && o?.kind === 'fn' && stays) { if (!n && e) never.push(why); continue; }
      if (x.kind === 'fn' && x.parent?.kind === 'fn') continue;                            // the outer one has changed too
      if (x.kind === 'import' && !stays) continue;                    // whoever still names it has changed, or fails to load
      if (x.kind === 'class') for (const [k, s] of e?.ran ?? []) if (k.startsWith(`${key}/`)) pick(s, why);
      spread(f, x, null, why);
      if (o && stays) spread(f, o, null, why);
    }
  }
  // who names it: a function's blocks; a constant's own users, an importer's name for it, and so on
  while (work.length && names.some((b) => !out.has(b))) {
    const { name, file, only, why, then } = work.pop(), hex = name.startsWith('0x') ? name.slice(2) : null;
    for (const f of file ? [file] : mods) {
      if (!(hex ? raw(f).toLowerCase().includes(hex) : raw(f).includes(name))) continue;
      const items = of(f);
      if (items === null) { pick(loaded(f), why, only); continue; }
      for (const x of items) {
        if (!x.words.has(name)) continue;
        if (x.kind === 'fn' || x.kind === 'class') pick(ranBy(f, x.key), why, only);
        if (x.kind === 'import') { if (x.exp && x.source === '') lookOut(x.local, f, true, only, why, then); } else if (x.kind !== 'fn') spread(f, x, then, why);
      }
    }
  }
  return { blocks: out, changed, unread, never };
}
const WHOLE_TABLE = ['placeOf', 'seenAddresses', 'refuseUnmapped'];
// The choice of bin/test-all.mjs --changed [BASE]. Without BASE: everything that differs from the record's tree. With
// it, what differs from that commit, whose suite is taken to have passed; a block that a change between the record and
// BASE concerns has a stale record, so it is taken whenever it loads, reads or lists a file that differs from BASE
export async function changedBlocks({ base = null, names, times, root = REPO, rec = readRecord(fs.readFileSync(RECORD_FILE, 'utf8')) }) {
  const all = { rec, now: workTree(root), names, times };
  const since = await choose({ ...all, was: recordTree(rec, root) });
  if (base === null) return since;
  const r = await choose({ ...all, was: commitTree(base, root) });
  for (const f of r.changed) {
    const e = rec.files.get(f), why = `${f}, and its record is older than ${base}`;
    const users = e ? [e.read, e.load] : [rec.dirs.get(path.dirname(f)), isModule(f) ? new Set(names) : null];
    for (const s of users) for (const b of s ?? []) if (since.blocks.has(b) && !r.blocks.has(b)) r.blocks.set(b, why);
  }
  return r;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [how, dir, index] = process.argv.slice(2);
  if (how !== '--digest' || !index) { console.error('usage: node emu/test/changed.mjs --digest DIR INDEX'); process.exit(2); }
  fs.writeFileSync(1, JSON.stringify(digestDir(dir, JSON.parse(fs.readFileSync(index, 'utf8')))));
}
