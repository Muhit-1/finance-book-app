import { canRate, canReply, checkNewTicket, cleanText, MESSAGE_MAX, STATUS_LABEL, STATUS_TONE, SUBJECT_MAX, ticketRef, whenText } from './support'

describe('ticket rules', () => {
  it('writes a request number', () => expect(ticketRef(12)).toBe('T-0012'))

  it('takes no reply on a closed request', () => {
    expect(canReply('OPEN')).toBe(true)
    expect(canReply('RESOLVED')).toBe(true)
    expect(canReply('CLOSED')).toBe(false)
  })

  it('asks for stars once, when the request is finished', () => {
    expect(canRate({ status: 'RESOLVED', rating: null })).toBe(true)
    expect(canRate({ status: 'CLOSED', rating: null })).toBe(true)
    expect(canRate({ status: 'RESOLVED', rating: 4 })).toBe(false)
    expect(canRate({ status: 'OPEN', rating: null })).toBe(false)
  })

  it('has a word and a colour for every status', () => {
    for (const s of ['OPEN', 'IN_PROGRESS', 'WAITING_USER', 'RESOLVED', 'CLOSED'] as const) {
      expect(STATUS_LABEL[s]).toMatch(/^support\.st_/)
      expect(STATUS_TONE[s]).toBeDefined()
    }
  })
})

describe('cleanText', () => {
  it('takes out control characters, keeps line breaks, trims', () => {
    expect(cleanText('  hi\u0000 there\u0007\r\nnext  ')).toBe('hi there\nnext')
  })
})

describe('checkNewTicket', () => {
  const ok = { subject: 'Cannot log in', message: 'Help please', requestId: '' }

  it('accepts a good request and leaves out an empty error id', () => {
    expect(checkNewTicket(ok)).toEqual({ ok: true, value: { subject: 'Cannot log in', message: 'Help please' } })
    expect(checkNewTicket({ ...ok, requestId: ' a4f1c9d2-77 ' })).toMatchObject({ ok: true, value: { requestId: 'a4f1c9d2-77' } })
  })

  it('says which box is wrong, with a key for the words', () => {
    expect(checkNewTicket({ ...ok, subject: ' hi ' })).toEqual({ ok: false, field: 'subject', message: 'support.subjectShort' })
    expect(checkNewTicket({ ...ok, subject: 'x'.repeat(SUBJECT_MAX + 1) })).toMatchObject({ field: 'subject', message: 'support.subjectLong' })
    expect(checkNewTicket({ ...ok, message: ' \u0000 ' })).toMatchObject({ field: 'message', message: 'support.messageEmpty' })
    expect(checkNewTicket({ ...ok, message: 'x'.repeat(MESSAGE_MAX + 1) })).toMatchObject({ field: 'message', message: 'support.messageLong' })
    expect(checkNewTicket({ ...ok, requestId: 'bad id!' })).toMatchObject({ field: 'requestId', message: 'support.idInvalid' })
  })
})

describe('whenText', () => {
  it('shows the day and the time', () => {
    expect(whenText('2026-11-17T09:44:00')).toMatch(/2026 · 09:44$/)
  })
})
