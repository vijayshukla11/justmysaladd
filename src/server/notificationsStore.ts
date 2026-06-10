import { db } from '../db/index.ts';
import { pushSubscriptions, broadcasts } from '../db/schema.ts';
import { desc, eq } from 'drizzle-orm';
import { NotificationSubscription } from '../types';

export interface BroadcastMessage {
  id: string;
  sent_at: string;
  title: string;
  body: string;
  category: 'promotions' | 'newMenuItems' | 'orderUpdates' | string;
}

// Initial seed data for notifications
const DEFAULT_SUBSCRIPTIONS: Omit<NotificationSubscription, 'id' | 'created_at'>[] = [
  {
    name: 'Aarav Mehta',
    email: 'aarav.mehta@reliance.com',
    token: 'sim_token_aarav7728',
    preferences: {
      promotions: true,
      newMenuItems: true,
      orderUpdates: true
    },
    deviceInfo: 'Chrome on macOS (Mumbai)'
  },
  {
    name: 'Priya Iyer',
    email: 'priya09@gmail.com',
    token: 'sim_token_priya9982',
    preferences: {
      promotions: true,
      newMenuItems: false,
      orderUpdates: true
    },
    deviceInfo: 'Safari on iPhone (Mumbai Airport)'
  },
  {
    name: 'Rohan Kapoor',
    email: 'rohan.k@hdfc.com',
    token: 'sim_token_rohan5542',
    preferences: {
      promotions: false,
      newMenuItems: true,
      orderUpdates: false
    },
    deviceInfo: 'Chrome on Windows (Lower Parel)'
  }
];

// Helper to seed subscriptions if empty
async function seedSubscriptionsIfEmpty() {
  try {
    const counts = await db.select().from(pushSubscriptions).limit(1);
    if (counts.length === 0) {
      console.log('Seeding default push notifications subscriptions into Cloud SQL...');
      for (const [index, sub] of DEFAULT_SUBSCRIPTIONS.entries()) {
        const id = `sub_seed_${Date.now()}_${index}`;
        const timeOffset = index * 12 * 60 * 60 * 1000;
        const createdAt = new Date(Date.now() - timeOffset);

        await db.insert(pushSubscriptions).values({
          id,
          name: sub.name,
          email: sub.email,
          token: sub.token,
          preferences: sub.preferences,
          deviceInfo: sub.deviceInfo,
          createdAt: createdAt
        });
      }
    }
  } catch (err) {
    console.error('Error seeding default push subscriptions:', err);
  }
}

// Get all subscriptions
export async function getSubscriptions(): Promise<NotificationSubscription[]> {
  try {
    await seedSubscriptionsIfEmpty();
    const rows = await db.select().from(pushSubscriptions).orderBy(desc(pushSubscriptions.createdAt));
    return rows.map(r => ({
      id: r.id,
      created_at: r.createdAt.toISOString(),
      name: r.name,
      email: r.email,
      token: r.token,
      preferences: r.preferences as { promotions: boolean; newMenuItems: boolean; orderUpdates: boolean },
      deviceInfo: r.deviceInfo
    }));
  } catch (error) {
    console.error('Database query (getSubscriptions) failed:', error);
    throw new Error('Database query (getSubscriptions) failed. Please try again later.', { cause: error });
  }
}

// Add/update subscription
export async function addSubscription(sub: Omit<NotificationSubscription, 'id' | 'created_at'>): Promise<NotificationSubscription> {
  try {
    // Check if subscription with same email exists
    const existing = await db.select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.email, sub.email.toLowerCase()))
      .limit(1);

    if (existing.length > 0) {
      const existRow = existing[0];
      const updatedPreferences = sub.preferences;
      const updatedDeviceInfo = sub.deviceInfo || existRow.deviceInfo;
      const updatedToken = sub.token || existRow.token;

      const updateResult = await db.update(pushSubscriptions)
        .set({
          preferences: updatedPreferences,
          deviceInfo: updatedDeviceInfo,
          token: updatedToken,
        })
        .where(eq(pushSubscriptions.id, existRow.id))
        .returning();

      const r = updateResult[0];
      return {
        id: r.id,
        created_at: r.createdAt.toISOString(),
        name: r.name,
        email: r.email,
        token: r.token,
        preferences: r.preferences as { promotions: boolean; newMenuItems: boolean; orderUpdates: boolean },
        deviceInfo: r.deviceInfo
      };
    }

    // Insert new subscription
    const id = `sub_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const newRow = {
      id,
      name: sub.name || 'Anonymous Foodie',
      email: sub.email.toLowerCase(),
      token: sub.token || `sim_token_${Math.random().toString(36).substr(2, 9)}`,
      preferences: sub.preferences,
      deviceInfo: sub.deviceInfo || 'Browser',
      createdAt: new Date()
    };

    const insertResult = await db.insert(pushSubscriptions)
      .values(newRow)
      .returning();

    const r = insertResult[0];
    return {
      id: r.id,
      created_at: r.createdAt.toISOString(),
      name: r.name,
      email: r.email,
      token: r.token,
      preferences: r.preferences as { promotions: boolean; newMenuItems: boolean; orderUpdates: boolean },
      deviceInfo: r.deviceInfo
    };
  } catch (error) {
    console.error('Database query (addSubscription) failed:', error);
    throw new Error('Database query (addSubscription) failed. Please try again later.', { cause: error });
  }
}

// Delete subscription
export async function deleteSubscription(id: string): Promise<boolean> {
  try {
    const deleteResult = await db.delete(pushSubscriptions)
      .where(eq(pushSubscriptions.id, id))
      .returning();

    return deleteResult.length > 0;
  } catch (error) {
    console.error('Database query (deleteSubscription) failed:', error);
    throw new Error('Database query (deleteSubscription) failed. Please try again later.', { cause: error });
  }
}

// Get all broadcasts log
export async function getBroadcasts(): Promise<BroadcastMessage[]> {
  try {
    const rows = await db.select().from(broadcasts).orderBy(desc(broadcasts.createdAt));
    return rows.map(r => ({
      id: r.id,
      sent_at: r.createdAt.toISOString(),
      title: r.title,
      body: r.body,
      category: r.category
    }));
  } catch (error) {
    console.error('Database query (getBroadcasts) failed:', error);
    throw new Error('Database query (getBroadcasts) failed. Please try again later.', { cause: error });
  }
}

// Add broadcast message
export async function addBroadcast(broadcast: Omit<BroadcastMessage, 'id' | 'sent_at'>): Promise<BroadcastMessage> {
  try {
    const id = `broadcast_${Date.now()}`;
    const newRow = {
      id,
      title: broadcast.title,
      body: broadcast.body,
      category: broadcast.category,
      createdAt: new Date()
    };

    const insertResult = await db.insert(broadcasts).values(newRow).returning();
    const r = insertResult[0];

    return {
      id: r.id,
      sent_at: r.createdAt.toISOString(),
      title: r.title,
      body: r.body,
      category: r.category
    };
  } catch (error) {
    console.error('Database query (addBroadcast) failed:', error);
    throw new Error('Database query (addBroadcast) failed. Please try again later.', { cause: error });
  }
}
