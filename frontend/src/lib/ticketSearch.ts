// Search matching shared by every ticket search box and picker.

/** Lowercased letters and digits only, so "CRM-114", "crm 114" and "crm114" compare equal. */
const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Whether a ticket key (e.g. "CRM-114") matches the query, also when it's typed
 * with different punctuation or case ("crm 114", "crm114") or partly ("114"). */
export function keyMatches(key: string, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  if (key.toLowerCase().includes(q)) return true
  const cq = compact(q)
  return cq.length > 0 && compact(key).includes(cq)
}

/** Matches a ticket by its title or its key. */
export function matchesTicketSearch(ticket: { key: string; title: string }, query: string): boolean {
  const q = query.trim().toLowerCase()
  return !q || ticket.title.toLowerCase().includes(q) || keyMatches(ticket.key, q)
}

/** Whether the query is a ticket key, e.g. "CRM-114", "crm 114" or "CRM114". */
export function isTicketKeyQuery(query: string): boolean {
  return /^[a-z][a-z0-9]*[\s_-]*\d+$/i.test(query.trim())
}
