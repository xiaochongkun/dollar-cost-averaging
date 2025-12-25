#!/bin/bash
# Complete historical backfill script
# Runs backfill-loop until all tickers are completed or max iterations reached

MAX_ITERATIONS=20  # Safety limit
WINDOWS_PER_RUN=5
iteration=0

echo "========================================================================"
echo "COMPLETE HISTORICAL BACKFILL"
echo "========================================================================"
echo "Max iterations: $MAX_ITERATIONS"
echo "Windows per run: $WINDOWS_PER_RUN"
echo "Started at: $(date -Iseconds)"
echo

while [ $iteration -lt $MAX_ITERATIONS ]; do
  iteration=$((iteration + 1))
  echo "--------------------------------------------------------------------"
  echo "Iteration $iteration / $MAX_ITERATIONS"
  echo "--------------------------------------------------------------------"

  # Run backfill-loop
  npm run backfill-loop $WINDOWS_PER_RUN

  # Check if all tickers are completed
  # Count incomplete tickers (those with backfill_cursor not null)
  incomplete=$(node -e "
    const db = require('better-sqlite3')('./data/prices.sqlite', { readonly: true });
    const states = db.prepare('SELECT COUNT(*) as count FROM ingest_state WHERE backfill_cursor IS NOT NULL').get();
    console.log(states.count);
    db.close();
  " 2>/dev/null)

  echo
  echo "Incomplete tickers remaining: $incomplete"

  if [ "$incomplete" -eq 0 ]; then
    echo
    echo "✓ All tickers completed!"
    break
  fi

  echo "Waiting 3 seconds before next iteration..."
  sleep 3
  echo
done

echo
echo "========================================================================"
echo "BACKFILL COMPLETE"
echo "========================================================================"
echo "Iterations run: $iteration"
echo "Completed at: $(date -Iseconds)"
echo
echo "Running final coverage check..."
npm run check-db
