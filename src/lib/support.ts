import { formatDay } from './format'

// The rules of the Help and support screens, apart from the screens so each is a plain test. They mirror the API's
// limits (finance-books-api/src/support): subject 3 to 120 characters, message up to 5000, an error id of letters,
// digits, dash and underscore. The server decides; this only saves a round trip.

export const SUBJECT_MIN = 3
export const SUBJECT_MAX = 120
export const MESSAGE_MAX = 5000
export const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

export type TicketCategory = 'QUESTION' | 'BUG' | 'ACCOUNT' | 'FEATURE' | 'OTHER'
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_USER' | 'RESOLVED' | 'CLOSED'

/** The kinds a person can pick, in the order shown. */
export const CATEGORIES: { value: TicketCategory; label: string }[] = [
  { value: 'QUESTION', label: 'support.cat_QUESTION' },
  { value: 'BUG', label: 'support.cat_BUG' },
  { value: 'ACCOUNT', label: 'support.cat_ACCOUNT' },
  { value: 'FEATURE', label: 'support.cat_FEATURE' },
  { value: 'OTHER', label: 'support.cat_OTHER' },
]

export const STATUS_LABEL: Record<TicketStatus, string> = {
  OPEN: 'support.st_OPEN',
  IN_PROGRESS: 'support.st_IN_PROGRESS',
  WAITING_USER: 'support.st_WAITING_USER',
  RESOLVED: 'support.st_RESOLVED',
  CLOSED: 'support.st_CLOSED',
}

export const STATUS_TONE: Record<TicketStatus, 'plain' | 'good' | 'warn' | 'info'> = {
  OPEN: 'info',
  IN_PROGRESS: 'warn',
  WAITING_USER: 'plain',
  RESOLVED: 'good',
  CLOSED: 'plain',
}

/** "T-0012" */
export const ticketRef = (number: number): string => `T-${String(number).padStart(4, '0')}`

/** A closed request takes no more replies (the person opens a new one). */
export const canReply = (status: TicketStatus): boolean => status !== 'CLOSED'

/** The five stars are asked for once, when a request is finished and not yet rated. */
export const canRate = (t: { status: TicketStatus; rating: number | null }): boolean => (t.status === 'RESOLVED' || t.status === 'CLOSED') && t.rating === null

/** Plain text only: control characters out (line breaks and tabs stay), trimmed. Same as the server. */
export const cleanText = (text: string): string => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n/g, '\n').trim()

export type NewTicketCheck =
  | { ok: true; value: { subject: string; message: string; requestId?: string } }
  | { ok: false; field: 'subject' | 'message' | 'requestId'; message: string }

/** Checks the form before it is sent. `message` is a translation key for the screen. */
export function checkNewTicket(input: { subject: string; message: string; requestId: string }): NewTicketCheck {
  const subject = cleanText(input.subject)
  const message = cleanText(input.message)
  const requestId = input.requestId.trim()
  if (subject.length < SUBJECT_MIN) return { ok: false, field: 'subject', message: 'support.subjectShort' }
  if (subject.length > SUBJECT_MAX) return { ok: false, field: 'subject', message: 'support.subjectLong' }
  if (message.length === 0) return { ok: false, field: 'message', message: 'support.messageEmpty' }
  if (message.length > MESSAGE_MAX) return { ok: false, field: 'message', message: 'support.messageLong' }
  if (requestId && !REQUEST_ID_PATTERN.test(requestId)) return { ok: false, field: 'requestId', message: 'support.idInvalid' }
  return { ok: true, value: { subject, message, ...(requestId ? { requestId } : {}) } }
}

/** "17 Nov 2026 · 09:44" for a message. */
export function whenText(iso: string): string {
  const d = new Date(iso)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${formatDay(iso)} · ${hh}:${mm}`
}
