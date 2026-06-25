import { db } from "@workspace/db";
import { notificationsTable, beneficiariesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "./logger";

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

function buildEmailBody(payload: NotificationPayload): string {
  return [
    `Subject: Continuum Inheritance Alert — Recovery Triggered for ${payload.vaultName}`,
    "",
    `Dear ${payload.beneficiaryName},`,
    "",
    `This is an automated notification from the Continuum inheritance protocol.`,
    "",
    `A recovery package has been released for vault "${payload.vaultName}" (ID: ${payload.vaultId}).`,
    "",
    `Event: ${payload.event}`,
    `Triggered at: ${payload.triggeredAt}`,
    `Bitcoin address: ${payload.bitcoinAddress ?? "N/A"}`,
    `Multisig descriptor: ${payload.descriptor ?? "N/A"}`,
    "",
    `If you are the designated beneficiary, please retrieve your encrypted recovery package`,
    `from the Continuum dashboard and follow the recovery instructions.`,
    "",
    `—`,
    `Continuum Protocol`,
  ].join("\n");
}

export async function notifyBeneficiaryRecovery(
  beneficiary: typeof beneficiariesTable.$inferSelect,
  payload: NotificationPayload
): Promise<void> {
  const promises: Promise<void>[] = [];

  // Webhook notification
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

  // Email notification (simulated in demo — logs what would be sent)
  if (beneficiary.email) {
    const p = (async () => {
      const emailBody = buildEmailBody(payload);

      logger.info(
        { vaultId: payload.vaultId, beneficiaryId: beneficiary.id, to: beneficiary.email },
        "Email notification (simulated):\n" + emailBody
      );

      await db.insert(notificationsTable).values({
        vaultId: payload.vaultId,
        beneficiaryId: beneficiary.id,
        channel: "email",
        destination: beneficiary.email!,
        status: "simulated",
        sentAt: new Date(),
      });
    })();
    promises.push(p);
  }

  await Promise.allSettled(promises);
}
