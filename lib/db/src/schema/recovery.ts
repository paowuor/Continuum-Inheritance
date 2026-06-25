import { pgTable, serial, integer, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { vaultsTable } from "./vaults";
import { beneficiariesTable } from "./beneficiaries";

export const recoveryPackagesTable = pgTable("recovery_packages", {
  id: serial("id").primaryKey(),
  vaultId: integer("vault_id").notNull().references(() => vaultsTable.id, { onDelete: "cascade" }),
  beneficiaryId: integer("beneficiary_id").notNull().references(() => beneficiariesTable.id, { onDelete: "cascade" }),
  encryptedPayload: text("encrypted_payload").notNull(),
  releasedAt: timestamp("released_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertRecoveryPackageSchema = createInsertSchema(recoveryPackagesTable).omit({
  id: true,
  createdAt: true,
});

export type InsertRecoveryPackage = z.infer<typeof insertRecoveryPackageSchema>;
export type RecoveryPackage = typeof recoveryPackagesTable.$inferSelect;
