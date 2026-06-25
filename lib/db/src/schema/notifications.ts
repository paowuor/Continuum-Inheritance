import { pgTable, serial, integer, text, timestamp, pgEnum, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { vaultsTable } from "./vaults";
import { beneficiariesTable } from "./beneficiaries";

export const notificationChannelEnum = pgEnum("notification_channel", ["webhook", "email"]);
export const notificationStatusEnum = pgEnum("notification_status", ["pending", "sent", "failed", "simulated"]);

export const notificationsTable = pgTable("notifications", {
  id: serial("id").primaryKey(),
  vaultId: integer("vault_id").notNull().references(() => vaultsTable.id, { onDelete: "cascade" }),
  beneficiaryId: integer("beneficiary_id").notNull().references(() => beneficiariesTable.id, { onDelete: "cascade" }),
  channel: notificationChannelEnum("channel").notNull(),
  destination: text("destination").notNull(),
  status: notificationStatusEnum("status").notNull().default("pending"),
  errorMessage: text("error_message"),
  sentAt: timestamp("sent_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertNotificationSchema = createInsertSchema(notificationsTable).omit({
  id: true,
  createdAt: true,
});

export type InsertNotification = z.infer<typeof insertNotificationSchema>;
export type Notification = typeof notificationsTable.$inferSelect;
