import * as z from 'zod'
import type { Permission } from '../shared/types.ts'
import { CURRENCY, customers, invoices } from './data.ts'

// Step 2: the tools. The model never writes SQL or sees the database. It gets a short list of
// read-only functions, each with a description and an input schema, and calls the ones it needs.
// Each tool wraps a query the app already has, so the AI sees what the screens see.

export interface AiTool<Input extends z.ZodType = z.ZodType> {
  /** The name the model calls: letters, digits and `_`. */
  name: string
  /** Offered only to users who hold it: the model can't call a tool it is never shown. */
  permission: Permission
  /** What the chat shows once it ran. */
  label: string
  /** What the model reads to pick the tool. Say what it returns and its limits. */
  description: string
  input: Input
  run(input: z.output<Input>): unknown
}

function defineTool<Input extends z.ZodType>(tool: AiTool<Input>): AiTool<Input> {
  return tool
}

const MAX_PERIOD_DAYS = 366

const salesSummary = defineTool({
  name: 'sales_summary',
  permission: 'sales:view',
  label: 'Checked sales',
  description:
    `Sales between two days (both included, at most ${MAX_PERIOD_DAYS} days): number of ` +
    `invoices, total invoiced, paid and still owed, and the top 5 customers by sales. ` +
    `Amounts are in ${CURRENCY}.`,
  input: z
    .object({
      from: z.iso.date().describe('First day, YYYY-MM-DD'),
      to: z.iso.date().describe('Last day, YYYY-MM-DD (included)'),
    })
    // A refusal the model reads and can act on: it splits the period instead of guessing.
    .refine(period => period.from <= period.to, '`from` must not be after `to`')
    .refine(
      period => daysBetween(period.from, period.to) < MAX_PERIOD_DAYS,
      `A period can be at most ${MAX_PERIOD_DAYS} days: call once per year and say so.`
    ),
  run({ from, to }) {
    const matching = invoices.filter(invoice => invoice.date >= from && invoice.date <= to)
    const byCustomer = new Map<string, number>()
    for (const invoice of matching) {
      byCustomer.set(invoice.customerId, (byCustomer.get(invoice.customerId) ?? 0) + invoice.total)
    }
    const total = sum(matching.map(invoice => invoice.total))
    const paid = sum(matching.map(invoice => invoice.paid))
    return {
      period: { from, to },
      currency: CURRENCY,
      invoices: matching.length,
      total,
      paid,
      owed: total - paid,
      topCustomers: [...byCustomer]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([id, sales]) => ({ customer: customerName(id), sales })),
    }
  },
})

const findCustomer = defineTool({
  name: 'find_customer',
  permission: 'customers:view',
  label: 'Looked up a customer',
  description:
    'Finds one customer by name and returns their contact details and what they owe. ' +
    'When several match, returns `found: false` with `candidates`: ask the user which one.',
  input: z.object({ search: z.string().trim().min(1).max(100) }),
  run({ search }) {
    const term = search.toLowerCase()
    const matches = customers.filter(customer => customer.name.toLowerCase().includes(term))
    // Never pick for the user: an ambiguous name comes back as a list to choose from.
    if (matches.length !== 1) {
      return { found: false, candidates: matches.map(customer => customer.name) }
    }
    const customer = matches[0]!
    const theirs = invoices.filter(invoice => invoice.customerId === customer.id)
    return {
      found: true,
      customer: { name: customer.name, phone: customer.phone },
      currency: CURRENCY,
      invoices: theirs.length,
      owed: sum(theirs.map(invoice => invoice.total - invoice.paid)),
    }
  },
})

const unpaidInvoices = defineTool({
  name: 'unpaid_invoices',
  permission: 'sales:view',
  label: 'Listed unpaid invoices',
  description:
    'Invoices not fully paid, oldest due date first, up to `limit`. `page` says how many there ' +
    'are in all; `totalOwed` always covers every unpaid invoice, not only those listed.',
  input: z.object({
    limit: z.number().int().min(1).max(25).default(10).describe('Invoices to list'),
  }),
  run({ limit }) {
    const unpaid = invoices
      .filter(invoice => invoice.paid < invoice.total)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    const listed = unpaid.slice(0, limit)
    return {
      currency: CURRENCY,
      totalOwed: sum(unpaid.map(invoice => invoice.total - invoice.paid)),
      // Tells the model the list is partial, so it says so instead of adding it up.
      page: { returned: listed.length, matched: unpaid.length, more: unpaid.length > limit },
      invoices: listed.map(invoice => ({
        number: invoice.number,
        customer: customerName(invoice.customerId),
        dueDate: invoice.dueDate,
        owed: invoice.total - invoice.paid,
      })),
    }
  },
})

export const AI_TOOLS: readonly AiTool[] = [salesSummary, findCustomer, unpaidInvoices]

/** The tools one user may call. */
export function availableTools(permissions: readonly Permission[]): AiTool[] {
  return AI_TOOLS.filter(tool => permissions.includes(tool.permission))
}

/** Tool name → label, for the chat's "Checked sales" lines. */
export const TOOL_LABELS = Object.fromEntries(AI_TOOLS.map(tool => [tool.name, tool.label]))

function customerName(id: string) {
  return customers.find(customer => customer.id === id)?.name ?? 'Unknown customer'
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0)
}

function daysBetween(from: string, to: string) {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000
}
