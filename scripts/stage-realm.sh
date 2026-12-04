#!/usr/bin/env bash
set -euo pipefail
if [[ $# != 3 || ! $1 =~ ^g1[a-z0-9]{38}$ || ! $2 =~ ^gno\.land/r/[a-z0-9_]+/[a-z0-9_/]+$ ]]; then
  echo "Usage: $0 PUBLISHER_ADDRESS REALM_PATH NEW_DIRECTORY" >&2
  exit 2
fi
mkdir "$3"
sed "s/^const publisher = \"\"$/const publisher = \"$1\"/" realm/ledger/ledger.gno > "$3/ledger.gno"
printf 'module = "%s"\ngno = "0.9"\n' "$2" > "$3/gnomod.toml"
