#!/usr/bin/env bash
# Core of the `register-peer` composite action.
set -euo pipefail

action_dir="$(cd "$(dirname "$0")" && pwd)"
REG="${ATLAS_BIN:-$action_dir/../../../bin}/register-atlas"
[ -x "$REG" ] || { echo "::error::register-atlas code not found at $REG"; exit 1; }

# DATA resolves to the CALLING repo's workspace (this step's CWD) — never the action's checkout.
: "${ATLAS_YML:=atlas.yml}"; : "${ATLAS_FPR_FILE:=keys/atlas.fpr}"
[ -f "$ATLAS_YML" ] || { echo "::error::no Atlas identity at '$ATLAS_YML' in the calling repo — add your own atlas.yml; refusing to register another Atlas's identity"; exit 1; }
[ -f "$ATLAS_FPR_FILE" ] || { echo "::error::no signer fingerprint at '$ATLAS_FPR_FILE' — run bin/atlas-bootstrap and commit keys/atlas.fpr"; exit 1; }
[ -n "${PEER_REPO:-}" ] || { echo "::error::peer input required (the peer Atlas to register with) — peering is never self"; exit 1; }
export ATLAS_YML ATLAS_FPR_FILE PEER_REPO

umask 077
if [ -n "${ATLAS_SIGNER_KEY:-}" ]; then
  keyf="$(mktemp)"
  printf '%s\n' "$ATLAS_SIGNER_KEY" > "$keyf"
  trap 'shred -u "$keyf" 2>/dev/null || rm -f "$keyf"' EXIT
  export ATLAS_SIGNER_KEY_FILE="$keyf"
else
  echo "::warning::no signer-key — the peer-registration commit can't be signed; the ownership claim won't verify against $(cat "$ATLAS_FPR_FILE")"
fi

# `pr` prints the entry to paste when GH_TOKEN is blank, or opens the signed PR otherwise.
"$REG" pr
