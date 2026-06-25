import { pgTable, serial, text, integer, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const vaultStatusEnum = pgEnum("vault_status", ["active", "triggered", "recovered"]);

export const vaultsTable = pgTable("vaults", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  ownerPubkey: text("owner_pubkey").notNull(),
  inactivityThresholdDays: integer("inactivity_threshold_days").notNull().default(180),
  status: vaultStatusEnum("status").notNull().default("active"),
  lastPingAt: timestamp("last_ping_at"),
  bitcoinAddress: text("bitcoin_address"),
  redeemScript: text("redeem_script"),
  descriptor: text("descriptor"),
  multisigM: integer("multisig_m").notNull().default(2),
  multisigN: integer("multisig_n").notNull().default(3),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertVaultSchema = createInsertSchema(vaultsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  status: true,
  lastPingAt: true,
  bitcoinAddress: true,
  redeemScript: true,
  descriptor: true,
});

export type InsertVault = z.infer<typeof insertVaultSchema>;
export type Vault = typeof vaultsTable.$inferSelect;
