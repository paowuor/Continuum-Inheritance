import { pgTable, serial, text, integer, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { vaultsTable } from "./vaults";

export const beneficiaryRoleEnum = pgEnum("beneficiary_role", ["primary", "backup"]);

export const beneficiariesTable = pgTable("beneficiaries", {
  id: serial("id").primaryKey(),
  vaultId: integer("vault_id").notNull().references(() => vaultsTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  pubkey: text("pubkey").notNull(),
  role: beneficiaryRoleEnum("role").notNull().default("primary"),
  sortOrder: integer("sort_order").notNull().default(0),
  email: text("email"),
  webhookUrl: text("webhook_url"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertBeneficiarySchema = createInsertSchema(beneficiariesTable).omit({
  id: true,
  createdAt: true,
});

export type InsertBeneficiary = z.infer<typeof insertBeneficiarySchema>;
export type Beneficiary = typeof beneficiariesTable.$inferSelect;
