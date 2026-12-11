#!/bin/sh
# Install Fahh Familiar (the Fahh coding agent as a chat in VS Code and VS Code-like editors).
#   curl -fsSL https://arnav1771.github.io/fahh-familiar/install.sh | sh
# It installs the extension into every editor it finds (code, code-insiders, codium, cursor, windsurf).
# Fahh Familiar runs the fahh-agent program from Fahh Editor 0.8.8 or newer. Add --with-agent to install that too.
set -eu

BASE="${FAHH_EXT_BASE:-https://fahhide.duckdns.org/vscode}"
say() { printf '%s\n' "$*"; }
die() { printf 'fahh-familiar install: %s\n' "$*" >&2; exit 1; }
command -v curl >/dev/null 2>&1 || die "curl is required"

WITH_AGENT=0
for a in "$@"; do [ "$a" = "--with-agent" ] && WITH_AGENT=1; done

META=$(curl -fsSL "$BASE/latest.json") || die "could not read $BASE/latest.json"
URL=$(printf '%s' "$META" | sed -n 's/.*"url": *"\([^"]*\)".*/\1/p' | head -1)
VERSION=$(printf '%s' "$META" | sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' | head -1)
[ -n "$URL" ] || die "the update file has no download address"
HOST=$(printf '%s' "$BASE" | sed -n 's#^https://\([^/]*\).*#\1#p')
case "$URL" in "https://$HOST/"*.vsix) ;; *) die "refusing a download address that is not an https .vsix on $HOST";; esac
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
VSIX="$TMP/$(basename "$URL")"
say "Downloading Fahh Familiar $VERSION ..."
curl -fsSL -o "$VSIX" "$URL" || die "download failed"

DONE=0
for cli in code code-insiders codium vscodium cursor windsurf; do
  if command -v "$cli" >/dev/null 2>&1; then
    if OUT=$("$cli" --install-extension "$VSIX" --force 2>&1); then
      say "Installed in $cli"; DONE=$((DONE + 1))
    else
      say "Could not install in $cli: $(printf '%s' "$OUT" | tail -1)"
    fi
  fi
done
if [ "$DONE" -eq 0 ]; then
  KEEP="$HOME/fahh-local-chat.vsix"; cp "$VSIX" "$KEEP"
  say "No editor command found on PATH. The file is saved at $KEEP."
  say "In your editor: Extensions, the ... menu, Install from VSIX."
fi

if ! command -v fahh-agent >/dev/null 2>&1 && ! command -v fahh >/dev/null 2>&1; then
  if [ "$WITH_AGENT" -eq 1 ]; then
    say "Installing Fahh Editor (the agent) ..."
    curl -fsSL https://arnav1771.github.io/fahh-agent/install.sh | sh
  else
    say ""
    say "Fahh Familiar needs Fahh Editor 0.8.8 or newer (it runs fahh-agent). Install it with:"
    say "  curl -fsSL https://arnav1771.github.io/fahh-agent/install.sh | sh"
    say "or run this script again with --with-agent."
  fi
fi
say "Restart your editor, then open Fahh Familiar from the activity bar."
