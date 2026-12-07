// What the API sends. Mirrors finance-books-api (and the web's types/api.ts and types/engine.ts); the generated
// client replaces this later.
import type { AmountType } from '../calc'

export interface User {
  id: string
  email: string
  name: string
}

export interface Business {
  id: string
  ownerId: string
  name: string
  currency: string
  logoUrl?: string | null
  address?: string | null
  contactEmail?: string | null
  website?: string | null
  bankAccountName?: string | null
  bankAccountNumber?: string | null
  bankRoutingNumber?: string | null
  bankSwiftCode?: string | null
  bankBranch?: string | null
  defaultTerms?: string | null
  // two-letter country code; null = made before it existed (treated as Bangladesh)
  country?: string | null
  // books closed before this day; nothing dated earlier can change. Null = open.
  lockedBefore: string | null
}

export interface Account {
  id: string
  businessId?: string
  name: string
  totalIncome: number
  totalExpense: number
  balance: number
}

export type CategoryType = 'INCOME' | 'EXPENSE'
export interface Category {
  id: string
  businessId?: string
  createdAt?: string
  name: string
  type: CategoryType
  groupName: string | null
  isSystem: boolean
}

export interface Transaction {
  id: string
  accountId: string
  date: string
  memo: string | null
  counterparty: string | null
  amount: number
  type: CategoryType | null
  category: { id: string; name: string } | null
  runningBalance?: number
  receiptFileName?: string | null
  proofUrl?: string | null
  amountType?: AmountType | null
  amountInputs?: number[] | null
  invoiceId?: string | null
  ruleId?: string | null
  rowId?: string | null
  source?: { tableId: string; tableName: string } | null
}

export interface TransactionPage {
  items: Transaction[]
  total: number
  nextCursor: string | null
}

export interface Home {
  business: { id: string; name: string; currency: string; lockedBefore: string | null }
  balance: { moneyIn: number; moneyOut: number; balance: number }
  month: { start: string; moneyIn: number; moneyOut: number; net: number }
  recent: {
    id: string
    accountId: string
    date: string
    memo: string | null
    counterparty: string | null
    amount: number
    type: CategoryType
    category: { id: string; name: string } | null
    locked: boolean
  }[]
  overdueInvoices: { count: number; total: number }
  accounts: { id: string; name: string }[]
  tables: number
}

export interface CombinedDashboard {
  businesses: { businessId: string; businessName: string; currency: string; totalIncome: number; totalExpense: number; balance: number }[]
  byCurrency?: { currency: string; totalIncome: number; totalExpense: number; balance: number }[]
  mixedCurrencies?: boolean
}

// ---------- invoices ----------

export type InvoiceStatus = 'DRAFT' | 'SENT' | 'PAID' | 'OVERDUE' | 'CANCELLED'

export interface Client {
  id: string
  businessId?: string
  name: string
  address: string
  email: string | null
}

export interface InvoiceItem {
  id?: string
  position?: number
  description: string
  quantity: number
  rate: number
  amount?: number
}

export interface Invoice {
  id: string
  businessId: string
  clientId: string
  number: string
  issueDate: string
  terms: string
  dueDate: string
  subTotal: number
  total: number
  status: InvoiceStatus
  paidAt: string | null
  client: Client
  items?: InvoiceItem[]
}

export interface PostingConfig {
  invoices: { on: boolean; when: InvoiceStatus[] }
}
export interface PostingSaveResult {
  config: PostingConfig
  changes: { invoices: { posted: number; removed: number } }
}

// ---------- reports ----------

export interface StatementCategory {
  categoryId: string | null
  name: string
  total: number
  entries: number
}
export interface StatementGroup {
  name: string
  total: number
  entries: number
  categories: StatementCategory[]
}
export interface StatementSide {
  groups: StatementGroup[]
  total: number
  entries: number
}
export interface FundStatement {
  currency: string
  accountId: string | null
  from: string | null
  to: string | null
  moneyIn: StatementSide
  moneyOut: StatementSide
  balance: number
}

export interface MonthlyRow {
  month: string // 'YYYY-MM'
  moneyIn: number
  moneyOut: number
  net: number
  closingBalance: number
}
export interface MonthlyView {
  currency: string
  accountId: string | null
  start: string
  months: number
  openingBalance: number
  rows: MonthlyRow[]
  totals: { moneyIn: number; moneyOut: number; net: number }
}

// ---------- sharing ----------

export type AccessScope = 'BUSINESS' | 'TABLE'
export type AccessPermission = 'VIEW' | 'EDIT'
export interface AccessGrant {
  id: string
  businessId: string
  granteeId: string
  scope: AccessScope
  tableId: string | null
  tableName: string | null
  permission: AccessPermission
  expiresAt: string
  revokedAt: string | null
  grantee: { id: string; email: string; name: string }
  status: 'active' | 'expired' | 'revoked'
}

// ---------- the table engine ----------

export type FieldType = 'TEXT' | 'NUMBER' | 'MONEY' | 'DATE' | 'CHOICE' | 'TICK' | 'AUTO' | 'LINK' | 'LOOKUP' | 'ROLLUP' | 'FORMULA'
export type TableKind = 'TABLE' | 'LEDGER' | 'DOCUMENT'

export interface FieldFormat {
  decimals?: number
  dateFormat?: 'iso' | 'dmy' | 'mdy' | 'long'
  align?: 'left' | 'center' | 'right'
  thousands?: boolean
}

// What changing the type of a column would do (a preview: nothing is changed).
export interface TypeChangePreview {
  dryRun: true
  from: FieldType
  to: FieldType
  total: number
  empty: number
  converts: number
  lost: number
  samples: { rowNumber: number; value: string; reason: string }[]
  options?: string[]
}

export interface TableField {
  id: string
  name: string
  type: FieldType
  // CHOICE { options }, AUTO { prefix }, LINK { targetTableId, multiple }, LOOKUP { linkFieldId, fieldId },
  // ROLLUP { sourceTableId, viaFieldId, fieldId, how }, FORMULA { formula }
  config: Record<string, unknown>
  position?: number
  locked?: boolean
}

export type FnKind = 'sum' | 'avg' | 'count' | 'min' | 'max' | 'last' | 'formula'
export interface FnSpec {
  fn: FnKind
  formula?: string
}
export interface FnRow {
  id: string
  label: string
  cells: Record<string, FnSpec>
}

export interface ViewFilter {
  fieldId: string
  op: 'eq' | 'ne' | 'contains' | 'gt' | 'gte' | 'lt' | 'lte' | 'empty' | 'notempty' | 'in' | 'nin'
  value?: string | number | boolean | null | (string | number | boolean | null)[]
}
export interface ViewConfig {
  filters: ViewFilter[]
  sort: { fieldId: string; dir: 'asc' | 'desc' } | null
  hidden: string[]
  order: string[]
  widths: Record<string, number>
}
export interface TableViewInfo {
  id: string
  name: string
  shared: boolean
  config: ViewConfig
  position: number
}

export interface RuleConfig {
  amountFieldId: string
  dateFieldId: string | null
  direction: 'IN' | 'OUT'
  conditions: ViewFilter[]
  category: string
  description: string
}
export interface TableRule {
  id: string
  enabled: boolean
  config: RuleConfig
}

export interface EngineTable {
  id: string
  name: string
  kind: TableKind
  color: string | null
  position?: number
  templateKey?: string | null
  rowCount: number
  // false for someone who was given this table to look at only
  canEdit: boolean
  // false for someone who may change rows but not the columns, rules or function rows
  canDesign: boolean
  fnRows?: FnRow[]
  fields: TableField[]
  views?: TableViewInfo[]
  rules: TableRule[]
}

export interface EngineCell {
  v: string | number | boolean | null
  e?: string
  ids?: string[]
}
export interface EngineRow {
  id: string
  number: number
  version: number
  // raw values by column id; link columns hold the ids of the linked rows
  values: Record<string, unknown>
  // worked-out columns (formula, lookup, rollup, auto number) and the names shown for links
  cells: Record<string, EngineCell>
}
export interface EngineRows {
  total: number
  offset: number
  rows: EngineRow[]
}
export interface EngineSummary {
  rows: { id: string; label: string; cells: Record<string, { v: string | number | boolean | null; e?: string }> }[]
}
export type FormulaPreview =
  | { ok: true; value: string | number | boolean | null; explain: string; sample: number | null }
  | { ok: false; error: string; explain?: string }
// A row that matches a rule but cannot post (no usable date, or a worked-out error). `amount` is what is waiting.
export interface BlockedRow {
  rowId: string
  number: number
  label: string
  reason: 'date' | 'error'
  amount: number | null
}
export interface RulePreview {
  posting: number
  of: number
  total: number
  blocked: number
  // up to 50 of the blocked rows (`blocked` is always the full count); older servers leave it out
  blockedRows?: BlockedRow[]
}
export interface RuleSaveResult {
  rule: { id: string; tableId: string; enabled: boolean; config: RuleConfig }
  changes: { posted: number; updated: number; removed: number }
}
export interface TemplateInfo {
  key: string
  name: string
  description: string
  tables: string[]
}

// ---------- the app's own ----------

export interface TokenPair {
  accessToken: string
  refreshToken: string
  refreshExpiresAt: string
  user: User
}

export interface DeviceSession {
  id: string
  deviceName: string | null
  platform: string | null
  signedInAt: string
  lastUsedAt: string | null
  expiresAt: string
}

// ---------- help and support (the person's own requests) ----------

export interface MyTicket {
  id: string
  number: number
  subject: string
  category: 'QUESTION' | 'BUG' | 'ACCOUNT' | 'FEATURE' | 'OTHER'
  status: 'OPEN' | 'IN_PROGRESS' | 'WAITING_USER' | 'RESOLVED' | 'CLOSED'
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'
  lastMessageAt: string
  lastMessageBy: 'USER' | 'STAFF'
  userUnread: boolean
  rating: number | null
  createdAt: string
  closedAt: string | null
}

export interface MyTicketDetail extends MyTicket {
  messages: { id: string; authorName: string; authorKind: 'USER' | 'STAFF' | 'SYSTEM'; body: string; createdAt: string }[]
}

/** What GET /meta says that everyone may see: a banner, a maintenance message, the support address. */
export interface Notice {
  announcement: { text: string; level: 'info' | 'warning' | 'critical' } | null
  maintenance: string | null
  supportEmail: string | null
}
