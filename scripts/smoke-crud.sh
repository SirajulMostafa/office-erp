#!/usr/bin/env bash
# End-to-end smoke test of the new CRUD + audit-log APIs.
# Tests against the running dev server, using the DEVELOPER seed user.
set -e
USER_DEV=$(curl -s http://localhost:3000/api/users | jq -r '.users[] | select(.role=="DEVELOPER") | .id' | head -1)
echo "DEVELOPER id=$USER_DEV"
echo ""

echo "===== 1. Seeded module — Employees (POST/PATCH/DELETE against the real Prisma table) ====="
echo "1.1) Initial employee count"
N1=$(curl -s "http://localhost:3000/api/data/employees" -H "x-erp-user-id: $USER_DEV" | jq '.rows | length')
echo "  -> rows: $N1"

echo "1.2) POST a new employee (e.g.EMP-9999)"
CREATED=$(curl -s -X POST "http://localhost:3000/api/data/employees" \
  -H "Content-Type: application/json" -H "x-erp-user-id: $USER_DEV" \
  -d '{"row":{"employeeCode":"EMP-9999","fullName":"Test User","email":"test@e.com","department":"QA","designation":"Engineer","joinDate":"2024-01-15","baseSalary":55000}}')
echo "$CREATED" | jq -r '. | "  -> ok=\(.ok), code=\(.row.employeeCode), name=\(.row.fullName), salary=\(.row.baseSalary)"'

echo "1.3) Re-fetch — new employee should appear"
N2=$(curl -s "http://localhost:3000/api/data/employees" -H "x-erp-user-id: $USER_DEV" | jq '.rows | length')
echo "  -> rows: $N2 (was $N1)"

echo "1.4) PATCH — update baseSalary to 60000"
UPDATED=$(curl -s -X PATCH "http://localhost:3000/api/data/employees/EMP-9999" \
  -H "Content-Type: application/json" -H "x-erp-user-id: $USER_DEV" \
  -d '{"row":{"baseSalary":60000,"designation":"Senior Engineer"}}')
echo "$UPDATED" | jq -r '. | "  -> ok=\(.ok), new salary=\(.row.baseSalary), new designation=\(.row.designation)"'

echo "1.5) DELETE — soft delete EMP-9999"
DELETED=$(curl -s -X DELETE "http://localhost:3000/api/data/employees/EMP-9999" -H "x-erp-user-id: $USER_DEV")
echo "$DELETED" | jq -r '. | "  -> ok=\(.ok)"'

echo "1.6) Verify the row is gone from the list"
N3=$(curl -s "http://localhost:3000/api/data/employees" -H "x-erp-user-id: $USER_DEV" | jq '.rows | length')
echo "  -> rows: $N3 (back to $N1)"

echo ""
echo "===== 2. Validation — should reject malformed payloads ====="
echo "2.1) Missing required fields (no employeeCode)"
curl -s -X POST "http://localhost:3000/api/data/employees" \
  -H "Content-Type: application/json" -H "x-erp-user-id: $USER_DEV" \
  -d '{"row":{"fullName":"No Code"}}' | jq -r '. | "  -> error: \(.error), errors: \(.errors)"'

echo "2.2) Wrong type for a currency column"
curl -s -X POST "http://localhost:3000/api/data/employees" \
  -H "Content-Type: application/json" -H "x-erp-user-id: $USER_DEV" \
  -d '{"row":{"employeeCode":"EMP-X1","fullName":"Test","email":"x@y.com","department":"QA","designation":"Eng","joinDate":"2024-01-15","baseSalary":"not-a-number"}}' \
  | jq -r '. | "  -> error: \(.error), errors: \(.errors)"'

echo ""
echo "===== 3. Unseeded module — Bugs (POST/PATCH/DELETE against DynamicRow) ====="
echo "3.1) Initial count (should be 25 sample rows + 0 user rows)"
N1=$(curl -s "http://localhost:3000/api/data/bugs" -H "x-erp-user-id: $USER_DEV" | jq '.rows | length')
echo "  -> rows: $N1"

echo "3.2) POST a new bug row"
CREATED=$(curl -s -X POST "http://localhost:3000/api/data/bugs" \
  -H "Content-Type: application/json" -H "x-erp-user-id: $USER_DEV" \
  -d '{"row":{"title":"Production crash on /login","status":"Open","owner":"Arnob","priority":"Critical","category":"Engineering","amount":0,"count":1,"active":true,"notes":"Reproducible on staging."}}')
echo "$CREATED" | jq -r '. | "  -> ok=\(.ok), recordId=\(.row.recordId), title=\(.row.title), priority=\(.row.priority)"'
NEW_ID=$(echo "$CREATED" | jq -r '.row.recordId')

echo "3.3) Re-fetch — count should be N1+1"
N2=$(curl -s "http://localhost:3000/api/data/bugs" -H "x-erp-user-id: $USER_DEV" | jq '.rows | length')
echo "  -> rows: $N2 (was $N1)"

echo "3.4) Find our new row in the list"
curl -s "http://localhost:3000/api/data/bugs" -H "x-erp-user-id: $USER_DEV" \
  | jq --arg id "$NEW_ID" '.rows[] | select(.recordId == $id) | "  -> found: \(.title) (priority=\(.priority), _isSample=\(._isSample // false))"'

echo "3.5) PATCH the new row — change status to In Progress"
UPDATED=$(curl -s -X PATCH "http://localhost:3000/api/data/bugs/$NEW_ID" \
  -H "Content-Type: application/json" -H "x-erp-user-id: $USER_DEV" \
  -d '{"row":{"status":"In Progress","notes":"Started investigating."}}')
echo "$UPDATED" | jq -r '. | "  -> ok=\(.ok), new status=\(.row.status), new notes=\(.row.notes)"'

echo "3.6) DELETE the new row"
DELETED=$(curl -s -X DELETE "http://localhost:3000/api/data/bugs/$NEW_ID" -H "x-erp-user-id: $USER_DEV")
echo "$DELETED" | jq -r '. | "  -> ok=\(.ok)"'

echo "3.7) Count back to baseline"
N3=$(curl -s "http://localhost:3000/api/data/bugs" -H "x-erp-user-id: $USER_DEV" | jq '.rows | length')
echo "  -> rows: $N3 (back to $N1)"

echo ""
echo "===== 4. Audit log — all the above should be recorded ====="
echo "4.1) GET latest 10 audit entries"
curl -s "http://localhost:3000/api/audit-log?limit=10" -H "x-erp-user-id: $USER_DEV" \
  | jq -r '.entries[] | "  -> \(.createdAt[0:19]) \(.action) \(.entity)\(if .entityId then " #\(.entityId)" else "" end) by \(.userName)"'

echo ""
echo "4.2) Filter by action=row_created"
N_RC=$(curl -s "http://localhost:3000/api/audit-log?action=row_created&limit=50" -H "x-erp-user-id: $USER_DEV" | jq '.total')
echo "  -> row_created entries: $N_RC"

echo "4.3) Filter by module=bugs"
N_BUGS=$(curl -s "http://localhost:3000/api/audit-log?module=bugs&limit=50" -H "x-erp-user-id: $USER_DEV" | jq '.total')
echo "  -> bugs audit entries: $N_BUGS (should be ≥ 3: created/updated/deleted)"

echo ""
echo "Smoke test complete."
