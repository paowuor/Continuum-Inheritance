import { Router } from "express";
import { db } from "@workspace/db";
import {
  vaultsTable,
  beneficiariesTable,
  pingsTable,
  recoveryPackagesTable,
  activityEventsTable,
  notificationsTable,
} from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { logger } from "../lib/logger";
import { notifyBeneficiaryRecovery } from "../lib/notifications";
import {
  CreateVaultBody,
  UpdateVaultBody,
  SendPingBody,
  AddBeneficiaryBody,
} from "@workspace/api-zod";

const router = Router();

function generateFakeLightningInvoice(amountSats: number): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let rand = "";
  for (let i = 0; i < 100; i++) rand += chars[Math.floor(Math.random() * chars.length)];
  return `lnbc${amountSats}n1p${rand}`;
}

function generateDescriptor(ownerPubkey: string, beneficiaryPubkeys: string[], m: number): string {
  const allKeys = [ownerPubkey, ...beneficiaryPubkeys].slice(0, m + 1);
  return `wsh(sortedmulti(${m},${allKeys.join(",")}))`;
}

function daysUntilTrigger(lastPingAt: Date | null, thresholdDays: number): number | null {
  if (!lastPingAt) return null;
  const daysSince = Math.floor((Date.now() - lastPingAt.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, thresholdDays - daysSince);
}

async function logActivity(
  vaultId: number,
  type: "ping" | "trigger" | "recovery_released" | "vault_created" | "beneficiary_added",
  description: string
) {
  await db.insert(activityEventsTable).values({ vaultId, type, description });
}

function formatVault(vault: typeof vaultsTable.$inferSelect, beneficiaryPubkeys: string[]) {
  return {
    ...vault,
    createdAt: vault.createdAt.toISOString(),
    lastPingAt: vault.lastPingAt?.toISOString() ?? null,
    daysUntilTrigger: daysUntilTrigger(vault.lastPingAt, vault.inactivityThresholdDays),
    beneficiaryPubkeys,
  };
}

function formatBeneficiary(b: typeof beneficiariesTable.$inferSelect) {
  return {
    ...b,
    email: b.email ?? null,
    webhookUrl: b.webhookUrl ?? null,
    createdAt: b.createdAt.toISOString(),
  };
}

// GET /api/dashboard
router.get("/dashboard", async (req, res) => {
  try {
    const allVaults = await db.select().from(vaultsTable);
    const totalPingsResult = await db.select().from(pingsTable);
    const totalBeneficiariesResult = await db.select().from(beneficiariesTable);
    const recentPings = await db
      .select()
      .from(pingsTable)
      .orderBy(desc(pingsTable.createdAt))
      .limit(5);

    const statusMap = new Map<string, number>();
    for (const v of allVaults) {
      statusMap.set(v.status, (statusMap.get(v.status) ?? 0) + 1);
    }

    res.json({
      totalVaults: allVaults.length,
      activeVaults: allVaults.filter((v) => v.status === "active").length,
      triggeredVaults: allVaults.filter((v) => v.status === "triggered").length,
      totalPings: totalPingsResult.length,
      totalBeneficiaries: totalBeneficiariesResult.length,
      recentPings: recentPings.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString(),
        paidAt: p.paidAt?.toISOString() ?? null,
      })),
      vaultStatusBreakdown: Array.from(statusMap.entries()).map(([status, count]) => ({
        status,
        count,
      })),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get dashboard");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/vaults
router.get("/vaults", async (req, res) => {
  try {
    const vaults = await db.select().from(vaultsTable).orderBy(desc(vaultsTable.createdAt));
    const result = await Promise.all(
      vaults.map(async (vault) => {
        const bens = await db
          .select()
          .from(beneficiariesTable)
          .where(eq(beneficiariesTable.vaultId, vault.id));
        return formatVault(vault, bens.map((b) => b.pubkey));
      })
    );
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Failed to list vaults");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/vaults
router.post("/vaults", async (req, res) => {
  const parsed = CreateVaultBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const {
      name,
      ownerPubkey,
      inactivityThresholdDays,
      multisigM = 2,
      multisigN = 3,
      beneficiaryPubkeys = [],
      notes,
    } = parsed.data;

    const descriptor = generateDescriptor(ownerPubkey, beneficiaryPubkeys as string[], multisigM);
    const bitcoinAddress = `bcrt1q${ownerPubkey.slice(0, 20).toLowerCase()}`;

    const [vault] = await db
      .insert(vaultsTable)
      .values({
        name,
        ownerPubkey,
        inactivityThresholdDays,
        multisigM,
        multisigN,
        descriptor,
        bitcoinAddress,
        notes: notes ?? null,
      })
      .returning();

    await logActivity(vault.id, "vault_created", `Vault "${name}" created`);

    res.status(201).json(formatVault(vault, beneficiaryPubkeys as string[]));
  } catch (err) {
    req.log.error({ err }, "Failed to create vault");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/vaults/:id
router.get("/vaults/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    const [vault] = await db.select().from(vaultsTable).where(eq(vaultsTable.id, id));
    if (!vault) { res.status(404).json({ error: "Vault not found" }); return; }

    const bens = await db.select().from(beneficiariesTable).where(eq(beneficiariesTable.vaultId, id));
    res.json(formatVault(vault, bens.map((b) => b.pubkey)));
  } catch (err) {
    req.log.error({ err }, "Failed to get vault");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /api/vaults/:id
router.patch("/vaults/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const parsed = UpdateVaultBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  try {
    const [vault] = await db
      .update(vaultsTable)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(vaultsTable.id, id))
      .returning();

    if (!vault) { res.status(404).json({ error: "Vault not found" }); return; }

    const bens = await db.select().from(beneficiariesTable).where(eq(beneficiariesTable.vaultId, id));
    res.json(formatVault(vault, bens.map((b) => b.pubkey)));
  } catch (err) {
    req.log.error({ err }, "Failed to update vault");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /api/vaults/:id
router.delete("/vaults/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    await db.delete(vaultsTable).where(eq(vaultsTable.id, id));
    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Failed to delete vault");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/vaults/:id/ping
router.post("/vaults/:id/ping", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const parsed = SendPingBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  try {
    const [vault] = await db.select().from(vaultsTable).where(eq(vaultsTable.id, id));
    if (!vault) { res.status(404).json({ error: "Vault not found" }); return; }

    const { amountSats } = parsed.data;
    const lightningInvoice = generateFakeLightningInvoice(amountSats);
    const now = new Date();

    const [ping] = await db
      .insert(pingsTable)
      .values({ vaultId: id, amountSats, lightningInvoice, status: "paid", paidAt: now })
      .returning();

    await db
      .update(vaultsTable)
      .set({ lastPingAt: now, updatedAt: now })
      .where(eq(vaultsTable.id, id));

    await logActivity(id, "ping", `Proof-of-life ping sent: ${amountSats} sats`);

    res.status(201).json({
      ...ping,
      createdAt: ping.createdAt.toISOString(),
      paidAt: ping.paidAt?.toISOString() ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to send ping");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/vaults/:id/pings
router.get("/vaults/:id/pings", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    const pings = await db
      .select()
      .from(pingsTable)
      .where(eq(pingsTable.vaultId, id))
      .orderBy(desc(pingsTable.createdAt));

    res.json(pings.map((p) => ({
      ...p,
      createdAt: p.createdAt.toISOString(),
      paidAt: p.paidAt?.toISOString() ?? null,
    })));
  } catch (err) {
    req.log.error({ err }, "Failed to list pings");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/vaults/:id/beneficiaries
router.get("/vaults/:id/beneficiaries", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    const bens = await db
      .select()
      .from(beneficiariesTable)
      .where(eq(beneficiariesTable.vaultId, id))
      .orderBy(beneficiariesTable.sortOrder);

    res.json(bens.map(formatBeneficiary));
  } catch (err) {
    req.log.error({ err }, "Failed to list beneficiaries");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/vaults/:id/beneficiaries
router.post("/vaults/:id/beneficiaries", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const parsed = AddBeneficiaryBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  try {
    const [vault] = await db.select().from(vaultsTable).where(eq(vaultsTable.id, id));
    if (!vault) { res.status(404).json({ error: "Vault not found" }); return; }

    const { name, pubkey, role, sortOrder = 0, email, webhookUrl } = parsed.data;

    const [ben] = await db
      .insert(beneficiariesTable)
      .values({
        vaultId: id,
        name,
        pubkey,
        role,
        sortOrder,
        email: email ?? null,
        webhookUrl: webhookUrl ?? null,
      })
      .returning();

    await logActivity(id, "beneficiary_added", `Beneficiary "${name}" added as ${role}`);

    res.status(201).json(formatBeneficiary(ben));
  } catch (err) {
    req.log.error({ err }, "Failed to add beneficiary");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /api/vaults/:vaultId/beneficiaries/:beneficiaryId
router.delete("/vaults/:vaultId/beneficiaries/:beneficiaryId", async (req, res) => {
  const vaultId = parseInt(req.params.vaultId);
  const beneficiaryId = parseInt(req.params.beneficiaryId);
  if (isNaN(vaultId) || isNaN(beneficiaryId)) {
    res.status(400).json({ error: "Invalid ids" });
    return;
  }

  try {
    await db.delete(beneficiariesTable).where(eq(beneficiariesTable.id, beneficiaryId));
    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Failed to remove beneficiary");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/vaults/:id/notify-test
router.post("/vaults/:id/notify-test", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    const [vault] = await db.select().from(vaultsTable).where(eq(vaultsTable.id, id));
    if (!vault) { res.status(404).json({ error: "Vault not found" }); return; }

    const bens = await db
      .select()
      .from(beneficiariesTable)
      .where(eq(beneficiariesTable.vaultId, id));

    const bensWithNotifications = bens.filter((b) => b.email || b.webhookUrl);
    const channels: string[] = [];

    const triggeredAt = new Date().toISOString();

    await Promise.allSettled(
      bensWithNotifications.map((ben) => {
        if (ben.email) channels.push(`email:${ben.email}`);
        if (ben.webhookUrl) channels.push(`webhook:${ben.webhookUrl}`);
        return notifyBeneficiaryRecovery(ben, {
          event: "recovery_triggered",
          vaultId: id,
          vaultName: vault.name,
          beneficiaryName: ben.name,
          beneficiaryId: ben.id,
          triggeredAt,
          descriptor: vault.descriptor,
          bitcoinAddress: vault.bitcoinAddress,
        });
      })
    );

    await logActivity(id, "trigger", `Test notification sent to ${bensWithNotifications.length} beneficiar${bensWithNotifications.length === 1 ? "y" : "ies"}`);

    res.json({ dispatched: bensWithNotifications.length, channels });
  } catch (err) {
    req.log.error({ err }, "Failed to send test notification");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/vaults/:id/trigger
router.post("/vaults/:id/trigger", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    const [vault] = await db.select().from(vaultsTable).where(eq(vaultsTable.id, id));
    if (!vault) { res.status(404).json({ error: "Vault not found" }); return; }

    const [updated] = await db
      .update(vaultsTable)
      .set({ status: "triggered", updatedAt: new Date() })
      .where(eq(vaultsTable.id, id))
      .returning();

    await logActivity(id, "trigger", `Inheritance recovery triggered for vault "${vault.name}"`);

    const bens = await db
      .select()
      .from(beneficiariesTable)
      .where(eq(beneficiariesTable.vaultId, id));

    const triggeredAt = new Date().toISOString();

    for (const ben of bens) {
      const payloadObj = {
        vaultId: id,
        ownerPubkey: vault.ownerPubkey,
        descriptor: vault.descriptor,
        bitcoinAddress: vault.bitcoinAddress,
        redeemScript: vault.redeemScript,
        beneficiary: ben.name,
        timestamp: triggeredAt,
      };
      const encryptedPayload = Buffer.from(JSON.stringify(payloadObj)).toString("base64");

      const existing = await db
        .select()
        .from(recoveryPackagesTable)
        .where(eq(recoveryPackagesTable.beneficiaryId, ben.id));

      if (existing.length === 0) {
        await db.insert(recoveryPackagesTable).values({
          vaultId: id,
          beneficiaryId: ben.id,
          encryptedPayload,
          releasedAt: new Date(),
        });

        await logActivity(id, "recovery_released", `Recovery package released to "${ben.name}"`);

        // Fire notifications asynchronously — don't block the response
        notifyBeneficiaryRecovery(ben, {
          event: "recovery_package_released",
          vaultId: id,
          vaultName: vault.name,
          beneficiaryName: ben.name,
          beneficiaryId: ben.id,
          triggeredAt,
          descriptor: vault.descriptor,
          bitcoinAddress: vault.bitcoinAddress,
        }).catch((err) => logger.error({ err }, "Notification dispatch failed"));
      }
    }

    const allBens = await db.select().from(beneficiariesTable).where(eq(beneficiariesTable.vaultId, id));
    res.json(formatVault(updated, allBens.map((b) => b.pubkey)));
  } catch (err) {
    req.log.error({ err }, "Failed to trigger recovery");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/vaults/:id/recovery
router.get("/vaults/:id/recovery", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    const packages = await db
      .select({
        pkg: recoveryPackagesTable,
        ben: beneficiariesTable,
      })
      .from(recoveryPackagesTable)
      .leftJoin(beneficiariesTable, eq(recoveryPackagesTable.beneficiaryId, beneficiariesTable.id))
      .where(eq(recoveryPackagesTable.vaultId, id))
      .orderBy(desc(recoveryPackagesTable.createdAt));

    res.json(
      packages.map(({ pkg, ben }) => ({
        ...pkg,
        beneficiaryName: ben?.name ?? "Unknown",
        createdAt: pkg.createdAt.toISOString(),
        releasedAt: pkg.releasedAt?.toISOString() ?? null,
      }))
    );
  } catch (err) {
    req.log.error({ err }, "Failed to get recovery packages");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/vaults/:id/notifications
router.get("/vaults/:id/notifications", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    const records = await db
      .select()
      .from(notificationsTable)
      .where(eq(notificationsTable.vaultId, id))
      .orderBy(desc(notificationsTable.createdAt));

    res.json(records.map((n) => ({
      ...n,
      createdAt: n.createdAt.toISOString(),
      sentAt: n.sentAt?.toISOString() ?? null,
    })));
  } catch (err) {
    req.log.error({ err }, "Failed to list notifications");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/vaults/:id/activity
router.get("/vaults/:id/activity", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    const events = await db
      .select()
      .from(activityEventsTable)
      .where(eq(activityEventsTable.vaultId, id))
      .orderBy(desc(activityEventsTable.timestamp));

    res.json(events.map((e) => ({ ...e, timestamp: e.timestamp.toISOString() })));
  } catch (err) {
    req.log.error({ err }, "Failed to get vault activity");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
