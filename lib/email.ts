import { resolve4, resolve6, resolveMx } from "node:dns/promises"
import nodemailer from "nodemailer"
import { logger } from "./logger"

const DOMAIN_TYPOS: Record<string, string> = {
  "gmail.con": "gmail.com",
  "gamil.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gnail.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.om": "gmail.com",
  "yahoo.con": "yahoo.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yhoo.com": "yahoo.com",
  "hotmail.con": "hotmail.com",
  "hotmal.com": "hotmail.com",
  "hotmial.com": "hotmail.com",
  "outlook.con": "outlook.com",
  "outlok.com": "outlook.com",
  "outllok.com": "outlook.com",
  "icloud.con": "icloud.com",
  "icoud.com": "icloud.com",
  "proton.con": "proton.me",
  "protonmail.con": "protonmail.com",
}

export async function validateEmailDeliverability(email: string): Promise<string | null> {
  const at = email.lastIndexOf("@")
  if (at < 1) return "Enter a valid email address."
  const domain = email.slice(at + 1).trim().toLowerCase()
  if (!domain || !domain.includes(".") || domain.endsWith(".")) {
    return "Enter a valid email domain."
  }

  const suggestion = DOMAIN_TYPOS[domain] ?? (domain.endsWith(".con") ? `${domain.slice(0, -4)}.com` : undefined)
  if (suggestion) {
    return `Check your email domain: "${domain}" looks like a typo. Did you mean "${suggestion}"?`
  }

  try {
    const mx = await resolveMx(domain)
    if (mx.length === 1 && !mx[0].exchange) {
      return `The email domain "${domain}" does not accept mail.`
    }
    if (mx.length > 0) return null
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === "ENOTFOUND") {
      return `The email domain "${domain}" does not exist. Please check your email address.`
    }
    if (code !== "ENODATA") return null
  }

  try {
    const [v4, v6] = await Promise.allSettled([resolve4(domain), resolve6(domain)])
    const hasAddress = (v4.status === "fulfilled" && v4.value.length > 0) ||
      (v6.status === "fulfilled" && v6.value.length > 0)
    if (!hasAddress) {
      return `The email domain "${domain}" cannot receive mail. Please check your email address.`
    }
  } catch {
    return null
  }
  return null
}

type EmailOptions = {
  to: string
  subject: string
} & ({ html: string } | { text: string })

export async function sendEmail(options: EmailOptions): Promise<boolean> {
  const host = process.env.SMTP_HOST?.trim()
  if (!host) {
    logger.warn("SMTP_HOST is not configured; skipping email delivery")
    return false
  }

  const from = process.env.EMAIL_FROM?.trim()
  const user = process.env.SMTP_USER?.trim()
  const pass = process.env.SMTP_PASSWORD?.trim()
  const port = Number(process.env.SMTP_PORT?.trim() || "587")
  const secureSetting = process.env.SMTP_SECURE?.trim().toLowerCase()
  if (!from || Boolean(user) !== Boolean(pass) || !Number.isInteger(port) || port < 1 || port > 65535 ||
      (secureSetting && secureSetting !== "true" && secureSetting !== "false")) {
    logger.warn("SMTP configuration is incomplete or invalid")
    return false
  }

  const secure = secureSetting ? secureSetting === "true" : port === 465
  try {
    const transport = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: user && pass ? { user, pass } : undefined,
      dnsTimeout: 10000,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000,
    })
    const result = await transport.sendMail({ from, ...options })
    return result.accepted.length > 0
  } catch (error) {
    const { code, responseCode } = error as { code?: string; responseCode?: number }
    logger.warn("SMTP delivery failed", { code, responseCode })
    return false
  }
}

export function getRegistrationConfirmationEmail(data: {
  name: string
  applicationType: string
  registrationId: string
}): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #7f1d1d; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9fafb; }
          .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
          .button { display: inline-block; padding: 12px 24px; background-color: #7f1d1d; color: white; text-decoration: none; border-radius: 4px; margin: 20px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>APTSAICUF Registration Confirmation</h1>
          </div>
          <div class="content">
            <h2>Dear ${data.name},</h2>
            <p>Thank you for registering with APTSAICUF! We're excited to have you join our community.</p>
            
            <p><strong>Registration Details:</strong></p>
            <ul>
              <li>Registration ID: <strong>${data.registrationId}</strong></li>
              <li>Application Type: <strong>${data.applicationType === 'membership' ? 'Membership' : 'Leadership'}</strong></li>
              <li>Status: <strong>Pending Review</strong></li>
            </ul>

            <p>Your application is currently under review. Our team will get back to you within 3-5 business days.</p>

            <p>In the meantime, feel free to:</p>
            <ul>
              <li>Explore our upcoming events</li>
              <li>Learn more about our programs and initiatives</li>
              <li>Connect with us on social media</li>
            </ul>

            <a href="https://aptsaicuf.com/events" class="button">View Upcoming Events</a>

            <p>If you have any questions, please don't hesitate to contact us at info@aptsaicuf.org</p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} APTSAICUF. All rights reserved.</p>
            <p>Empowering students through faith, justice, and leadership since 1924.</p>
          </div>
        </div>
      </body>
    </html>
  `
}

export function getNewsletterWelcomeEmail(): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #3b82f6; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9fafb; }
          .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Welcome to APTSAICUF Newsletter!</h1>
          </div>
          <div class="content">
            <h2>Thank you for subscribing!</h2>
            <p>You've successfully subscribed to the APTSAICUF newsletter.</p>
            
            <p>You'll now receive:</p>
            <ul>
              <li>Updates on upcoming events and activities</li>
              <li>Leadership training opportunities</li>
              <li>Success stories from our community</li>
              <li>Important announcements</li>
            </ul>

            <p>Stay connected with us and be part of our mission to empower students across Andhra Pradesh and Telangana!</p>
          </div>
          <div class="footer">
            <p>To unsubscribe, email <a href="mailto:info@aptsaicuf.com">info@aptsaicuf.com</a>.</p>
            <p>&copy; ${new Date().getFullYear()} APTSAICUF. All rights reserved.</p>
          </div>
        </div>
      </body>
    </html>
  `
}
