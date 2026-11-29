// Quick unit test for the formula evaluator — covers the operators and
// {{col}} substitution we expect custom-column authors to use.
import { evalFormula, validateFormula, formulaRefs } from "@/lib/formula";

let pass = 0, fail = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { pass++; console.log(`  ok  ${name}`); }
  else    { fail++; console.log(`  ERR ${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); }
}

const row = {
  baseSalary: 5000,
  fullName: "Jane Doe",
  department: "Engineering",
  billable: true,
  hours: 8,
  estimateHours: 16,
  actualHours: 12,
  joinDate: "2023-03-15",
};

console.log("Arithmetic");
check("{{baseSalary}} * 12", evalFormula("{{baseSalary}} * 12", row), 60000);
check("{{estimateHours}} - {{actualHours}}", evalFormula("{{estimateHours}} - {{actualHours}}", row), 4);
check("{{estimateHours}} / {{actualHours}}", evalFormula("{{estimateHours}} / {{actualHours}}", row), 16 / 12);
check("{{baseSalary}} + 1000", evalFormula("{{baseSalary}} + 1000", row), 6000);
check("({{baseSalary}} + 1000) * 2", evalFormula("({{baseSalary}} + 1000) * 2", row), 12000);
check("abs({{actualHours}} - {{estimateHours}})", evalFormula("abs({{actualHours}} - {{estimateHours}})", row), 4);
check("round({{estimateHours}} / 3)", evalFormula("round({{estimateHours}} / 3)", row), 5);

console.log("String");
check("concat({{fullName}}, \" (\", {{department}}, \")\")", evalFormula("concat({{fullName}}, \" (\", {{department}}, \")\")", row), "Jane Doe (Engineering)");
check("upper({{fullName}})", evalFormula("upper({{fullName}})", row), "JANE DOE");
check("concat({{fullName}}, \" @ \", {{department}})", evalFormula("concat({{fullName}}, \" @ \", {{department}})", row), "Jane Doe @ Engineering");

console.log("Boolean / ternary");
check("{{billable}} ? \"B\" : \"NB\"", evalFormula("{{billable}} ? \"B\" : \"NB\"", row), "B");
check("{{billable}} && {{actualHours}} > 6 ? \"busy\" : \"calm\"", evalFormula("{{billable}} && {{actualHours}} > 6 ? \"busy\" : \"calm\"", row), "busy");
check("!{{billable}} ? \"x\" : \"y\"", evalFormula("!{{billable}} ? \"x\" : \"y\"", row), "y");

console.log("Date functions");
check("year({{joinDate}})", evalFormula("year({{joinDate}})", row), 2023);
check("month({{joinDate}})", evalFormula("month({{joinDate}})", row), 3);
check("day({{joinDate}})", evalFormula("day({{joinDate}})", row), 15);

console.log("Validation");
check("validate good", validateFormula("{{baseSalary}} * 12", row), { ok: true });
const bad = validateFormula("{{baseSalary}} * + ", row);
check("validate bad -> ok=false", bad.ok, false);
check("formulaRefs", formulaRefs("{{baseSalary}} * {{hours}} + {{actualHours}}"), ["baseSalary", "hours", "actualHours"]);

console.log("");
console.log(`Pass: ${pass}, Fail: ${fail}`);
if (fail > 0) process.exit(1);
