// An Origin Private File System in memory, for the node tests of web/opfs.mjs (test_web.mjs, and test/workershim.mjs
// when its env names one): directories and files with the calls web/opfs.mjs makes (getDirectoryHandle,
// getFileHandle, removeEntry, keys, createSyncAccessHandle, getFile), a missing entry a NotFoundError as a browser's,
// and a directory with entries removed only with recursive (InvalidModificationError without it, as the File System
// standard has it).
// installFakeOpfs(root) puts navigator.storage.getDirectory, navigator.locks (request, exclusive, with a signal: a
// FakeLocks, so two installs share one when it is passed) and FileSystemFileHandle on globalThis and returns a
// function that puts back what was there; root null: an OPFS that does not open, getDirectory rejecting as in a private
// window of Firefox (X, Firefox 158).
class NotFound extends Error { get name() { return 'NotFoundError'; } }

class NotEmpty extends Error { get name() { return 'InvalidModificationError'; } }

class Refused extends Error { get name() { return 'SecurityError'; } }

// A Blob or File whose bytes, and whose slices' bytes, FileReaderSync below reads (node has the first two alone; web/
// learning.mjs reads with it)
export function syncBlob(blob, bytes) {
  const slice = blob.slice;
  return Object.assign(blob, { bytes, slice: (a = 0, b = bytes.length, type) => syncBlob(slice.call(blob, a, b, type), bytes.subarray(a, b)) });
}
globalThis.FileReaderSync ??= class { readAsArrayBuffer(b) { if (b.gone) throw Object.assign(new Error('gone'), { name: 'NotFoundError' }); return b.bytes.slice().buffer; } };

export class FakeFile {
  constructor(bytes = new Uint8Array(0)) { this.bytes = bytes; }
  async createSyncAccessHandle() {
    const f = this;
    return {
      truncate(n) { f.bytes = f.bytes.slice(0, n); },
      write(b, { at = 0 } = {}) { const out = new Uint8Array(Math.max(f.bytes.length, at + b.length)); out.set(f.bytes); out.set(b, at); f.bytes = out; return b.length; },
      flush() {}, close() {},
    };
  }
  async getFile() { return syncBlob(new Blob([this.bytes]), this.bytes); }
}

export class FakeDir {
  constructor() { this.entries = new Map(); }
  _get(name, create, Kind) {
    let e = this.entries.get(name);
    if (e === undefined) {
      if (!create) throw new NotFound(`${name}: not found`);
      this.entries.set(name, e = new Kind());
    }
    if (!(e instanceof Kind)) throw new TypeError(`${name}: not a ${Kind.name}`);
    return e;
  }
  async getDirectoryHandle(name, { create = false } = {}) { return this._get(name, create, FakeDir); }
  async getFileHandle(name, { create = false } = {}) { return this._get(name, create, FakeFile); }
  async removeEntry(name, { recursive = false } = {}) {
    const e = this.entries.get(name);
    if (e === undefined) throw new NotFound(`${name}: not found`);
    if (e instanceof FakeDir && e.entries.size && !recursive) throw new NotEmpty(`${name}: a directory with entries, removed without recursive`);
    this.entries.delete(name);
  }
  async *keys() { yield* [...this.entries.keys()]; }
  // test helpers: {'dir/file': text} in, and the same out
  seed(files) {
    for (const [p, text] of Object.entries(files)) {
      const [d, f] = p.split('/');
      const dir = this.entries.get(d) ?? new FakeDir();
      this.entries.set(d, dir);
      dir.entries.set(f, new FakeFile(new TextEncoder().encode(text)));
    }
    return this;
  }
  dump() {
    const out = {};
    for (const [d, dir] of this.entries) for (const [f, file] of dir.entries ?? []) out[`${d}/${f}`] = new TextDecoder().decode(file.bytes);
    return out;
  }
}

export class FakeLocks {
  constructor() { this.held = new Map(); }
  async request(name, { signal = null } = {}, fn) {
    while (this.held.has(name)) await Promise.race([this.held.get(name), new Promise((_, no) => { signal?.addEventListener('abort', () => no(signal.reason)); })]);
    const run = Promise.resolve().then(fn).finally(() => this.held.delete(name));
    this.held.set(name, run.catch(() => {}));
    return run;
  }
}

export function installFakeOpfs(root = new FakeDir(), locks = new FakeLocks()) {
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), fh = Object.getOwnPropertyDescriptor(globalThis, 'FileSystemFileHandle');
  Object.defineProperty(globalThis, 'navigator', { value: { storage: { getDirectory: async () => { if (root === null) throw new Refused('Security error when calling GetDirectory'); return root; } }, locks }, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'FileSystemFileHandle', { value: FakeFile, configurable: true, writable: true });
  return () => {
    for (const [k, d] of [['navigator', nav], ['FileSystemFileHandle', fh]]) {
      if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k];
    }
  };
}
