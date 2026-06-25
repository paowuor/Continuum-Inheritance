import { pgTable, serial, integer, text, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { vaultsTable } from "./vaults";

export const pingStatusEnum = pgEnum("ping_status", ["pending", "paid", "expired"]);

export const pingsTable = pgTable("pings", {
  id: serial("id").primaryKey(),
  vaultId: integer("vault_id").notNull().references(() => vaultsTable.id, { onDelete: "cascade" }),
  amountSats: integer("amount_sats").notNull(),
  lightningInvoice: text("lightning_invoice").notNull(),
  status: pingStatusEnum("status").notNull().default("paid"),
  paidAt: timestamp("paid_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertPingSchema = createInsertSchema(pingsTable).omit({
  id: true,
  createdAt: true,
});

export type InsertPing = z.infer<typeof insertPingSchema>;
export type Ping = typeof pingsTable.$inferSelect;
