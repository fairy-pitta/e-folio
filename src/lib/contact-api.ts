// Server side of the contact form. Lives in src/ (not functions/) so that
// `astro check` type-checks it and vitest can exercise it without the
// Workers runtime; functions/api/contact.ts is only a thin adapter.

// mail-hub (fairy-pitta/mail-hub) is the account's mail Worker: it holds the
// Resend key and logs every send. Reached through the Service Binding MAIL in
// wrangler.toml; it has no public address.
export interface MailHubMessage {
  from: string
  to: string | string[]
  subject: string
  text?: string
  html?: string
  replyTo?: string | string[]
  // Pages ignores a binding's props, so the caller names itself for mail-hub's log.
  app?: string
}

export interface MailHub {
  send(message: MailHubMessage): Promise<{ id: string }>
}

export interface ContactEnv {
  MAIL?: MailHub
  // Where submissions are delivered. A Cloudflare Pages secret, so the
  // owner's personal address stays out of this public repository.
  CONTACT_TO?: string
}

export interface ParsedContact {
  name: string
  email: string
  message: string
}

// singbirds.net is not a verified Resend domain any more (and expires 2026-10-25).
export const CONTACT_FROM = "contact@fairy-pitta.net"

export const FIELD_LIMITS = { name: 200, email: 320, message: 10000 } as const

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export function parseContact(raw: unknown): ParsedContact | null {
  if (typeof raw !== "object" || raw === null) return null
  const { name, email, message } = raw as Record<string, unknown>
  if (typeof name !== "string" || typeof email !== "string" || typeof message !== "string") return null

  const parsed: ParsedContact = { name: name.trim(), email: email.trim(), message: message.trim() }
  if (!parsed.name || !parsed.message) return null
  if (!EMAIL_PATTERN.test(parsed.email)) return null
  if (parsed.name.length > FIELD_LIMITS.name) return null
  if (parsed.email.length > FIELD_LIMITS.email) return null
  if (parsed.message.length > FIELD_LIMITS.message) return null
  return parsed
}

// The visitor's text ends up inside an HTML mail body, so it has to be escaped.
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

export function buildMessage(contact: ParsedContact, to: string): MailHubMessage {
  return {
    app: "e-folio",
    from: CONTACT_FROM,
    to,
    replyTo: contact.email,
    subject: `New contact form submission from ${contact.name}`,
    html: [
      `<p><strong>Name:</strong> ${escapeHtml(contact.name)}</p>`,
      `<p><strong>Email:</strong> ${escapeHtml(contact.email)}</p>`,
      `<p><strong>Message:</strong><br/>${escapeHtml(contact.message).replace(/\n/g, "<br/>")}</p>`,
    ].join("\n"),
    text: [`Name: ${contact.name}`, `Email: ${contact.email}`, "", contact.message].join("\n"),
  }
}

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

// Same origin as the page, so no CORS headers are needed.
export async function handleContactRequest(request: Request, env: ContactEnv): Promise<Response> {
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return jsonResponse({ success: false, error: "invalid-json" }, 400)
  }

  const contact = parseContact(raw)
  if (!contact) return jsonResponse({ success: false, error: "invalid-payload" }, 400)

  if (!env.MAIL || !env.CONTACT_TO) return jsonResponse({ success: false, error: "not-configured" }, 500)

  try {
    await env.MAIL.send(buildMessage(contact, env.CONTACT_TO))
  } catch (error) {
    // mail-hub refused (wrong sender, hourly limit) or Resend did; the reason is in mail-hub's log.
    console.error("contact: mail-hub did not send", error)
    return jsonResponse({ success: false, error: "upstream-rejected" }, 502)
  }

  return jsonResponse({ success: true }, 200)
}
