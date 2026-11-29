#!/usr/bin/env bash
# Smoke test the new custom-column + preset features end-to-end against the
# running dev server. Uses curl + jq for HTTP. Switches between two users
# to verify per-user isolation.
set -e
USER_DEV=$(curl -s http://localhost:3000/api/users | jq -r '.users[] | select(.role=="DEVELOPER") | .id' | head -1)
USER_HR=$(curl -s http://localhost:3000/api/users | jq -r '.users[] | select(.role=="HR") | .id' | head -1)
echo "DEVELOPER id=$USER_DEV"
echo "HR id=$USER_HR"
echo ""

echo "1) GET /api/columns?module=employees (default registry)"
curl -s "http://localhost:3000/api/columns?module=employees" | jq -r '.columns | length as $n | "  -> \($n) columns"'
echo ""

echo "2) GET /api/preferences?module=employees (default config, has empty customColumns)"
curl -s "http://localhost:3000/api/preferences?module=employees" -H "x-erp-user-id: $USER_DEV" | jq -r '. | "  -> isDefault: \(.isDefault), customColumns: \(.config.customColumns | length), visible: \(.config.visible | length)"'
echo ""

echo "3) PUT /api/preferences?module=employees with customColumns=[annualSalary]"
CUSTOM_BODY=$(cat <<JSON
{
  "customColumns": [{
    "key": "c_annual_salary",
    "label": "Annual Salary",
    "type": "currency",
    "formula": "{{baseSalary}} * 12",
    "defaultWidth": 160,
    "visibleByDefault": true,
    "pinSide": "none",
    "createdAt": 1700000000000
  }],
  "visible": ["employeeCode","fullName","email","department","designation","joinDate","baseSalary","status","c_annual_salary"],
  "order": ["employeeCode","fullName","email","department","designation","joinDate","baseSalary","status","c_annual_salary"]
}
JSON
)
curl -s -X PUT "http://localhost:3000/api/preferences?module=employees" \
  -H "Content-Type: application/json" \
  -H "x-erp-user-id: $USER_DEV" \
  -d "$CUSTOM_BODY" | jq -r '. | "  -> ok, customColumns: \(.config.customColumns | length), visible: \(.config.visible | length)"'
echo ""

echo "4) GET /api/preferences?module=employees (DEVELOPER now has 1 custom column)"
curl -s "http://localhost:3000/api/preferences?module=employees" -H "x-erp-user-id: $USER_DEV" | jq -r '. | "  -> isDefault: \(.isDefault), customColumns: \(.config.customColumns | length), visible: \(.config.visible | length)"'
echo ""

echo "5) GET /api/preferences?module=employees (HR still default — independent of DEVELOPER)"
curl -s "http://localhost:3000/api/preferences?module=employees" -H "x-erp-user-id: $USER_HR" | jq -r '. | "  -> isDefault: \(.isDefault), customColumns: \(.config.customColumns | length)"'
echo ""

echo "6) GET /api/data/employees (DEVELOPER — rows still come back without custom columns; client computes them)"
curl -s "http://localhost:3000/api/data/employees" -H "x-erp-user-id: $USER_DEV" | jq -r '. | "  -> rows: \(.rows | length), sample baseSalary: \(.rows[0].baseSalary)"'
echo ""

echo "7) GET /api/presets?module=employees (DEVELOPER — no presets yet)"
curl -s "http://localhost:3000/api/presets?module=employees" -H "x-erp-user-id: $USER_DEV" | jq -r '. | "  -> presets: \(.presets | length)"'
echo ""

echo "8) PUT /api/presets?module=employees (DEVELOPER — save named view 'My Audit Layout')"
PRESET_BODY=$(cat <<JSON
{
  "name": "My Audit Layout",
  "config": {
    "visible": ["employeeCode","fullName","email","status","c_annual_salary"],
    "order": ["employeeCode","fullName","email","status","c_annual_salary"],
    "widths": {},
    "pinned": {},
    "sortBy": null,
    "filters": {},
    "density": "comfortable",
    "customColumns": [{
      "key": "c_annual_salary",
      "label": "Annual Salary",
      "type": "currency",
      "formula": "{{baseSalary}} * 12",
      "defaultWidth": 160,
      "visibleByDefault": true,
      "pinSide": "none",
      "createdAt": 1700000000000
    }]
  },
  "makeDefault": true
}
JSON
)
curl -s -X PUT "http://localhost:3000/api/presets?module=employees" \
  -H "Content-Type: application/json" \
  -H "x-erp-user-id: $USER_DEV" \
  -d "$PRESET_BODY" | jq -r '. | "  -> ok, preset name: \(.preset.name), isDefault: \(.preset.isDefault)"'
echo ""

echo "9) GET /api/presets?module=employees (DEVELOPER — 1 preset now)"
curl -s "http://localhost:3000/api/presets?module=employees" -H "x-erp-user-id: $USER_DEV" | jq -r '. | "  -> presets: \(.presets | length), name: \(.presets[0].name), isDefault: \(.presets[0].isDefault), customColumns: \(.presets[0].config.customColumns | length)"'
echo ""

echo "10) GET /api/presets?module=employees (HR — independent of DEVELOPER)"
curl -s "http://localhost:3000/api/presets?module=employees" -H "x-erp-user-id: $USER_HR" | jq -r '. | "  -> presets: \(.presets | length)"'
echo ""

echo "11) Reset DEVELOPER preferences"
curl -s -X DELETE "http://localhost:3000/api/preferences?module=employees" -H "x-erp-user-id: $USER_DEV" | jq -r '. | "  -> ok, reset to defaults"'

echo "12) Delete the test preset"
PRES_ID=$(curl -s "http://localhost:3000/api/presets?module=employees" -H "x-erp-user-id: $USER_DEV" | jq -r '.presets[0].id')
curl -s -X DELETE "http://localhost:3000/api/presets?id=$PRES_ID" -H "x-erp-user-id: $USER_DEV" | jq -r '. | "  -> ok, preset deleted"'
echo ""
echo "Smoke test complete."
