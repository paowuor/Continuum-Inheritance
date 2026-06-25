import { db } from "@workspace/db";
import {
  vaultsTable,
  beneficiariesTable,
  recoveryPackagesTable,
  activityEventsTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "./logger";
import { notifyBeneficiaryRecovery } from "./notifications";

export interface EngineStatus {
  running: boolean;
  lastScanAt: string | null;
  nextScanAt: string | null;
  lastScanResult: ScanResult | null;
  totalScans: number;
  scanIntervalMs: number;
}

export interface ScanResult {
  scannedAt: string;
  vaultsScanned: number;
  vaultsTriggered: number;
  vaultsAtRisk: AtRiskVault[];
  errors: number;
}

export interface AtRiskVault {
  id: number;
  name: string;
  daysUntilTrigger: number;
  inactivityThresholdDays: number;
  lastPingAt: string | null;
}

const SCAN_INTERVAL_MS = 60 * 60 * 1000; // 1 hour
const AT_RISK_THRESHOLD_DAYS = 14; // warn when fewer than 14 days remain

let _running = false;
let _lastScanAt: Date | null = null;
let _nextScanAt: Date | null = null;
let _lastScanResult: ScanResult | null = null;
let _totalScans = 0;
let _intervalHandle: ReturnType<typeof setInterval> | null = null;

function computeDaysUntilTrigger(lastPingAt: Date | null, thresholdDays: number): number | null {
  if (!lastPingAt) return null;
  const daysSince = (Date.now() - lastPingAt.getTime()) / (1000 * 60 * 60 * 24);
  return Math.max(0, thresholdDays - daysSince);
}

async function triggerVaultRecovery(vault: typeof vaultsTable.$inferSelect): Promise<void> {
  logger.info({ vaultId: vault.id, name: vault.name }, "Engine triggering recovery for inactive vault");

  await db
    .update(vaultsTable)
    .set({ status: "triggered", updatedAt: new Date() })
    .where(eq(vaultsTable.id, vault.id));

  await db.insert(activityEventsTable).values({
    vaultId: vault.id,
    type: "trigger",
    description: `Engine auto-triggered recovery: inactivity exceeded ${vault.inactivityThresholdDays} days`,
  });

  const beneficiaries = await db
    .select()
    .from(beneficiariesTable)
    .where(eq(beneficiariesTable.vaultId, vault.id));

  for (const ben of beneficiaries) {
    const existing = await db
      .select()
      .from(recoveryPackagesTable)
      .where(eq(recoveryPackagesTable.beneficiaryId, ben.id));

    if (existing.length === 0) {
      const triggeredAt = new Date().toISOString();
      const payload = Buffer.from(
        JSON.stringify({
          vaultId: vault.id,
          ownerPubkey: vault.ownerPubkey,
          descriptor: vault.descriptor,
          bitcoinAddress: vault.bitcoinAddress,
          redeemScript: vault.redeemScript,
          beneficiary: ben.name,
          triggeredBy: "continuum-engine",
          timestamp: triggeredAt,
        })
      ).toString("base64");

      await db.insert(recoveryPackagesTable).values({
        vaultId: vault.id,
        beneficiaryId: ben.id,
        encryptedPayload: payload,
        releasedAt: new Date(),
      });

      await db.insert(activityEventsTable).values({
        vaultId: vault.id,
        type: "recovery_released",
        description: `Engine released recovery package to "${ben.name}"`,
      });

      // Fire notifications — don't await, just log errors
      notifyBeneficiaryRecovery(ben, {
        event: "recovery_package_released",
        vaultId: vault.id,
        vaultName: vault.name,
        beneficiaryName: ben.name,
        beneficiaryId: ben.id,
        triggeredAt,
        descriptor: vault.descriptor,
        bitcoinAddress: vault.bitcoinAddress,
      }).catch((err) => logger.error({ err }, "Engine notification dispatch failed"));

      logger.info({ vaultId: vault.id, beneficiary: ben.name }, "Recovery package released");
    }
  }
}

async function runScan(): Promise<ScanResult> {
  const scannedAt = new Date();
  _totalScans++;
  _lastScanAt = scannedAt;
  _nextScanAt = new Date(scannedAt.getTime() + SCAN_INTERVAL_MS);

  logger.info({ scanNumber: _totalScans }, "Continuum engine scan started");

  let vaultsTriggered = 0;
  let errors = 0;
  const atRisk: AtRiskVault[] = [];

  try {
    const activeVaults = await db
      .select()
      .from(vaultsTable)
      .where(eq(vaultsTable.status, "active"));

    for (const vault of activeVaults) {
      try {
        const days = computeDaysUntilTrigger(vault.lastPingAt, vault.inactivityThresholdDays);

        if (days === null) {
          // No ping ever recorded — treat creation date as start
          const daysSinceCreation =
            (Date.now() - vault.createdAt.getTime()) / (1000 * 60 * 60 * 24);
          if (daysSinceCreation >= vault.inactivityThresholdDays) {
            await triggerVaultRecovery(vault);
            vaultsTriggered++;
          } else {
            const daysLeft = vault.inactivityThresholdDays - daysSinceCreation;
            if (daysLeft <= AT_RISK_THRESHOLD_DAYS) {
              atRisk.push({
                id: vault.id,
                name: vault.name,
                daysUntilTrigger: Math.floor(daysLeft),
                inactivityThresholdDays: vault.inactivityThresholdDays,
                lastPingAt: null,
              });
            }
          }
        } else if (days === 0) {
          await triggerVaultRecovery(vault);
          vaultsTriggered++;
        } else if (days <= AT_RISK_THRESHOLD_DAYS) {
          atRisk.push({
            id: vault.id,
            name: vault.name,
            daysUntilTrigger: Math.floor(days),
            inactivityThresholdDays: vault.inactivityThresholdDays,
            lastPingAt: vault.lastPingAt?.toISOString() ?? null,
          });
        }
      } catch (err) {
        errors++;
        logger.error({ err, vaultId: vault.id }, "Error processing vault during scan");
      }
    }

    const result: ScanResult = {
      scannedAt: scannedAt.toISOString(),
      vaultsScanned: activeVaults.length,
      vaultsTriggered,
      vaultsAtRisk: atRisk,
      errors,
    };

    _lastScanResult = result;
    logger.info(
      { vaultsScanned: activeVaults.length, vaultsTriggered, atRisk: atRisk.length, errors },
      "Continuum engine scan completed"
    );

    return result;
  } catch (err) {
    logger.error({ err }, "Continuum engine scan failed");
    const result: ScanResult = {
      scannedAt: scannedAt.toISOString(),
      vaultsScanned: 0,
      vaultsTriggered: 0,
      vaultsAtRisk: [],
      errors: 1,
    };
    _lastScanResult = result;
    return result;
  }
}

export async function runScanNow(): Promise<ScanResult> {
  return runScan();
}

export function startEngine(): void {
  if (_running) {
    logger.warn("Continuum engine already running");
    return;
  }

  _running = true;
  logger.info({ intervalMs: SCAN_INTERVAL_MS }, "Continuum engine started");

  // Run immediately on start
  runScan().catch((err) => logger.error({ err }, "Initial engine scan failed"));

  _intervalHandle = setInterval(() => {
    runScan().catch((err) => logger.error({ err }, "Scheduled engine scan failed"));
  }, SCAN_INTERVAL_MS);
}

export function stopEngine(): void {
  if (_intervalHandle) {
    clearInterval(_intervalHandle);
    _intervalHandle = null;
  }
  _running = false;
  logger.info("Continuum engine stopped");
}

export function getEngineStatus(): EngineStatus {
  return {
    running: _running,
    lastScanAt: _lastScanAt?.toISOString() ?? null,
    nextScanAt: _nextScanAt?.toISOString() ?? null,
    lastScanResult: _lastScanResult,
    totalScans: _totalScans,
    scanIntervalMs: SCAN_INTERVAL_MS,
  };
}
