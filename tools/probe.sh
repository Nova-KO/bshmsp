#!/usr/bin/env bash
# Layout probe + screenshot for one page, one audience, one width.
#   tools/probe.sh /services/it-support co 375           -> JSON metrics
#   tools/probe.sh /pricing np 1440 out.png 2400         -> metrics + screenshot
# audience: np | co.  PROBE_MOTION=1 keeps animations on (default forces reduced motion).  Needs the dev server on :4173 (preview "site").
# Uses an isolated Chrome profile and blocks third-party hosts (except fonts), so
# parallel runs and the shared browser pane never interfere.
set -uo pipefail
PAGE="${1:?page path like /pricing}"; AUD="${2:-np}"; W="${3:-375}"; OUT="${4:-}"; H="${5:-2200}"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
BASE="http://localhost:4173/tools/probe"   # clean URL: .html would redirect and drop the query
case "$AUD" in co|business) FOR=business;; *) FOR=nonprofit;; esac
ENC="$(python3 -c 'import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1],safe=""))' "$PAGE")"
URL="$BASE?url=$ENC&w=$W&h=$H&for=$FOR"
PROF="$(mktemp -d)"; TMP="$(mktemp)"; trap 'kill $CPID 2>/dev/null; rm -rf "$PROF" "$TMP"' EXIT
FLAGS=(--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE fonts.googleapis.com, EXCLUDE fonts.gstatic.com"
  --headless=new --disable-gpu --hide-scrollbars --no-first-run --user-data-dir="$PROF"
  ${PROBE_MOTION:+} $([ -z "${PROBE_MOTION:-}" ] && echo --force-prefers-reduced-motion) --window-size=$((W>500?W:500)),$((H+60)) --virtual-time-budget=9000)

"$CHROME" "${FLAGS[@]}" --dump-dom "$URL" >"$TMP" 2>/dev/null & CPID=$!
for _ in $(seq 1 60); do grep -q '</pre>' "$TMP" 2>/dev/null && break; sleep 0.5; done
kill $CPID 2>/dev/null; wait $CPID 2>/dev/null
python3 -c 'import re,sys;m=re.findall(r"<pre id=\"out\">(.*?)</pre>",open(sys.argv[1]).read(),re.S);print(m[-1] if m else "NO-OUTPUT")' "$TMP"

if [ -n "$OUT" ]; then
  rm -f "$OUT"
  "$CHROME" "${FLAGS[@]}" --screenshot="$OUT" "$URL" >/dev/null 2>&1 & CPID=$!
  for _ in $(seq 1 60); do [ -s "$OUT" ] && break; sleep 0.5; done
  sleep 0.5; kill $CPID 2>/dev/null; wait $CPID 2>/dev/null
  [ -s "$OUT" ] && echo "screenshot: $OUT" || echo "screenshot failed"
fi
