#!/usr/bin/env bash
# Smoke test the new dashboard, permissions, and RBAC APIs.
set -e
USER_DEV=$(curl -s http://localhost:3000/api/users | jq -r '.users[] | select(.role=="DEVELOPER") | .id' | head -1)
USER_GUEST=$(curl -s http://localhost:3000/api/users | jq -r '.users[] | select(.role=="GUEST") | .id' | head -1)
USER_HR=$(curl -s http://localhost:3000/api/users | jq -r '.users[] | select(.role=="HR") | .id' | head -1)
USER_SUPER=$(curl -s http://localhost:3000/api/users | jq -r '.users[] | select(.role=="SUPER_ADMIN") | .id' | head -1)
echo "DEVELOPER=$USER_DEV  GUEST=$USER_GUEST  HR=$USER_HR  SUPER_ADMIN=$USER_SUPER"
echo ""

echo "===== 1. /api/permissions — role matrices ====="
echo "1.1) DEVELOPER perms for employees (read=false — dev doesn't have HR domain)"
curl -s "http://localhost:3000/api/permissions?module=employees" -H "x-erp-user-id: $USER_DEV" \
  | jq -r '. | "  -> role=\(.role), perms=\(.perms)"'

echo "1.2) HR perms for employees (read=true, create=true, update=true, delete=true)"
curl -s "http://localhost:3000/api/permissions?module=employees" -H "x-erp-user-id: $USER_HR" \
  | jq -r '. | "  -> role=\(.role), perms=\(.perms)"'

echo "1.3) GUEST perms for employees (should be all false)"
curl -s "http://localhost:3000/api/permissions?module=employees" -H "x-erp-user-id: $USER_GUEST" \
  | jq -r '. | "  -> role=\(.role), perms=\(.perms)"'

echo "1.4) SUPER_ADMIN perms for projects (all true)"
curl -s "http://localhost:3000/api/permissions?module=projects" -H "x-erp-user-id: $USER_SUPER" \
  | jq -r '. | "  -> role=\(.role), perms=\(.perms)"'

echo "1.5) GUEST perms for clients (read=true, create=false, ...)"
curl -s "http://localhost:3000/api/permissions?module=clients" -H "x-erp-user-id: $USER_GUEST" \
  | jq -r '. | "  -> role=\(.role), perms=\(.perms)"'

echo ""
echo "===== 2. /api/permissions (full matrix) ====="
echo "2.1) HR — count of readable modules"
curl -s "http://localhost:3000/api/permissions" -H "x-erp-user-id: $USER_HR" \
  | jq -r '.matrix | to_entries | map(select(.value.read == true)) | length as $n | "  -> HR can read \($n) modules"'
echo "2.2) GUEST — count of readable modules (should be small)"
curl -s "http://localhost:3000/api/permissions" -H "x-erp-user-id: $USER_GUEST" \
  | jq -r '.matrix | to_entries | map(select(.value.read == true)) | length as $n | "  -> GUEST can read \($n) modules"'
echo "2.3) DEVELOPER — count of readable modules"
curl -s "http://localhost:3000/api/permissions" -H "x-erp-user-id: $USER_DEV" \
  | jq -r '.matrix | to_entries | map(select(.value.read == true)) | length as $n | "  -> DEVELOPER can read \($n) modules"'
echo "2.4) SUPER_ADMIN — count of readable modules (should be 110)"
curl -s "http://localhost:3000/api/permissions" -H "x-erp-user-id: $USER_SUPER" \
  | jq -r '.matrix | to_entries | map(select(.value.read == true)) | length as $n | "  -> SUPER_ADMIN can read \($n) modules"'

echo ""
echo "===== 3. /api/dashboard (role-dependent) ====="
echo "3.1) SUPER_ADMIN — full dashboard"
curl -s "http://localhost:3000/api/dashboard" -H "x-erp-user-id: $USER_SUPER" \
  | jq -r '. | "  -> user=\(.user.name), accessibleModules=\(.accessibleModules), employees=\(.kpis.employees.total), clients=\(.kpis.clients.total), projects=\(.kpis.projects.total), tasks=\(.kpis.tasks.total), timesheets=\(.kpis.timesheets.total), recentActivity=\(.recentActivity | length) entries"'

echo "3.2) GUEST — limited dashboard (most KPIs should be 0)"
curl -s "http://localhost:3000/api/dashboard" -H "x-erp-user-id: $USER_GUEST" \
  | jq -r '. | "  -> user=\(.user.name), accessibleModules=\(.accessibleModules), employees=\(.kpis.employees.total), clients=\(.kpis.clients.total) (read), projects=\(.kpis.projects.total), tasks=\(.kpis.tasks.total), timesheets=\(.kpis.timesheets.total)"'

echo "3.3) HR — has employees but not projects"
curl -s "http://localhost:3000/api/dashboard" -H "x-erp-user-id: $USER_HR" \
  | jq -r '. | "  -> user=\(.user.name), accessibleModules=\(.accessibleModules), employees=\(.kpis.employees.total), clients=\(.kpis.clients.total), projects=\(.kpis.projects.total), timesheets=\(.kpis.timesheets.total)"'

echo "3.4) Recent activity feed shape"
curl -s "http://localhost:3000/api/dashboard" -H "x-erp-user-id: $USER_SUPER" \
  | jq -r '.recentActivity[0:3] | .[] | "  -> \(.createdAt[0:19]) \(.action) \(.entity) by \(.userName)"'

echo ""
echo "===== 4. RBAC enforcement — CRUD with insufficient permissions ====="
echo "4.1) GUEST tries to POST employees (should 403)"
STATUS=$(curl -s -o /tmp/resp.json -w "%{http_code}" -X POST "http://localhost:3000/api/data/employees" \
  -H "Content-Type: application/json" -H "x-erp-user-id: $USER_GUEST" \
  -d '{"row":{"employeeCode":"X","fullName":"X","email":"x@y.com","department":"X","designation":"X","joinDate":"2024-01-01","baseSalary":1}}')
echo "  -> HTTP $STATUS"
cat /tmp/resp.json | jq -r '. | "  -> error=\(.error), reason=\(.reason)"'

echo "4.2) GUEST tries to PATCH employees/EMP-001 (should 403)"
STATUS=$(curl -s -o /tmp/resp.json -w "%{http_code}" -X PATCH "http://localhost:3000/api/data/employees/EMP-001" \
  -H "Content-Type: application/json" -H "x-erp-user-id: $USER_GUEST" \
  -d '{"row":{"fullName":"Hacked"}}')
echo "  -> HTTP $STATUS"
cat /tmp/resp.json | jq -r '. | "  -> error=\(.error), reason=\(.reason)"'

echo "4.3) GUEST tries to DELETE employees/EMP-001 (should 403)"
STATUS=$(curl -s -o /tmp/resp.json -w "%{http_code}" -X DELETE "http://localhost:3000/api/data/employees/EMP-001" \
  -H "x-erp-user-id: $USER_GUEST")
echo "  -> HTTP $STATUS"
cat /tmp/resp.json | jq -r '. | "  -> error=\(.error), reason=\(.reason)"'

echo "4.4) GUEST tries to GET employees (should 403)"
STATUS=$(curl -s -o /tmp/resp.json -w "%{http_code}" "http://localhost:3000/api/data/employees" \
  -H "x-erp-user-id: $USER_GUEST")
echo "  -> HTTP $STATUS"
cat /tmp/resp.json | jq -r '. | "  -> error=\(.error), reason=\(.reason)"'

echo "4.5) DEVELOPER tries to POST employees (should 403 — developers can't manage employees)"
STATUS=$(curl -s -o /tmp/resp.json -w "%{http_code}" -X POST "http://localhost:3000/api/data/employees" \
  -H "Content-Type: application/json" -H "x-erp-user-id: $USER_DEV" \
  -d '{"row":{"employeeCode":"X1","fullName":"X","email":"x@y.com","department":"X","designation":"X","joinDate":"2024-01-01","baseSalary":1}}')
echo "  -> HTTP $STATUS"
cat /tmp/resp.json | jq -r '. | "  -> error=\(.error), reason=\(.reason)"'

echo "4.6) DEVELOPER tries to POST tasks (should succeed — developers can submit tasks)"
# We need a real projectId from the DB.
PROJ_ID=$(curl -s "http://localhost:3000/api/data/projects" -H "x-erp-user-id: $USER_SUPER" | jq -r '.rows[0]._rowId')
STATUS=$(curl -s -o /tmp/resp.json -w "%{http_code}" -X POST "http://localhost:3000/api/data/tasks" \
  -H "Content-Type: application/json" -H "x-erp-user-id: $USER_DEV" \
  -d "{\"row\":{\"title\":\"Dev task\",\"projectId\":\"$PROJ_ID\",\"assigneeName\":\"Arnob\"}}")
echo "  -> HTTP $STATUS"
NEW_TASK_ID=$(cat /tmp/resp.json | jq -r '.row._rowId')
# Clean up
[ -n "$NEW_TASK_ID" ] && curl -s -X DELETE "http://localhost:3000/api/data/tasks/$NEW_TASK_ID" -H "x-erp-user-id: $USER_SUPER" > /dev/null

echo "4.7) DEVELOPER tries to DELETE tasks (should 403 — dev can't delete tasks)"
# Create a task as SUPER_ADMIN first, then try to delete as DEVELOPER.
NEW_TASK_ID2=$(curl -s -X POST "http://localhost:3000/api/data/tasks" \
  -H "Content-Type: application/json" -H "x-erp-user-id: $USER_SUPER" \
  -d "{\"row\":{\"title\":\"Delete me\",\"projectId\":\"$PROJ_ID\",\"assigneeName\":\"Arnob\"}}" | jq -r '.row._rowId')
STATUS=$(curl -s -o /tmp/resp.json -w "%{http_code}" -X DELETE "http://localhost:3000/api/data/tasks/$NEW_TASK_ID2" \
  -H "x-erp-user-id: $USER_DEV")
echo "  -> HTTP $STATUS (should be 403)"
# Clean up — SUPER_ADMIN deletes
[ -n "$NEW_TASK_ID2" ] && curl -s -X DELETE "http://localhost:3000/api/data/tasks/$NEW_TASK_ID2" -H "x-erp-user-id: $USER_SUPER" > /dev/null
echo ""

echo "===== 5. RBAC audit-trail module ====="
echo "5.1) GUEST can read audit_trail (override allows it)"
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:3000/api/audit-log?limit=5" -H "x-erp-user-id: $USER_GUEST")
echo "  -> HTTP $STATUS (should be 200)"
echo "5.2) GUEST cannot POST to audit_trail (it's read-only for everyone)"
STATUS=$(curl -s -o /tmp/resp.json -w "%{http_code}" -X POST "http://localhost:3000/api/data/audit_trail" \
  -H "Content-Type: application/json" -H "x-erp-user-id: $USER_GUEST" \
  -d '{"row":{}}')
echo "  -> HTTP $STATUS (should be 403)"

echo ""
echo "Smoke test complete."
