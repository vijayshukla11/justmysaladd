import { pgTable, serial, text, timestamp, jsonb } from 'drizzle-orm/pg-core';

// 1. Users Table (Linked to Firebase UID)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Contact Leads Table (For Client Submissions)
export const contactLeads = pgTable('contact_leads', {
  id: text('id').primaryKey(), // We use standard custom unique IDs or UUIDs
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  company: text('company').default('').notNull(),
  location: text('location').default('Not Specified').notNull(),
  inquiryType: text('inquiry_type').notNull(), // Matching type definitions
  message: text('message').default('').notNull(),
  status: text('status').default('new').notNull(), // 'new' | 'contacted' | 'qualified' | 'archived'
  source: text('source').default('Website Contact Hub').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. Push Subscriptions Table
export const pushSubscriptions = pgTable('push_subscriptions', {
  id: text('id').primaryKey(), // Custom ID
  name: text('name').default('Anonymous Foodie').notNull(),
  email: text('email').notNull(),
  token: text('token').notNull(),
  preferences: jsonb('preferences').notNull(), // { promotions: boolean, newMenuItems: boolean, orderUpdates: boolean }
  deviceInfo: text('device_info').default('Browser').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. Broadcasts Table (For Send Notification log)
export const broadcasts = pgTable('broadcasts', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  category: text('category').notNull(), // promotions, newMenuItems, etc.
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
