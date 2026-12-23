#!/bin/sh
# The interactive player in one command: the play server on the JS lab, opened in the default browser.
# Checks node (22 or newer), then runs bin/play.mjs with any options given: --model CODE picks the camera model
# (default OM_EMU_MODEL, else E143; --model list shows them and their firmware), and the play options (for example
# --device evf, --start menu, --idle off). --lens KEY puts a lens on the mount (--lens list shows them; a part of a
# key that only one has will do, as 12-50). The model's firmware is provisioned on first use (host/firmware.mjs: the
# .BIN from fw/ or a download, verified, unpacked). The camera's settings and clock are kept between sessions in
# ~/.om-emu/nvram-<model>.json (--nvram off for a blank camera at each start). Ctrl+C stops it; the session log goes to
# emu/out/play/<model>/<time>/.
#   emu/play.sh [--model CODE|list] [--lens KEY|none|list] [play options]
set -e
here=$(cd "$(dirname "$0")" && pwd)
if ! command -v node >/dev/null 2>&1; then
  echo "play.sh: node is not installed (node 22 or newer is needed)" >&2; exit 1
fi
major=$(node -p 'process.versions.node.split(".")[0]')
if [ "$major" -lt 22 ]; then
  echo "play.sh: node $(node -v) is too old (node 22 or newer is needed)" >&2; exit 1
fi
exec node "$here/bin/play.mjs" "$@"
