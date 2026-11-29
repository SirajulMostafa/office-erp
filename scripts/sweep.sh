#!/usr/bin/env bash
# Sweep across all 110 modules — hit /api/columns and /api/data for each, and
# verify the response shape. Then hit /api/presets for each (should be empty).
set -e
USER_DEV=$(curl -s http://localhost:3000/api/users | jq -r '.users[] | select(.role=="SUPER_ADMIN") | .id' | head -1)
MODULES=$(curl -s http://localhost:3000/api/modules | jq -r '.modules[].key')
ERR=0; OK=0
declare -A DOMAIN_COUNT
for K in $MODULES; do
  D=$(curl -s "http://localhost:3000/api/columns?module=$K" -H "x-erp-user-id: $USER_DEV" | jq -r '.columns | length')
  R=$(curl -s "http://localhost:3000/api/data/$K" -H "x-erp-user-id: $USER_DEV" | jq -r '.rows | length')
  P=$(curl -s "http://localhost:3000/api/presets?module=$K" -H "x-erp-user-id: $USER_DEV" | jq -r '.presets | length')
  if [[ "$D" -gt 0 && "$R" -gt 0 ]]; then OK=$((OK+1)); else ERR=$((ERR+1)); echo "FAIL $K: cols=$D rows=$R presets=$P"; fi
done
echo ""
echo "Sweep: $OK modules OK, $ERR errors out of 110"
