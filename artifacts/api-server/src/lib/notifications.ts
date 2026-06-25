import { db } from "@workspace/db";
import { notificationsTable, beneficiariesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "./logger";
import nodemailer from "nodemailer";

export interface NotificationPayload {
  event: "recovery_triggered" | "recovery_package_released";
  vaultId: number;
  vaultName: string;
  beneficiaryName: string;
  beneficiaryId: number;
  triggeredAt: string;
  descriptor: string | null;
  bitcoinAddress: string | null;
  packageId?: number;
}

function getSmtpTransport(): nodemailer.Transporter | null {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) return null;

  const portNum = parseInt(port || "587", 10);
  const secure = portNum === 465;

  return nodemailer.createTransport({
    host,
    port: portNum,
    secure,
    auth: { user, pass },
  });
}

async function sendWebhook(
  url: string,
  payload: NotificationPayload
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Continuum-Protocol/1.0",
        "X-Continuum-Event": payload.event,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}: ${res.statusText}` };
    }
    return { ok: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  }
}

function buildEmailHtml(payload: NotificationPayload): string {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family:monospace;background:#0a0a0a;color:#e5e5e5;padding:32px;max-width:600px;">
  <div style="border:1px solid #f97316;padding:24px;border-radius:4px;">
    <h2 style="color:#f97316;margin:0 0 16px;">⚡ Continuum Inheritance Alert</h2>
    <p style="margin:0 0 8px;">Dear <strong>${payload.beneficiaryName}</strong>,</p>
    <p>A recovery package has been released for vault <strong>"${payload.vaultName}"</strong> (ID: ${payload.vaultId}).</p>
    <table style="border-collapse:collapse;width:100%;margin:16px 0;">
      <tr><td style="padding:6px 12px;border:1px solid #333;color:#a1a1a1;">Event</td><td style="padding:6px 12px;border:1px solid #333;">${payload.event}</td></tr>
      <tr><td style="padding:6px 12px;border:1px solid #333;color:#a1a1a1;">Triggered at</td><td style="padding:6px 12px;border:1px solid #333;">${payload.triggeredAt}</td></tr>
      <tr><td style="padding:6px 12px;border:1px solid #333;color:#a1a1a1;">Bitcoin address</td><td style="padding:6px 12px;border:1px solid #333;font-size:11px;word-break:break-all;">${payload.bitcoinAddress ?? "N/A"}</td></tr>
      <tr><td style="padding:6px 12px;border:1px solid #333;color:#a1a1a1;">Descriptor</td><td style="padding:6px 12px;border:1px solid #333;font-size:10px;word-break:break-all;">${payload.descriptor ?? "N/A"}</td></tr>
    </table>
    <p style="margin:16px 0 0;">If you are the designated beneficiary, please retrieve your encrypted recovery package from the Continuum dashboard.</p>
    <p style="color:#666;font-size:11px;margin:24px 0 0;">— Continuum Protocol</p>
  </div>
</body>
</html>`.trim();
}

function buildEmailText(payload: NotificationPayload): string {
  return [
    `Continuum Inheritance Alert — Recovery Triggered for ${payload.vaultName}`,
    "",
    `Dear ${payload.beneficiaryName},`,
    "",
    `A recovery package has been released for vault "${payload.vaultName}" (ID: ${payload.vaultId}).`,
    "",
    `Event:            ${payload.event}`,
    `Triggered at:     ${payload.triggeredAt}`,
    `Bitcoin address:  ${payload.bitcoinAddress ?? "N/A"}`,
    `Descriptor:       ${payload.descriptor ?? "N/A"}`,
    "",
    `If you are the designated beneficiary, retrieve your encrypted recovery package`,
    `from the Continuum dashboard and follow the recovery instructions.`,
    "",
    `— Continuum Protocol`,
  ].join("\n");
}

async function sendEmail(
  to: string,
  payload: NotificationPayload
): Promise<{ ok: boolean; simulated?: boolean; error?: string }> {
  const transport = getSmtpTransport();

  if (!transport) {
    const body = buildEmailText(payload);
    logger.info(
      { vaultId: payload.vaultId, beneficiaryId: payload.beneficiaryId, to },
      "Email notification (simulated — no SMTP configured):\n" + body
    );
    return { ok: true, simulated: true };
  }

  try {
    await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: `Continuum Alert: Recovery triggered for vault "${payload.vaultName}"`,
      text: buildEmailText(payload),
      html: buildEmailHtml(payload),
    });
    return { ok: true, simulated: false };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  }
}

export async function notifyBeneficiaryRecovery(
  beneficiary: typeof beneficiariesTable.$inferSelect,
  payload: NotificationPayload
): Promise<void> {
  const promises: Promise<void>[] = [];

  if (beneficiary.webhookUrl) {
    const p = (async () => {
      const [record] = await db
        .insert(notificationsTable)
        .values({
          vaultId: payload.vaultId,
          beneficiaryId: beneficiary.id,
          channel: "webhook",
          destination: beneficiary.webhookUrl!,
          status: "pending",
        })
        .returning();

      const result = await sendWebhook(beneficiary.webhookUrl!, payload);

      await db
        .update(notificationsTable)
        .set({
          status: result.ok ? "sent" : "failed",
          errorMessage: result.error ?? null,
          sentAt: result.ok ? new Date() : null,
        })
        .where(eq(notificationsTable.id, record.id));

      if (result.ok) {
        logger.info(
          { vaultId: payload.vaultId, beneficiaryId: beneficiary.id, url: beneficiary.webhookUrl },
          "Webhook notification sent"
        );
      } else {
        logger.warn(
          { vaultId: payload.vaultId, beneficiaryId: beneficiary.id, error: result.error },
          "Webhook notification failed"
        );
      }
    })();
    promises.push(p);
  }

  if (beneficiary.email) {
    const p = (async () => {
      const result = await sendEmail(beneficiary.email!, payload);

      const status = result.simulated ? "simulated" : result.ok ? "sent" : "failed";

      await db.insert(notificationsTable).values({
        vaultId: payload.vaultId,
        beneficiaryId: beneficiary.id,
        channel: "email",
        destination: beneficiary.email!,
        status,
        errorMessage: result.error ?? null,
        sentAt: result.ok ? new Date() : null,
      });

      if (result.ok && !result.simulated) {
        logger.info(
          { vaultId: payload.vaultId, beneficiaryId: beneficiary.id, to: beneficiary.email },
          "Email notification sent via SMTP"
        );
      } else if (result.ok && result.simulated) {
        logger.info(
          { vaultId: payload.vaultId, beneficiaryId: beneficiary.id, to: beneficiary.email },
          "Email notification simulated (no SMTP configured)"
        );
      } else {
        logger.warn(
          { vaultId: payload.vaultId, beneficiaryId: beneficiary.id, to: beneficiary.email, error: result.error },
          "Email notification failed"
        );
      }
    })();
    promises.push(p);
  }

  await Promise.allSettled(promises);
}
