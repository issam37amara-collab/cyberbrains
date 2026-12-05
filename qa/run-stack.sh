#!/bin/bash
# Runs a browser test file against the REAL stack: vite preview (proxies /api) -> real Express backend -> qa/fake-telegram.mjs.
# NOTHING is ever sent to the real Telegram: the backend is pointed at the local fake via TELEGRAM_API_BASE_URL.
#   usage:  qa/run-stack.sh qa/phase3_tests.py            (builds first; SKIP_BUILD=1 to reuse dist/)
#           SECTIONS=form qa/run-stack.sh qa/phase3_tests.py
# needs: Python 3 with `pip install playwright pillow` and a Chromium (`playwright install chromium`)
set -u
cd "$(dirname "$0")/.."
TEST="${1:?usage: qa/run-stack.sh <python test file>}"
[ -z "${SKIP_BUILD:-}" ] && npm run build
node qa/fake-telegram.mjs 3999 & T=$!
( cd server && exec env TELEGRAM_BOT_TOKEN=123456:E2E-FAKE-TOKEN TELEGRAM_ADMIN_CHAT_ID=424242 \
    TELEGRAM_API_BASE_URL=http://127.0.0.1:3999 FRONTEND_ORIGIN=http://localhost:4173 RATE_LIMIT_MAX="${RATE_LIMIT_MAX:-1000}" PORT=3001 node src/index.js ) & A=$!
npm run preview -- --host 127.0.0.1 --port 4173 & P=$!
trap 'kill $T $A $P 2>/dev/null' EXIT
sleep 5
python3 -u "$TEST"
