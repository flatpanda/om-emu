// The URL of the script this process was started with, as that module's own import.meta.url gives it: node loads the
// main module from its real path and leaves process.argv[1] as typed, so a path through a symbolic link compared as it
// is never matches, and the tool would do nothing and exit 0. '' where there is no script (node -e, a worker's own
// text). A tool that is also imported starts with
//   if (import.meta.url === mainUrl()) ...
// Node-only (host/).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export function mainUrl(script = process.argv[1]) {
  try { return script ? pathToFileURL(fs.realpathSync(script)).href : ''; } catch { return ''; }
}
