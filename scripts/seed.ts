// Seed script — populates the 110-module catalog, column definitions,
// five sample users (one per role) with login passwords, and sample rows
// for the five seeded entities. Run with: `bun run prisma:seed` or
// `npx tsx scripts/seed.ts`.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { MODULES } from "../src/lib/modules-registry";
import { getColumnsForModule } from "../src/lib/columns-registry";

const db = new PrismaClient();

// Demo login passwords. All seed users share the same password so the
// dev environment is easy to test as different roles. Documented in the
// README. CHANGE THESE in production.
const DEMO_PASSWORD_HASH = bcrypt.hashSync("office-erp-demo", 10);

async function main() {
  console.log("Seeding Office ERP...");

  // ---- Users (one per role, with login passwords) --------------------------
  // NOTE: emails match seeded employees so attendance/leave auto-link works.
  // - Sara Begum (EMP-005) → SUPER_ADMIN
  // - Farhan Ahmed (EMP-004) → FINANCE
  // - Maya Khan (EMP-002) → HR
  // - Tahsin Alam (EMP-003) → PM
  // - Arnob Rahman (EMP-001) → DEVELOPER
  // - Client Guest → GUEST (no employee link)
  const users = [
    { email: "sara@office-erp.test",     name: "Sara Begum",      role: "SUPER_ADMIN" },
    { email: "farhan@office-erp.test",   name: "Farhan Ahmed",   role: "FINANCE" },
    { email: "maya@office-erp.test",     name: "Maya Khan",       role: "HR" },
    { email: "tahsin@office-erp.test",   name: "Tahsin Alam",     role: "PM" },
    { email: "arnob@office-erp.test",    name: "Arnob Rahman",   role: "DEVELOPER" },
    { email: "guest@office-erp.test",   name: "Client Guest",   role: "GUEST" },
  ];
  for (const u of users) {
    await db.user.upsert({
      where: { email: u.email },
      update: { name: u.name, role: u.role, passwordHash: DEMO_PASSWORD_HASH },
      create: { email: u.email, name: u.name, role: u.role, passwordHash: DEMO_PASSWORD_HASH },
    });
  }
  console.log("  + " + users.length + " users (password: 'office-erp-demo')");

  // ---- Leave types (office policy defaults) -------------------------------
  const leaveTypes = [
    { key: "casual",   name: "Casual Leave",   color: "blue",    defaultAnnualAllowance: 10, carryForward: true,  encashable: false, requiresDoc: false },
    { key: "sick",     name: "Sick Leave",     color: "rose",    defaultAnnualAllowance: 12, carryForward: false, encashable: false, requiresDoc: true  },
    { key: "annual",   name: "Annual Leave",   color: "emerald", defaultAnnualAllowance: 20, carryForward: true,  encashable: true,  requiresDoc: false },
    { key: "unpaid",   name: "Unpaid Leave",   color: "slate",   defaultAnnualAllowance: 0,  carryForward: false, encashable: false, requiresDoc: false },
    { key: "maternity",name: "Maternity Leave",color: "violet",  defaultAnnualAllowance: 84, carryForward: false, encashable: false, requiresDoc: true  },
    { key: "paternity",name: "Paternity Leave",color: "amber",  defaultAnnualAllowance: 5,  carryForward: false, encashable: false, requiresDoc: false },
  ];
  for (const lt of leaveTypes) {
    await db.leaveType.upsert({
      where: { key: lt.key },
      update: { name: lt.name, color: lt.color, defaultAnnualAllowance: lt.defaultAnnualAllowance, carryForward: lt.carryForward, encashable: lt.encashable, requiresDoc: lt.requiresDoc },
      create: lt,
    });
  }
  console.log("  + " + leaveTypes.length + " leave types");

  // ---- Public holidays for the current year -------------------------------
  const year = new Date().getFullYear();
  const holidays = [
    { date: `${year}-01-01`, name: "New Year's Day" },
    { date: `${year}-02-21`, name: "International Mother Language Day" },
    { date: `${year}-03-17`, name: "Sheikh Mujib's Birthday" },
    { date: `${year}-03-26`, name: "Independence Day" },
    { date: `${year}-04-14`, name: "Bengali New Year" },
    { date: `${year}-05-01`, name: "May Day" },
    { date: `${year}-08-15`, name: "National Mourning Day" },
    { date: `${year}-12-16`, name: "Victory Day" },
    { date: `${year}-12-25`, name: "Christmas Day" },
  ];
  for (const h of holidays) {
    await db.holiday.upsert({
      where: { holidayDate: new Date(h.date) },
      update: { name: h.name },
      create: { holidayDate: new Date(h.date), name: h.name, type: "PUBLIC" },
    });
  }
  console.log("  + " + holidays.length + " public holidays for " + year);

  // ---- Modules + column definitions ----------------------------------------
  for (const m of MODULES) {
    const cols = getColumnsForModule(m.key);
    const mod = await db.module.upsert({
      where: { key: m.key },
      update: {
        name: m.name,
        domain: m.domain,
        domainIndex: m.domainIndex,
        description: m.description,
        sortOrder: m.sortOrder,
        icon: m.icon,
        active: true,
      },
      create: {
        key: m.key,
        name: m.name,
        domain: m.domain,
        domainIndex: m.domainIndex,
        description: m.description,
        sortOrder: m.sortOrder,
        icon: m.icon,
        active: true,
      },
    });
    for (const c of cols) {
      await db.columnDefinition.upsert({
        where: { moduleId_key: { moduleId: mod.id, key: c.key } },
        update: {
          label: c.label,
          type: c.type,
          visibleByDefault: c.visibleByDefault,
          defaultOrder: c.defaultOrder,
          defaultWidth: c.defaultWidth,
          sortable: c.sortable,
          filterable: c.filterable,
          pinSide: c.pinSide,
        },
        create: {
          moduleId: mod.id,
          key: c.key,
          label: c.label,
          type: c.type,
          visibleByDefault: c.visibleByDefault,
          defaultOrder: c.defaultOrder,
          defaultWidth: c.defaultWidth,
          sortable: c.sortable,
          filterable: c.filterable,
          pinSide: c.pinSide,
        },
      });
    }
  }
  console.log("  + " + MODULES.length + " modules + column definitions");

  // ---- Sample domain rows ---------------------------------------------------
  if ((await db.employee.count()) === 0) {
    await db.employee.createMany({
      data: [
        { employeeCode: "EMP-001", fullName: "Arnob Rahman",     email: "arnob@office-erp.test",   department: "Engineering", designation: "Senior Engineer", joinDate: new Date("2022-03-01"), baseSalary: 120000, phone: "+8801700000001", country: "Bangladesh", status: "ACTIVE" },
        { employeeCode: "EMP-002", fullName: "Maya Khan",          email: "maya@office-erp.test",    department: "HR",            designation: "HR Manager",      joinDate: new Date("2021-06-15"), baseSalary: 90000,  phone: "+8801700000002", country: "Bangladesh", status: "ACTIVE" },
        { employeeCode: "EMP-003", fullName: "Tahsin Alam",        email: "tahsin@office-erp.test", department: "Delivery",      designation: "Project Manager",  joinDate: new Date("2020-09-10"), baseSalary: 110000, phone: "+8801700000003", country: "Bangladesh", status: "ACTIVE" },
        { employeeCode: "EMP-004", fullName: "Farhan Ahmed",       email: "farhan@office-erp.test", department: "Finance",      designation: "Finance Lead",     joinDate: new Date("2019-01-20"), baseSalary: 130000, phone: "+8801700000004", country: "Bangladesh", status: "ACTIVE" },
        { employeeCode: "EMP-005", fullName: "Sara Begum",         email: "sara@office-erp.test",    department: "Executive",    designation: "Founder / CEO",    joinDate: new Date("2018-04-01"), baseSalary: 350000, phone: "+8801700000005", country: "Bangladesh", status: "ACTIVE" },
        { employeeCode: "EMP-006", fullName: "Nadia Islam",         email: "nadia@office-erp.test",   department: "Engineering", designation: "Frontend Engineer", joinDate: new Date("2023-02-14"), baseSalary: 80000,  phone: "+8801700000006", country: "Bangladesh", status: "ACTIVE" },
        { employeeCode: "EMP-007", fullName: "Rifat Hasan",         email: "rifat@office-erp.test",  department: "QA",            designation: "QA Engineer",     joinDate: new Date("2022-11-03"), baseSalary: 70000,  phone: "+8801700000007", country: "Bangladesh", status: "ACTIVE" },
        { employeeCode: "EMP-008", fullName: "John Carter",        email: "john@office-erp.test",   department: "Engineering", designation: "DevOps Engineer",  joinDate: new Date("2021-12-01"), baseSalary: 105000, phone: "+8801700000008", country: "USA",        status: "ON_LEAVE" },
        { employeeCode: "EMP-009", fullName: "Lin Wei",            email: "lin@office-erp.test",    department: "Design",       designation: "UX Designer",      joinDate: new Date("2023-05-22"), baseSalary: 85000,  phone: "+8801700000009", country: "Singapore", status: "ACTIVE" },
        { employeeCode: "EMP-010", fullName: "Priya Sharma",       email: "priya@office-erp.test",  department: "Engineering", designation: "Backend Engineer",  joinDate: new Date("2022-07-19"), baseSalary: 95000,  phone: "+8801700000010", country: "India",      status: "ACTIVE" },
        { employeeCode: "EMP-011", fullName: "Kabir Hossain",       email: "kabir@office-erp.test",  department: "Engineering", designation: "Junior Engineer",  joinDate: new Date("2024-01-08"), baseSalary: 55000,  phone: "+8801700000011", country: "Bangladesh", status: "PROBATION" },
        { employeeCode: "EMP-012", fullName: "Aisha Mohammed",     email: "aisha@office-erp.test", department: "Delivery",     designation: "Scrum Master",    joinDate: new Date("2021-03-30"), baseSalary: 88000,  phone: "+8801700000012", country: "UAE",        status: "ACTIVE" },
      ],
    });
    console.log("  + 12 employees");
  }

  if ((await db.client.count()) === 0) {
    await db.client.createMany({
      data: [
        { clientCode: "CL-001", companyName: "Acme Corp",          contactPerson: "Alice Johnson",   email: "alice@acme.com",      phone: "+1-415-555-0001", country: "USA",        status: "ACTIVE",   creditLimit: 50000 },
        { clientCode: "CL-002", companyName: "Globex LLC",         contactPerson: "Bob Smith",        email: "bob@globex.com",      phone: "+44-20-7000-0002", country: "UK",         status: "ACTIVE",   creditLimit: 25000 },
        { clientCode: "CL-003", companyName: "Dhaka Foods Ltd",   contactPerson: "Karim Uddin",      email: "karim@dhakafoods.bd", phone: "+880-2-0000003",    country: "Bangladesh", status: "ACTIVE",   creditLimit: 10000 },
        { clientCode: "CL-004", companyName: "Tokyo Trade KK",    contactPerson: "Yuki Tanaka",      email: "yuki@tokyotrade.jp", phone: "+81-3-0000-0004",  country: "Japan",      status: "ACTIVE",   creditLimit: 40000 },
        { clientCode: "CL-005", companyName: "Berlin Motors GmbH", contactPerson: "Hans Muller",     email: "hans@berlinmotors.de", phone: "+49-30-0000005",   country: "Germany",    status: "ON_HOLD",  creditLimit: 0 },
        { clientCode: "CL-006", companyName: "Mumbai Textiles",    contactPerson: "Anita Desai",      email: "anita@mumbaitex.in",  phone: "+91-22-0000006",   country: "India",      status: "ACTIVE",   creditLimit: 15000 },
        { clientCode: "CL-007", companyName: "Singapore FinTech",  contactPerson: "Wei Ming",        email: "ming@sgfintech.sg",   phone: "+65-6000-0007",     country: "Singapore",  status: "ACTIVE",   creditLimit: 60000 },
      ],
    });
    console.log("  + 7 clients");
  }

  if ((await db.project.count()) === 0) {
    const allClients = await db.client.findMany();
    const find = (code: string) => allClients.find((c) => c.clientCode === code)!;
    await db.project.createMany({
      data: [
        { projectCode: "PRJ-001", projectName: "Acme E-commerce Rebuild",    clientId: find("CL-001").id, billingModel: "T&M",      budgetAmount: 180000, hoursBudget: 1600, status: "ACTIVE",    startDate: new Date("2024-01-15"), endDate: new Date("2024-12-01") },
        { projectCode: "PRJ-002", projectName: "Globex Mobile App",          clientId: find("CL-002").id, billingModel: "FixedBid", budgetAmount: 75000,  hoursBudget: 900,  status: "ACTIVE",    startDate: new Date("2024-03-01") },
        { projectCode: "PRJ-003", projectName: "Dhaka Foods ERP Modules",     clientId: find("CL-003").id, billingModel: "Retainer", budgetAmount: 24000,  hoursBudget: 240,  status: "ON_HOLD",   startDate: new Date("2024-02-10"), endDate: new Date("2024-06-30") },
        { projectCode: "PRJ-004", projectName: "Tokyo Trade Analytics",       clientId: find("CL-004").id, billingModel: "T&M",      budgetAmount: 95000,  hoursBudget: 700,  status: "ACTIVE",    startDate: new Date("2024-04-01"), endDate: new Date("2024-10-30") },
        { projectCode: "PRJ-005", projectName: "Berlin Motors Intranet",      clientId: find("CL-005").id, billingModel: "FixedBid", budgetAmount: 45000,  hoursBudget: 500,  status: "COMPLETED", startDate: new Date("2023-08-01"), endDate: new Date("2024-01-31") },
        { projectCode: "PRJ-006", projectName: "Mumbai Textiles B2B Portal",  clientId: find("CL-006").id, billingModel: "T&M",      budgetAmount: 120000, hoursBudget: 1100, status: "ACTIVE",    startDate: new Date("2024-05-01") },
        { projectCode: "PRJ-007", projectName: "Singapore FinTech Dashboard", clientId: find("CL-007").id, billingModel: "Retainer", budgetAmount: 36000, hoursBudget: 360,  status: "ACTIVE",    startDate: new Date("2024-06-01") },
        { projectCode: "PRJ-008", projectName: "Internal DevOps Pipeline",   clientId: find("CL-001").id, billingModel: "Internal", budgetAmount: 0,      hoursBudget: 320,  status: "ACTIVE",    startDate: new Date("2024-01-01") },
      ],
    });
    console.log("  + 8 projects");
  }

  if ((await db.task.count()) === 0) {
    const projects = await db.project.findMany();
    await db.task.createMany({
      data: [
        { projectId: projects[0].id, title: "Set up Next.js 16 + TS scaffold",   status: "DONE",        priority: "High",     assigneeName: "Arnob Rahman",     estimateHours: 12, actualHours: 14,  dueDate: new Date("2024-01-22") },
        { projectId: projects[0].id, title: "Build checkout flow",                status: "IN_PROGRESS", priority: "Critical", assigneeName: "Priya Sharma",      estimateHours: 40, actualHours: 28,  dueDate: new Date("2024-04-30") },
        { projectId: projects[0].id, title: "Product detail page redesign",      status: "REVIEW",      priority: "Medium",   assigneeName: "Lin Wei",            estimateHours: 24, actualHours: 22,  dueDate: new Date("2024-04-15") },
        { projectId: projects[1].id, title: "iOS push notifications",             status: "TODO",        priority: "High",     assigneeName: "John Carter",       estimateHours: 16, actualHours: 0,   dueDate: new Date("2024-05-10") },
        { projectId: projects[1].id, title: "Android dark mode",                  status: "IN_PROGRESS", priority: "Low",      assigneeName: "Nadia Islam",       estimateHours: 20, actualHours: 9,   dueDate: new Date("2024-05-20") },
        { projectId: projects[2].id, title: "Inventory module spec",              status: "TODO",        priority: "Medium",   assigneeName: "Tahsin Alam",       estimateHours: 8,  actualHours: 0,   dueDate: new Date("2024-06-15") },
        { projectId: projects[3].id, title: "ETL pipeline for sales data",       status: "IN_PROGRESS", priority: "High",     assigneeName: "Priya Sharma",      estimateHours: 60, actualHours: 32,  dueDate: new Date("2024-08-01") },
        { projectId: projects[4].id, title: "Intranet single sign-on",            status: "DONE",        priority: "High",     assigneeName: "Arnob Rahman",     estimateHours: 18, actualHours: 17,  dueDate: new Date("2024-01-15") },
        { projectId: projects[5].id, title: "B2B order approval workflow",       status: "QA",          priority: "Critical", assigneeName: "Rifat Hasan",       estimateHours: 36, actualHours: 35,  dueDate: new Date("2024-07-01") },
        { projectId: projects[6].id, title: "Dashboard chart widgets",            status: "REVIEW",      priority: "Medium",   assigneeName: "Lin Wei",            estimateHours: 28, actualHours: 26,  dueDate: new Date("2024-07-15") },
        { projectId: projects[7].id, title: "CI/CD pipeline self-hosted runner", status: "TODO",        priority: "Low",      assigneeName: "John Carter",       estimateHours: 16, actualHours: 0,   dueDate: new Date("2024-12-31") },
      ],
    });
    console.log("  + 11 tasks");
  }

  if ((await db.timesheet.count()) === 0) {
    const today = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const rows: { employeeCode: string; projectName: string; taskTitle: string; entryDate: Date; hours: number; billable: boolean; notes: string | null; status: string }[] = [];
    const emps = ["EMP-001", "EMP-006", "EMP-010"];
    const projects = [
      { name: "Acme E-commerce Rebuild",   task: "Build checkout flow" },
      { name: "Globex Mobile App",          task: "iOS push notifications" },
      { name: "Tokyo Trade Analytics",       task: "ETL pipeline for sales data" },
    ];
    for (let d = 0; d < 10; d++) {
      for (const emp of emps) {
        const proj = projects[(d + emps.indexOf(emp)) % projects.length];
        rows.push({
          employeeCode: emp,
          projectName: proj.name,
          taskTitle: proj.task,
          entryDate: new Date(fmt(new Date(today.getTime() - d * 86400000))),
          hours: 6 + ((d + emp.length) % 3),
          billable: true,
          notes: d % 4 === 0 ? "Worked late on a bug" : null,
          status: d < 5 ? "APPROVED" : d < 8 ? "SUBMITTED" : "DRAFT",
        });
      }
    }
    await db.timesheet.createMany({ data: rows });
    console.log("  + " + rows.length + " timesheets");
  }

  console.log("Seed complete.");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await db.$disconnect(); });
