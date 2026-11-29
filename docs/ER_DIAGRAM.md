# ER Diagram — Office ERP with Dynamic Columns

```mermaid
erDiagram
    User ||--o{ UserViewPreference : owns
    User ||--o{ AuditLog : triggers
    Module ||--o{ ColumnDefinition : declares
    Module ||--o{ UserViewPreference : customized-by
    UserViewPreference }o--|| Module : references
    UserViewPreference }o--|| User : belongs-to

    Employee ||--o{ Timesheet : logs
    Client ||--o{ Project : owns
    Project ||--o{ Task : contains
    Project ||--o{ Timesheet : bills
    Employee ||--o{ Timesheet : authors
    Task ||--o{ Timesheet : tracks

    User {
      string id PK
      string email UK
      string name
      string role "SUPER_ADMIN|FINANCE|HR|PM|DEVELOPER|GUEST"
      string status
      datetime createdAt
      datetime updatedAt
    }

    Module {
      string id PK
      string key UK "e.g. employees"
      string name "Human-readable"
      string domain "1..10"
      string description
      int    sortOrder
      boolean active
    }

    ColumnDefinition {
      string id PK
      string moduleId FK
      string key "e.g. fullName"
      string label
      string type "string|number|date|currency|enum|bool"
      boolean visibleByDefault
      int    defaultOrder
      int    defaultWidth
      boolean sortable
      boolean filterable
      string pinSide "none|left|right"
    }

    UserViewPreference {
      string id PK
      string userId FK
      string moduleId FK
      string moduleKey "denormalized for fast lookup"
      text   config "JSON: visible[], order[], widths{}, pinned{}, sortBy, sortDir, filters{}"
      datetime createdAt
      datetime updatedAt
    }

    AuditLog {
      string id PK
      string userId FK
      string action
      string entity
      string entityId
      text   before
      text   after
      datetime createdAt
    }

    Employee {
      string id PK
      string employeeCode UK
      string fullName
      string department
      string designation
      date   joinDate
      decimal baseSalary
      string status
      datetime createdAt
      datetime updatedAt
      boolean isDeleted
      boolean activeStatus
    }

    Client {
      string id PK
      string clientCode UK
      string companyName
      string contactPerson
      string email
      string phone
      string country
      string status
      decimal creditLimit
      datetime createdAt
      datetime updatedAt
      boolean isDeleted
    }

    Project {
      string id PK
      string projectCode UK
      string projectName
      string clientId FK
      string billingModel "FixedBid|T&M|Retainer|Internal"
      decimal budgetAmount
      decimal hoursBudget
      string status
      date   startDate
      date   endDate
      datetime createdAt
      datetime updatedAt
      boolean isDeleted
    }

    Task {
      string id PK
      string projectId FK
      string title
      string status "Todo|InProgress|Review|QA|Done"
      string priority "Low|Medium|High|Critical"
      string assigneeId FK
      decimal estimateHours
      decimal actualHours
      date   dueDate
      datetime createdAt
      datetime updatedAt
      boolean isDeleted
    }

    Timesheet {
      string id PK
      string employeeId FK
      string projectId FK
      string taskId FK
      date   entryDate
      decimal hours
      string billable
      string notes
      string status "Draft|Submitted|Approved|Rejected"
      datetime createdAt
      datetime updatedAt
      boolean isDeleted
    }
```
