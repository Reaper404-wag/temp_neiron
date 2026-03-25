import nodemailer from "nodemailer";

const transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "mail.hosting.reg.ru",
  port: parseInt(process.env.SMTP_PORT || "465"),
  secure: true,
  auth: {
    user: process.env.SMTP_USER || "noreply@eyetech.space",
    pass: process.env.SMTP_PASS || "",
  },
  pool: true,
  maxConnections: 3,
  connectionTimeout: 30000,
  greetingTimeout: 15000,
  socketTimeout: 60000,
});

// Wait for SMTP pool to be ready before sending
const ready = transport.verify().then(() => {
  console.log("[SMTP] Connection verified, ready to send");
}).catch((err: Error) => {
  console.error("[SMTP] Connection verification failed:", err.message);
});

export async function sendEmail({ to, subject, html }: { to: string; subject: string; html: string }) {
  console.log(`[EMAIL] Sending "${subject}" to ${to}...`);
  try {
    await ready;
    const from = process.env.SMTP_FROM || '"Нейрон" <noreply@eyetech.space>';
    const result = await transport.sendMail({ from, to, subject, html });
    console.log(`[EMAIL] Sent OK to ${to}, messageId: ${result.messageId}`);
    return result;
  } catch (err: any) {
    console.error(`[EMAIL] FAILED to send to ${to}:`, err.message || err);
    throw err;
  }
}
