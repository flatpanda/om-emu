#!/bin/bash
# Disassemble an MN10300/AM33 slice of a flat descrambled OM code block.
# Usage: mn10300dis.sh <file> <start_off_hex> <len_hex> [vma_base_hex=0x50000000]
# The three numbers are hex, with or without 0x.
set -e
hex() {
  local v=${1#0[xX]}
  [[ $v =~ ^[0-9a-fA-F]+$ ]] || { echo "mn10300dis.sh: not a hex number: '$1'" >&2; exit 2; }
  echo $(( 16#$v ))
}
F=$1; S=$(hex "$2"); L=$(hex "$3"); BASE=$(hex "${4:-0x50000000}")
VMA=$(( BASE + S ))
DIR=$(cd "$(dirname "$0")" && pwd)
TMP=$(mktemp)
trap 'rm -f "$TMP"' EXIT
dd if="$F" bs=1 skip=$S count=$L status=none of="$TMP"
"$DIR/mn10300-objdump" -D -b binary -m mn10300 \
  --adjust-vma=$(printf '0x%x' $VMA) "$TMP"
