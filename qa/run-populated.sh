#!/bin/bash
# Builds a THROWAWAY bundle (in /tmp/dist-fx) containing clearly labelled fixture events + statistics, restores the real
# (empty) data files immediately, then runs qa/phase3_populated_tests.py against that bundle on :4174.
# The real src/data/events.ts and statistics.ts are restored by a trap even if the build fails.
set -u
cd "$(dirname "$0")/.."
cp src/data/events.ts /tmp/events.ts.orig; cp src/data/statistics.ts /tmp/statistics.ts.orig
trap 'cp /tmp/events.ts.orig src/data/events.ts; cp /tmp/statistics.ts.orig src/data/statistics.ts' EXIT
cat > src/data/events.ts <<'FX'
import type { ClubEvent } from './types'
// TEMPORARY TEST FIXTURES (QA bundle only, never shipped)
export const events: readonly ClubEvent[] = [
  { id: 'p1', title: 'Fixture Past Workshop', description: 'A past fixture event.', date: '2026-03-10', location: 'Fixture Hall A', image: { src: '/events/fx.jpg', alt: 'Fixture photo' }, status: 'past', registrationUrl: 'https://example.com/should-not-show' },
  { id: 'u2', title: 'Fixture Later Event', description: 'Second upcoming fixture, no image, no registration.', date: '2027-01-20', location: 'Online', status: 'upcoming' },
  { id: 'u1', title: 'Fixture Sooner Event', description: 'First upcoming fixture with image and registration.', date: '2026-12-05', location: 'Fixture Room B12', image: { src: '/events/fx.jpg', alt: 'Fixture poster' }, registrationUrl: 'https://example.com/register', status: 'upcoming' },
]
FX
cat > src/data/statistics.ts <<'FX'
import type { Statistic } from './types'
// TEMPORARY TEST FIXTURES (QA bundle only, never shipped)
export const statistics: readonly Statistic[] = [
  { id: 'members', label: 'Members', value: 42 },
  { id: 'projects', label: 'Projects', value: 12, suffix: '+' },
  { id: 'events', label: 'Events', value: null },
  { id: 'workshops', label: 'Workshops', value: 7 },
]
FX
rm -rf /tmp/dist-fx && npx vite build --outDir /tmp/dist-fx --emptyOutDir || exit 1
cp /tmp/events.ts.orig src/data/events.ts; cp /tmp/statistics.ts.orig src/data/statistics.ts
mkdir -p /tmp/dist-fx/events && python3 - <<'PY'
from PIL import Image
im = Image.new('RGB', (1280, 800), (60, 80, 200)); im.save('/tmp/dist-fx/events/fx.jpg', quality=80)
PY
npx vite preview --outDir /tmp/dist-fx --host 127.0.0.1 --port 4174 & P=$!
trap 'kill $P 2>/dev/null; cp /tmp/events.ts.orig src/data/events.ts; cp /tmp/statistics.ts.orig src/data/statistics.ts' EXIT
sleep 4
python3 -u qa/phase3_populated_tests.py
