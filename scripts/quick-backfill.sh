#!/bin/bash
# Quick backfill - run 10 iterations only

MAX_ITERATIONS=10
WINDOWS_PER_RUN=5

echo "Quick backfill: $MAX_ITERATIONS iterations"
for i in $(seq 1 $MAX_ITERATIONS); do
  echo "=== Iteration $i/$MAX_ITERATIONS ==="
  npm run backfill-loop $WINDOWS_PER_RUN 2>&1 | grep -E "(Processing|windows|records|Incomplete)"
  sleep 2
done

echo
echo "=== Coverage Check ==="
npm run check-db
