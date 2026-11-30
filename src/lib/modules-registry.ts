// 110-module registry for the Office ERP. Single source of truth for what
// modules exist, which domain they belong to, and their sidebar metadata.
// The dynamic column feature renders every module in this file through the
// same <DynamicDataTable> component — no bespoke per-module table code.

export type ModuleKey =
  | "employees" | "clients" | "projects" | "tasks" | "timesheets"
  // The remaining 105 modules are registered so the dynamic column feature
  // is exercisable across the entire catalog. They render default columns
  // and generated placeholder rows.
  | string;

export interface ModuleMeta {
  key: string;
  name: string;
  domain: string;
  domainIndex: number;
  description: string;
  icon: string; // lucide icon name
  sortOrder: number;
  /** true if the module has real rows in the DB. False = placeholder rows. */
  seeded: boolean;
  /**
   * Optional "kind" — set when the module is rendered by a bespoke view
   * rather than the generic <DynamicDataTable>. The shell switches on this
   * to render the matching panel. Defaults to "table" (the generic list).
   */
  kind?: "table" | "audit_log" | "attendance" | "attendance_summary" | "leave" | "leave_balance" | "holidays";
}

export const DOMAINS: { index: number; name: string; icon: string }[] = [
  { index: 1,  name: "Clients, Leads & Contracts",      icon: "Handshake" },
  { index: 2,  name: "Projects & Agile Delivery",        icon: "KanbanSquare" },
  { index: 3,  name: "Team Capacity & Resources",        icon: "Users" },
  { index: 4,  name: "Time, Attendance & Leave",         icon: "Clock" },
  { index: 5,  name: "Invoicing, Expenses & Finance",    icon: "Wallet" },
  { index: 6,  name: "HR, Recruiting & Payroll",         icon: "UserCog" },
  { index: 7,  name: "Engineering, QA & Support",       icon: "Bug" },
  { index: 8,  name: "IT Assets & Office Ops",           icon: "Laptop" },
  { index: 9,  name: "Document Vault & Compliance",     icon: "FolderLock" },
  { index: 10, name: "Admin, RBAC & Dashboards",         icon: "ShieldCheck" },
];

// 110 modules — pulled straight from the uploaded ERP guideline.
export const MODULES: ModuleMeta[] = [
  // ── Domain 1: Clients, Leads & Contracts (10) ──────────────────────────
  { key: "leads",                name: "Lead Intake & Pipeline Board",     domain: "Clients, Leads & Contracts", domainIndex: 1, description: "Track leads from New → Contacted → Proposal → Won/Lost.",      icon: "Filter",          sortOrder: 1,  seeded: false },
  { key: "clients",              name: "Client Directory",                  domain: "Clients, Leads & Contracts", domainIndex: 1, description: "Client company profiles, billing info, tax/TIN, contacts.",     icon: "Building2",       sortOrder: 2,  seeded: true  },
  { key: "client_contacts",      name: "Client Contact & Stakeholder Registry", domain: "Clients, Leads & Contracts", domainIndex: 1, description: "Per-client contact list with role and phone.",                icon: "Contact",        sortOrder: 3,  seeded: false },
  { key: "estimations",          name: "Project Estimation & Costing Sheet", domain: "Clients, Leads & Contracts", domainIndex: 1, description: "Hours × Role Rate + Margin.",                                  icon: "Calculator",      sortOrder: 4,  seeded: false },
  { key: "proposals",            name: "Proposal & Quotation Generator",    domain: "Clients, Leads & Contracts", domainIndex: 1, description: "Branded PDF proposal exports.",                                icon: "FileText",        sortOrder: 5,  seeded: false },
  { key: "sows",                 name: "Statement of Work (SOW) Registry",  domain: "Clients, Leads & Contracts", domainIndex: 1, description: "Scope registry for signed SOWs.",                             icon: "ScrollText",     sortOrder: 6,  seeded: false },
  { key: "msas",                 name: "Master Services Agreement & NDA Vault", domain: "Clients, Leads & Contracts", domainIndex: 1, description: "Vault for MSAs and NDAs.",                                     icon: "Stamp",          sortOrder: 7,  seeded: false },
  { key: "contract_alerts",      name: "Contract Expiry & Renewal Alerts",  domain: "Clients, Leads & Contracts", domainIndex: 1, description: "Alerts for upcoming contract expiries.",                      icon: "AlarmClock",      sortOrder: 8,  seeded: false },
  { key: "follow_ups",           name: "Follow-Up & Meeting Activity Log", domain: "Clients, Leads & Contracts", domainIndex: 1, description: "Per-lead follow-up log.",                                     icon: "CalendarClock",   sortOrder: 9,  seeded: false },
  { key: "win_loss",             name: "Lead Source & Win/Loss Summary",    domain: "Clients, Leads & Contracts", domainIndex: 1, description: "Win/loss analytics by source.",                               icon: "PieChart",        sortOrder: 10, seeded: false },

  // ── Domain 2: Projects & Agile Delivery (14) ──────────────────────────
  { key: "projects",             name: "Project Master Registry",            domain: "Projects & Agile Delivery", domainIndex: 2, description: "Fixed-Bid / T&M / Retainer / Internal projects.",               icon: "FolderKanban",    sortOrder: 11, seeded: true  },
  { key: "project_team",         name: "Project Team Assignment & Role Mapping", domain: "Projects & Agile Delivery", domainIndex: 2, description: "Who is on which project and in what role.",                  icon: "UsersRound",      sortOrder: 12, seeded: false },
  { key: "backlog",              name: "Product Backlog & User Stories",     domain: "Projects & Agile Delivery", domainIndex: 2, description: "Backlog items and story points.",                            icon: "ListTodo",        sortOrder: 13, seeded: false },
  { key: "sprints",              name: "Sprint Planning & Sprint Board",     domain: "Projects & Agile Delivery", domainIndex: 2, description: "Sprint cadence and sprint board.",                           icon: "CalendarRange",   sortOrder: 14, seeded: false },
  { key: "tasks",                name: "Kanban Task Board",                  domain: "Projects & Agile Delivery", domainIndex: 2, description: "To Do / In Progress / Review / QA / Done.",                    icon: "KanbanSquare",    sortOrder: 15, seeded: true  },
  { key: "subtasks",             name: "Subtasks, Checklists & Attachments", domain: "Projects & Agile Delivery", domainIndex: 2, description: "Sub-task checklists and file attachments.",                  icon: "ListChecks",      sortOrder: 16, seeded: false },
  { key: "milestones",           name: "Milestone & Deliverable Schedule",   domain: "Projects & Agile Delivery", domainIndex: 2, description: "Project milestones and deliverables.",                         icon: "Flag",            sortOrder: 17, seeded: false },
  { key: "change_requests",      name: "Change Request & Out-of-Scope Tracker", domain: "Projects & Agile Delivery", domainIndex: 2, description: "Out-of-scope CRs.",                                          icon: "GitPullRequestArrow", sortOrder: 18, seeded: false },
  { key: "raid",                  name: "Risks, Issues & Blockers (RAID)",   domain: "Projects & Agile Delivery", domainIndex: 2, description: "RAID log.",                                                    icon: "AlertTriangle",   sortOrder: 19, seeded: false },
  { key: "burn",                  name: "Project Budget vs. Actual Hours Burn", domain: "Projects & Agile Delivery", domainIndex: 2, description: "Burn-down vs. budget.",                                       icon: "TrendingDown",    sortOrder: 20, seeded: false },
  { key: "standup",               name: "Daily Standup / Async Status",      domain: "Projects & Agile Delivery", domainIndex: 2, description: "Daily async standup updates.",                                icon: "MessageSquare",   sortOrder: 21, seeded: false },
  { key: "wiki",                  name: "Project Wiki & Technical Notes",    domain: "Projects & Agile Delivery", domainIndex: 2, description: "Project knowledge base.",                                     icon: "BookOpen",        sortOrder: 22, seeded: false },
  { key: "uat",                   name: "Client UAT Sign-Off & Acceptance",   domain: "Projects & Agile Delivery", domainIndex: 2, description: "User acceptance log.",                                         icon: "CheckCheck",      sortOrder: 23, seeded: false },
  { key: "closure",               name: "Project Closure & Handover",        domain: "Projects & Agile Delivery", domainIndex: 2, description: "Closure checklists.",                                          icon: "PackageCheck",    sortOrder: 24, seeded: false },

  // ── Domain 3: Team Capacity & Resources (8) ──────────────────────────
  { key: "skill_matrix",         name: "Developer & Staff Skill Matrix",     domain: "Team Capacity & Resources", domainIndex: 3, description: "Tech-stack proficiency per developer.",                       icon: "GraduationCap",   sortOrder: 25, seeded: false },
  { key: "allocation",            name: "Weekly Resource Allocation Grid",   domain: "Team Capacity & Resources", domainIndex: 3, description: "Who is on which project this week.",                          icon: "CalendarDays",    sortOrder: 26, seeded: false },
  { key: "bench",                 name: "Available / Bench Capacity Tracker", domain: "Team Capacity & Resources", domainIndex: 3, description: "Bench visibility by skill.",                                icon: "Armchair",        sortOrder: 27, seeded: false },
  { key: "overallocation",       name: "Over-Allocation & Workload Alerts", domain: "Team Capacity & Resources", domainIndex: 3, description: "Over-allocation alerts.",                                     icon: "Gauge",           sortOrder: 28, seeded: false },
  { key: "rate_cards",            name: "Role-Based Internal Cost & Billing Rate Cards", domain: "Team Capacity & Resources", domainIndex: 3, description: "Role × rate card.",                                icon: "Tags",            sortOrder: 29, seeded: false },
  { key: "utilization",          name: "Billable vs. Non-Billable Utilization", domain: "Team Capacity & Resources", domainIndex: 3, description: "Weekly utilization report.",                                icon: "BarChart3",       sortOrder: 30, seeded: false },
  { key: "freelancers",          name: "Freelancer / Subcontractor Roster",  domain: "Team Capacity & Resources", domainIndex: 3, description: "Freelancer roster.",                                          icon: "UserPlus",        sortOrder: 31, seeded: false },
  { key: "hiring_forecast",      name: "Hiring Need Forecast (Skill Gap)",   domain: "Team Capacity & Resources", domainIndex: 3, description: "Skill-gap-triggered hiring needs.",                          icon: "TrendingUp",      sortOrder: 32, seeded: false },

  // ── Domain 4: Time, Attendance & Leave (12) ──────────────────────────
  { key: "attendance",           name: "Daily Office / Remote Check-In & Out", domain: "Time, Attendance & Leave", domainIndex: 4, description: "Daily check-in/out.",                                         icon: "DoorOpen",        sortOrder: 33, seeded: false, kind: "attendance" },
  { key: "late_arrivals",        name: "Late Arrival & Early Departure",     domain: "Time, Attendance & Leave", domainIndex: 4, description: "Late-in / early-out tracker.",                                icon: "TimerReset",      sortOrder: 34, seeded: false, kind: "attendance_summary" },
  { key: "wfh_requests",         name: "Work-From-Home Request & Approval",  domain: "Time, Attendance & Leave", domainIndex: 4, description: "WFH requests.",                                               icon: "Home",           sortOrder: 35, seeded: false, kind: "leave" },
  { key: "leave_policy",         name: "Leave Policy & Annual Accrual",      domain: "Time, Attendance & Leave", domainIndex: 4, description: "Casual / Sick / Annual leave balances.",                     icon: "CalendarOff",     sortOrder: 36, seeded: false, kind: "leave_balance" },
  { key: "leave_requests",      name: "Leave Application & Approval Queue", domain: "Time, Attendance & Leave", domainIndex: 4, description: "Leave approval queue.",                                       icon: "CalendarCheck",  sortOrder: 37, seeded: false, kind: "leave" },
  { key: "holidays",              name: "Team Absence & Public Holiday Calendar", domain: "Time, Attendance & Leave", domainIndex: 4, description: "Holidays and team absences.",                              icon: "CalendarHeart",  sortOrder: 38, seeded: false, kind: "holidays" },
  { key: "timers",                name: "Task-Level Start/Stop Time Timer",   domain: "Time, Attendance & Leave", domainIndex: 4, description: "Per-task running timers.",                                  icon: "Timer",           sortOrder: 39, seeded: false },
  { key: "timesheets",            name: "Weekly Timesheet Entry Grid",        domain: "Time, Attendance & Leave", domainIndex: 4, description: "Billable / non-billable weekly grid.",                       icon: "TableProperties", sortOrder: 40, seeded: true  },
  { key: "timesheet_approval",  name: "Timesheet Submission & Manager Approval", domain: "Time, Attendance & Leave", domainIndex: 4, description: "Submitted timesheets awaiting approval.",                icon: "ClipboardCheck",  sortOrder: 41, seeded: false },
  { key: "missing_timesheets",  name: "Missing Timesheet Automated Reminders", domain: "Time, Attendance & Leave", domainIndex: 4, description: "Reminder queue for missing timesheets.",                icon: "BellRing",        sortOrder: 42, seeded: false },
  { key: "overtime",              name: "Overtime & Weekend Work Log",        domain: "Time, Attendance & Leave", domainIndex: 4, description: "OT and weekend log.",                                          icon: "Moon",           sortOrder: 43, seeded: false, kind: "attendance_summary" },
  { key: "monthly_attendance",  name: "Monthly Attendance Summary",         domain: "Time, Attendance & Leave", domainIndex: 4, description: "Feeds payroll directly.",                                     icon: "CalendarClock",  sortOrder: 44, seeded: false, kind: "attendance_summary" },

  // ── Domain 5: Invoicing, Expenses & Finance (16) ─────────────────────
  { key: "tm_invoices",          name: "Time & Materials Invoice Generator",  domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "T&M invoices from approved timesheets.",                icon: "Receipt",        sortOrder: 45, seeded: false },
  { key: "milestone_invoices",   name: "Fixed-Price Milestone Invoice",       domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "Milestone-based invoices.",                            icon: "FileCheck2",     sortOrder: 46, seeded: false },
  { key: "retainer_billing",     name: "Recurring Monthly Retainer Billing",  domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "Recurring retainer invoices.",                          icon: "RefreshCcw",     sortOrder: 47, seeded: false },
  { key: "invoice_pdfs",         name: "Branded PDF Invoice & Receipt Export", domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "Branded PDF exports.",                              icon: "FileBarChart",   sortOrder: 48, seeded: false },
  { key: "fx_rates",              name: "Multi-Currency Invoicing & FX Rate Log", domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "USD / EUR / BDT / etc. FX log.",                       icon: "DollarSign",     sortOrder: 49, seeded: false },
  { key: "ar_aging",              name: "Client Payment Recording & AR Aging",  domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "AR aging buckets.",                                    icon: "Hourglass",      sortOrder: 50, seeded: false },
  { key: "credit_notes",          name: "Credit Notes & Invoice Adjustments",  domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "Credit notes.",                                          icon: "FileMinus2",     sortOrder: 51, seeded: false },
  { key: "expense_claims",        name: "Employee Expense Claims & Receipt Upload", domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "Expense claim queue.",                              icon: "ReceiptText",    sortOrder: 52, seeded: false },
  { key: "expense_approval",     name: "Expense Approval & Reimbursement Queue", domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "Approval queue for expenses.",                     icon: "ClipboardCheck",  sortOrder: 53, seeded: false },
  { key: "ap_bills",              name: "Vendor & Subcontractor Bills (AP)",    domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "Accounts payable.",                                    icon: "Truck",          sortOrder: 54, seeded: false },
  { key: "recurring_bills",      name: "Office Recurring Bills",               domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "Rent / Internet / SaaS.",                              icon: "Repeat",         sortOrder: 55, seeded: false },
  { key: "petty_cash",            name: "Petty Cash Register & Daily Vouchers",  domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "Petty cash vouchers.",                                  icon: "Coins",          sortOrder: 56, seeded: false },
  { key: "bank_ledger",          name: "Bank & Cash Account Ledger + Recon",   domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "Bank ledger with reconciliation.",                       icon: "Landmark",       sortOrder: 57, seeded: false },
  { key: "chart_of_accounts",   name: "Chart of Accounts & Double-Entry",    domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "Simple double-entry journal.",                         icon: "BookText",       sortOrder: 58, seeded: false },
  { key: "project_profitability", name: "Project Profitability Report",         domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "Revenue − Labor − Expenses.",                          icon: "ChartPie",       sortOrder: 59, seeded: false },
  { key: "pnl",                   name: "Monthly P&L & Cash Flow Statement",     domain: "Invoicing, Expenses & Finance", domainIndex: 5, description: "Profit & Loss statement.",                             icon: "TrendingUp",     sortOrder: 60, seeded: false },

  // ── Domain 6: HR, Recruiting & Payroll (14) ───────────────────────────
  { key: "employees",            name: "Employee Master Directory",            domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "Personal / emergency / bank / NID / tax.",                 icon: "Users",           sortOrder: 61, seeded: true  },
  { key: "org_chart",             name: "Department, Designation & Reporting",  domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "Org chart and reporting hierarchy.",                    icon: "Network",         sortOrder: 62, seeded: false },
  { key: "job_openings",          name: "Job Opening & Candidate Pipeline (ATS)", domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "ATS Kanban.",                                          icon: "Briefcase",      sortOrder: 63, seeded: false },
  { key: "interviews",            name: "Interview Schedule & Scorecards",      domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "Interview evaluation.",                                   icon: "ClipboardList",  sortOrder: 64, seeded: false },
  { key: "offer_letters",         name: "Offer & Appointment Letter Generator", domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "Offer letter generator.",                                icon: "MailCheck",      sortOrder: 65, seeded: false },
  { key: "onboarding_checklists", name: "New Hire Onboarding Checklist",       domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "IT / Accounts / Docs onboarding.",                       icon: "ListTodo",       sortOrder: 66, seeded: false },
  { key: "probation",             name: "Probation Period & Confirmation",      domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "Probation tracking.",                                    icon: "CalendarClock",  sortOrder: 67, seeded: false },
  { key: "salary_structures",     name: "Salary Structure Templates",          domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "Basic / HRA / Medical / Conveyance.",                     icon: "SlidersHorizontal", sortOrder: 68, seeded: false },
  { key: "payroll_runs",          name: "Monthly Payroll Run",                  domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "Auto-pulls attendance / leave / OT / advances.",           icon: "Calculator",     sortOrder: 69, seeded: false },
  { key: "salary_advances",       name: "Salary Advances & Loan Deductions",    domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "Advances and loan deductions.",                          icon: "HandCoins",      sortOrder: 70, seeded: false },
  { key: "tax_pf",                name: "Tax / PF / Statutory Deduction Calc",  domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "Statutory deductions.",                                icon: "Landmark",       sortOrder: 71, seeded: false },
  { key: "payslips",              name: "Payslip PDF & Bank Salary Sheet",      domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "Payslip generation + bank sheet.",                     icon: "FileText",       sortOrder: 72, seeded: false },
  { key: "appraisals",            name: "Quarterly / Annual Appraisal Log",     domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "Performance appraisal + increment.",                    icon: "Star",           sortOrder: 73, seeded: false },
  { key: "offboarding",           name: "Resignation, KT & Final Settlement",   domain: "HR, Recruiting & Payroll",   domainIndex: 6, description: "Offboarding workflow.",                              icon: "DoorClosed",     sortOrder: 74, seeded: false },

  // ── Domain 7: Engineering, QA & Support (10) ─────────────────────────
  { key: "git_repos",             name: "Git Repository & Server Registry",      domain: "Engineering, QA & Support",  domainIndex: 7, description: "Dev / Staging / Prod registry.",                     icon: "GitBranch",      sortOrder: 75, seeded: false },
  { key: "releases",              name: "Release & Deployment Version Log",      domain: "Engineering, QA & Support",  domainIndex: 7, description: "Release version history.",                          icon: "Tags",           sortOrder: 76, seeded: false },
  { key: "credential_vault",      name: "Server Credentials & API Key Vault",    domain: "Engineering, QA & Support",  domainIndex: 7, description: "Encrypted credentials vault.",                    icon: "KeyRound",       sortOrder: 77, seeded: false },
  { key: "qa_checklists",         name: "Test Case & QA Checklist Manager",       domain: "Engineering, QA & Support",  domainIndex: 7, description: "QA checklists.",                                icon: "ClipboardCheck",  sortOrder: 78, seeded: false },
  { key: "bugs",                  name: "Bug & Defect Tracker",                   domain: "Engineering, QA & Support",  domainIndex: 7, description: "Severity / Priority / Env / Screenshots.",        icon: "Bug",            sortOrder: 79, seeded: false },
  { key: "support_tickets",      name: "Client Support Helpdesk & Ticketing",   domain: "Engineering, QA & Support",  domainIndex: 7, description: "Support ticket queue.",                          icon: "LifeBuoy",       sortOrder: 80, seeded: false },
  { key: "sla_timers",            name: "SLA Response & Resolution Timer",       domain: "Engineering, QA & Support",  domainIndex: 7, description: "SLA timers.",                                    icon: "Timer",          sortOrder: 81, seeded: false },
  { key: "it_admin_requests",    name: "Internal IT & Admin Support Requests",  domain: "Engineering, QA & Support",  domainIndex: 7, description: "IT helpdesk.",                                  icon: "Headset",        sortOrder: 82, seeded: false },
  { key: "kb_wiki",               name: "Internal Knowledge Base & SOP Wiki",     domain: "Engineering, QA & Support",  domainIndex: 7, description: "SOP wiki.",                                       icon: "BookOpen",       sortOrder: 83, seeded: false },
  { key: "post_mortems",          name: "Post-Mortem & Incident Root-Cause Log",  domain: "Engineering, QA & Support",  domainIndex: 7, description: "Incident post-mortems.",                          icon: "FileWarning",    sortOrder: 84, seeded: false },

  // ── Domain 8: IT Assets & Office Ops (8) ─────────────────────────────
  { key: "hardware_assets",      name: "Hardware Asset Register",                 domain: "IT Assets & Office Ops",     domainIndex: 8, description: "Laptops / Monitors / Phones / Serials.",          icon: "Laptop",         sortOrder: 85, seeded: false },
  { key: "asset_custody",        name: "Employee Asset Assignment & Return",      domain: "IT Assets & Office Ops",     domainIndex: 8, description: "Asset custody log.",                              icon: "Package",        sortOrder: 86, seeded: false },
  { key: "asset_repair",         name: "Hardware Repair, Maintenance & Warranty", domain: "IT Assets & Office Ops",     domainIndex: 8, description: "Repair and warranty tracker.",                  icon: "Wrench",         sortOrder: 87, seeded: false },
  { key: "software_subs",        name: "Software & Cloud Subscription Tracker",   domain: "IT Assets & Office Ops",     domainIndex: 8, description: "AWS / GitHub / JetBrains / AI tools.",          icon: "Cloud",          sortOrder: 88, seeded: false },
  { key: "domain_ssl",            name: "Domain Name & SSL Certificate Monitor",   domain: "IT Assets & Office Ops",     domainIndex: 8, description: "Expiry monitor.",                                icon: "Globe",          sortOrder: 89, seeded: false },
  { key: "cloud_cost",           name: "Cloud Cost Allocation by Project/Client", domain: "IT Assets & Office Ops",     domainIndex: 8, description: "Cloud spend allocation.",                          icon: "CloudRain",      sortOrder: 90, seeded: false },
  { key: "office_supplies",      name: "Office Supplies & Pantry Inventory",      domain: "IT Assets & Office Ops",     domainIndex: 8, description: "Pantry inventory.",                                icon: "Coffee",        sortOrder: 91, seeded: false },
  { key: "visitor_log",          name: "Meeting Room & Office Visitor Log",       domain: "IT Assets & Office Ops",     domainIndex: 8, description: "Visitor log.",                                     icon: "DoorOpen",      sortOrder: 92, seeded: false },

  // ── Domain 9: Document Vault & Compliance (8) ────────────────────────
  { key: "doc_repo",              name: "Central Document Repository",            domain: "Document Vault & Compliance", domainIndex: 9, description: "Folder tree + version history.",                icon: "Folder",         sortOrder: 93, seeded: false },
  { key: "employee_docs",        name: "Employee Document Vault",                 domain: "Document Vault & Compliance", domainIndex: 9, description: "CV / Certificates / Contracts / NDAs.",        icon: "FolderUser",     sortOrder: 94, seeded: false },
  { key: "legal_archive",        name: "Company Registration & Trade License",    domain: "Document Vault & Compliance", domainIndex: 9, description: "Trade license & tax filing archive.",         icon: "Archive",        sortOrder: 95, seeded: false },
  { key: "policies",              name: "Company Policies & Employee Handbook",   domain: "Document Vault & Compliance", domainIndex: 9, description: "Handbook with read acknowledgement.",            icon: "BookMarked",     sortOrder: 96, seeded: false },
  { key: "hr_letters",            name: "HR Letter Generator",                    domain: "Document Vault & Compliance", domainIndex: 9, description: "Experience / NOC / Salary certificate.",       icon: "Mail",           sortOrder: 97, seeded: false },
  { key: "license_log",          name: "Open-Source & Third-Party License Log",   domain: "Document Vault & Compliance", domainIndex: 9, description: "Open-source license log.",                     icon: "Scale",          sortOrder: 98, seeded: false },
  { key: "ip_handover",          name: "Client IP Handover & Code Ownership",     domain: "Document Vault & Compliance", domainIndex: 9, description: "IP handover records.",                          icon: "Copyright",     sortOrder: 99, seeded: false },
  { key: "doc_renewals",         name: "Document Expiry & Renewal Reminder",     domain: "Document Vault & Compliance", domainIndex: 9, description: "Renewal reminders.",                            icon: "AlarmClock",     sortOrder: 100, seeded: false },

  // ── Domain 10: Admin, RBAC & Dashboards (10) ─────────────────────────
  { key: "ceo_dashboard",        name: "Founder / CEO Command Dashboard",         domain: "Admin, RBAC & Dashboards",   domainIndex: 10, description: "Cash / Revenue / Projects / Staff.",             icon: "Crown",          sortOrder: 101, seeded: false },
  { key: "permission_matrix",    name: "Role & Granular Permission Matrix",       domain: "Admin, RBAC & Dashboards",   domainIndex: 10, description: "Module × Read/Create/Edit/Delete.",               icon: "Shield",         sortOrder: 102, seeded: false },
  { key: "user_accounts",        name: "User Account Management & 2FA",           domain: "Admin, RBAC & Dashboards",   domainIndex: 10, description: "User accounts + 2FA enforcement.",               icon: "UserCog",        sortOrder: 103, seeded: false },
  { key: "approvals",             name: "Multi-Level Approval Workflow Engine",    domain: "Admin, RBAC & Dashboards",   domainIndex: 10, description: "Leave / Expense / PO / Invoice approvals.",        icon: "GitMerge",       sortOrder: 104, seeded: false },
  { key: "notifications",         name: "Email / In-App / Slack Notification Center", domain: "Admin, RBAC & Dashboards", domainIndex: 10, description: "Notification center.",                          icon: "Bell",           sortOrder: 105, seeded: false },
  { key: "audit_trail",          name: "Immutable System Audit Trail",            domain: "Admin, RBAC & Dashboards",   domainIndex: 10, description: "Who changed what & when.",                      icon: "History",        sortOrder: 106, seeded: false, kind: "audit_log" },
  { key: "bulk_io",              name: "Bulk CSV/Excel Import & Export Engine",   domain: "Admin, RBAC & Dashboards",   domainIndex: 10, description: "Bulk import/export.",                            icon: "ArrowDownUp",    sortOrder: 107, seeded: false },
  { key: "report_builder",       name: "Custom Report Builder & Scheduled Mail",  domain: "Admin, RBAC & Dashboards",   domainIndex: 10, description: "Scheduled monthly email reports.",              icon: "FileBarChart",   sortOrder: 108, seeded: false },
  { key: "company_settings",    name: "Company Settings (Logo, Currency, FY)",   domain: "Admin, RBAC & Dashboards",   domainIndex: 10, description: "Company-wide settings.",                        icon: "Settings",       sortOrder: 109, seeded: false },
  { key: "system_health",       name: "System Health & DB Backup Console",       domain: "Admin, RBAC & Dashboards",   domainIndex: 10, description: "Health + backup monitor.",                     icon: "HeartPulse",     sortOrder: 110, seeded: false },
];

export function getModuleByKey(key: string): ModuleMeta | undefined {
  return MODULES.find((m) => m.key === key);
}

export function modulesByDomain(domainIndex: number): ModuleMeta[] {
  return MODULES.filter((m) => m.domainIndex === domainIndex).sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );
}
