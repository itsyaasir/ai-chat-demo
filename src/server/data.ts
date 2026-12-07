// A pretend shop's data, in memory. In a real app these are database queries; the tools
// (`tools.ts`) are the only code that reads them.

export interface Customer {
  id: string
  name: string
  phone: string
}

export interface Invoice {
  number: string
  customerId: string
  /** YYYY-MM-DD */
  date: string
  /** YYYY-MM-DD */
  dueDate: string
  total: number
  paid: number
}

export const CURRENCY = 'USD'

export const customers: Customer[] = [
  { id: 'c1', name: 'Amina Bakery', phone: '+1 555 0101' },
  { id: 'c2', name: 'Blue Lake Hotel', phone: '+1 555 0102' },
  { id: 'c3', name: 'Corner Café', phone: '+1 555 0103' },
  { id: 'c4', name: 'Corner Books', phone: '+1 555 0104' },
  { id: 'c5', name: 'Delta Logistics', phone: '+1 555 0105' },
]

/** Invoices over the last 120 days, dated relative to today so "this month" always has data. */
export const invoices: Invoice[] = Array.from({ length: 60 }, (_, index) => {
  const daysAgo = (index * 2) % 120
  const customer = customers[(index * 7) % customers.length]!
  const total = 80 + ((index * 137) % 900)
  // Every third invoice is unpaid, every fifth part-paid.
  const paid = index % 3 === 0 ? 0 : index % 5 === 0 ? Math.round(total / 2) : total
  return {
    number: `INV-${String(1000 + index)}`,
    customerId: customer.id,
    date: day(-daysAgo),
    dueDate: day(-daysAgo + 14),
    total,
    paid,
  }
})

/** Today plus `offset` days, as YYYY-MM-DD (UTC, to keep the demo simple). */
export function day(offset = 0): string {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}
