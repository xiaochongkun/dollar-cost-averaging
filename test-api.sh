#!/bin/bash

echo "Testing API endpoints for all tickers..."
echo

for ticker in "SPY" "BTC-USD" "ETH-USD" "QQQ" "GLD" "BND"; do
  echo "=== Testing $ticker ==="
  result=$(curl -s "http://localhost:3002/dollar-cost-averaging/api/prices?ticker=${ticker}&start=2025-01-01&end=2025-12-25")
  echo "$result" | python3 -m json.tool | head -30
  echo
done
