#!/usr/bin/env bash
set -euo pipefail

echo "==> 1/4 Type-checking..."
npm run lint

echo "==> 2/4 Running Vitest unit, fallback, and timing-budget tests..."
npm test

echo "==> 3/4 Building production bundle..."
npm run build

echo "==> 4/4 Starting production preview on http://localhost:4173 ..."
npm run preview -- --host 0.0.0.0 --port 4173
