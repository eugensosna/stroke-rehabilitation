#!/bin/sh
set -e

# Runtime env var substitution for Vite build output.
# At build time, placeholders like __VITE_ARK_SERVER__ are baked into the JS
# bundle (one ARG per var in the Dockerfile). At container startup each
# placeholder is replaced with the matching VITE_* env var, so one image can
# serve multiple environments. Iterating over the environment means a new
# VITE_* var only needs its ARG in the Dockerfile — no matching line here.

JS_DIR="/usr/share/nginx/html/assets"

for name in $(printenv | sed -n 's/^\(VITE_[A-Za-z0-9_]*\)=.*/\1/p'); do
  value=$(printenv "$name")
  # Skip empties so an unset var leaves its __VITE_*__ placeholder in place;
  # the app treats a leftover placeholder as "unset" (see fromRuntimeEnv).
  [ -n "$value" ] || continue
  escaped_value=$(printf '%s' "$value" | sed 's/[&|\\]/\\&/g')
  find "$JS_DIR" -name '*.js' -exec grep "${name}" {} \; -print -quit | grep -q . && echo "Replacing __${name}__ with ${escaped_value}" || echo "No placeholder for __${name}__ found in JS files"
  find "$JS_DIR" -name '*.js' -exec sed -i "s|__${name}__|${escaped_value}|g" {} +
done

# Fill the CSP placeholders in the nginx security headers with the origins known only at runtime:
# the backend (API + WebSocket) and the optional consent-gated tracker scripts.
HEADERS_CONF="/etc/nginx/snippets/security-headers.conf"
origin_of() { printf '%s' "$1" | sed -nE 's#^(https?://[^/]+).*#\1#p'; }
csp_connect=""
csp_script=""
api_origin=$(origin_of "${VITE_API_BASE_URL:-}")
if [ -n "$api_origin" ]; then
  ws_origin=$(printf '%s' "$api_origin" | sed -E 's#^http#ws#')
  csp_connect="$api_origin $ws_origin"
fi
for tracker in "${VITE_ANALYTICS_SCRIPT_URL:-}" "${VITE_MARKETING_SCRIPT_URL:-}"; do
  tracker_origin=$(origin_of "$tracker")
  [ -n "$tracker_origin" ] || continue
  csp_script="$csp_script $tracker_origin"
  csp_connect="$csp_connect $tracker_origin"
done
if [ -f "$HEADERS_CONF" ]; then
  sed -i -e "s|__CSP_CONNECT_EXTRA__|${csp_connect}|" -e "s|__CSP_SCRIPT_EXTRA__|${csp_script}|" "$HEADERS_CONF"
  echo "CSP extra connect-src: '${csp_connect}', script-src: '${csp_script}'"
fi

echo "Starting server with the following environment variables:"
# printenv | grep '^VITE_'

echo "Starting server command: $@"

exec "$@"