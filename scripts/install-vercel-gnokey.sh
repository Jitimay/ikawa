#!/usr/bin/env bash
set -euo pipefail

if [[ ${IKAWA_MODE:-local} != testnet ]]; then
  exit 0
fi

mkdir -p .ikawa-bin
curl --fail --silent --show-error --location --retry 3 \
  https://github.com/gnolang/gno/releases/download/v1.8.1/gnokey_linux_amd64 \
  --output .ikawa-bin/gnokey
printf '%s  %s\n' '196938766ca6123404c415a40537cce455af0715c8b54f15445866ea95e035f6' '.ikawa-bin/gnokey' | sha256sum --check
chmod 755 .ikawa-bin/gnokey
