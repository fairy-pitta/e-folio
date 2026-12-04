import { describe, it, expect, vi } from 'vitest'
import {
  CONTACT_FROM,
  FIELD_LIMITS,
  parseContact,
  buildMessage,
  handleContactRequest,
  type MailHub,
  type MailHubMessage,
} from './contact-api'

const TO = 'owner@example.com'

const valid = { name: 'Ada', email: 'ada@example.com', message: 'Hello there' }

function postRequest(body: unknown): Request {
  return new Request('https://fairy-pitta.net/api/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

// Stands in for the mail-hub binding; never sends mail.
function fakeHub(fail?: Error) {
  const send = vi.fn(async (_message: MailHubMessage) => {
    if (fail) throw fail
    return { id: 'mail_1' }
  })
  return { hub: { send } satisfies MailHub, send }
}

describe('parseContact', () => {
  it('test_parse_contact_with_valid_payload_returns_trimmed_fields', () => {
    expect(parseContact({ name: '  Ada  ', email: ' ada@example.com ', message: ' hi ' })).toEqual({
      name: 'Ada',
      email: 'ada@example.com',
      message: 'hi',
    })
  })

  it('test_parse_contact_with_blank_message_returns_null', () => {
    expect(parseContact({ ...valid, message: '   ' })).toBeNull()
  })

  it('test_parse_contact_with_invalid_email_returns_null', () => {
    expect(parseContact({ ...valid, email: 'not-an-email' })).toBeNull()
  })

  it('test_parse_contact_with_non_string_field_returns_null', () => {
    expect(parseContact({ ...valid, name: 42 })).toBeNull()
  })

  it('test_parse_contact_with_oversized_message_returns_null', () => {
    expect(parseContact({ ...valid, message: 'x'.repeat(FIELD_LIMITS.message + 1) })).toBeNull()
  })

  it('test_parse_contact_with_non_object_returns_null', () => {
    expect(parseContact(null)).toBeNull()
    expect(parseContact('Ada')).toBeNull()
  })
})

describe('buildMessage', () => {
  it('test_build_message_uses_fairy_pitta_sender_and_visitor_reply_to', () => {
    const message = buildMessage(valid, TO)
    expect(message.app).toBe('e-folio')
    expect(message.from).toBe('contact@fairy-pitta.net')
    expect(message.to).toBe(TO)
    expect(message.replyTo).toBe('ada@example.com')
    expect(message.subject).toContain('Ada')
    expect(message.text).toContain('Hello there')
  })

  it('test_build_message_with_html_in_message_returns_escaped_markup', () => {
    const message = buildMessage({ ...valid, message: '<script>alert(1)</script>' }, TO)
    expect(message.html).not.toContain('<script>')
    expect(message.html).toContain('&lt;script&gt;')
  })

  it('test_build_message_with_newlines_returns_line_breaks', () => {
    expect(buildMessage({ ...valid, message: 'a\nb' }, TO).html).toContain('a<br/>b')
  })
})

describe('handleContactRequest', () => {
  it('test_handle_contact_request_with_valid_payload_sends_through_mail_hub', async () => {
    const { hub, send } = fakeHub()
    const response = await handleContactRequest(postRequest(valid), { MAIL: hub, CONTACT_TO: TO })

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ success: true })
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0]?.[0]).toMatchObject({ from: CONTACT_FROM, to: TO, replyTo: 'ada@example.com' })
  })

  it('test_handle_contact_request_with_invalid_payload_returns_400_without_sending', async () => {
    const { hub, send } = fakeHub()
    const response = await handleContactRequest(postRequest({ name: '', email: 'x', message: '' }), { MAIL: hub, CONTACT_TO: TO })

    expect(response.status).toBe(400)
    expect(send).not.toHaveBeenCalled()
  })

  it('test_handle_contact_request_with_malformed_json_returns_400', async () => {
    const { hub, send } = fakeHub()
    const response = await handleContactRequest(postRequest('{not json'), { MAIL: hub, CONTACT_TO: TO })

    expect(response.status).toBe(400)
    expect(send).not.toHaveBeenCalled()
  })

  it('test_handle_contact_request_without_mail_binding_returns_500', async () => {
    const response = await handleContactRequest(postRequest(valid), { CONTACT_TO: TO })

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toMatchObject({ error: 'not-configured' })
  })

  it('test_handle_contact_request_without_recipient_returns_500', async () => {
    const { hub, send } = fakeHub()
    const response = await handleContactRequest(postRequest(valid), { MAIL: hub })

    expect(response.status).toBe(500)
    expect(send).not.toHaveBeenCalled()
  })

  it('test_handle_contact_request_when_mail_hub_refuses_returns_502_without_details', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const refusal = Object.assign(new Error('owner@example.com sent 50 messages in the last hour'), { mailHub: true, code: 'rate_limited' })
    const { hub } = fakeHub(refusal)
    const response = await handleContactRequest(postRequest(valid), { MAIL: hub, CONTACT_TO: TO })

    expect(response.status).toBe(502)
    const text = await response.text()
    expect(JSON.parse(text)).toMatchObject({ success: false, error: 'upstream-rejected' })
    expect(text).not.toContain('owner@example.com')
  })
})
