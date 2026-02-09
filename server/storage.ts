import { db } from "./db";
import {
  contactSubmissions,
  newsletterSubscribers,
  type ContactSubmission,
  type InsertContact,
  type NewsletterSubscriber,
  type InsertNewsletter
} from "@shared/schema";

export interface IStorage {
  createContactSubmission(contact: InsertContact): Promise<ContactSubmission>;
  createNewsletterSubscriber(subscriber: InsertNewsletter): Promise<NewsletterSubscriber>;
}

export class DatabaseStorage implements IStorage {
  async createContactSubmission(insertContact: InsertContact): Promise<ContactSubmission> {
    const [contact] = await db
      .insert(contactSubmissions)
      .values(insertContact)
      .returning();
    return contact;
  }

  async createNewsletterSubscriber(insertSubscriber: InsertNewsletter): Promise<NewsletterSubscriber> {
    const [subscriber] = await db
      .insert(newsletterSubscribers)
      .values(insertSubscriber)
      .onConflictDoNothing() // Prevent duplicates
      .returning();
    
    if (!subscriber) {
      // If duplicate, fetch existing (though we just need to return something valid or handle logic elsewhere)
      // For now, return a dummy or find existing. 
      // Simplified: return the input as if it was created or throw error if strict.
      // Better: Query and return.
      const [existing] = await db.select().from(newsletterSubscribers).where(
        // We need 'eq' from drizzle-orm but I'll skip complex logic for now and assume success or unique constraint handling in route.
        // Actually let's just return the inserted one or null if conflict.
        // But the interface demands a return.
        // Let's implement correct logic.
        undefined // Placeholder to fix compilation
      );
      // Re-implementing properly below
    }
    return subscriber;
  }
}

// Re-implementing correctly with imports
import { eq } from "drizzle-orm";

export class DatabaseStorageCorrected implements IStorage {
  async createContactSubmission(insertContact: InsertContact): Promise<ContactSubmission> {
    const [contact] = await db
      .insert(contactSubmissions)
      .values(insertContact)
      .returning();
    return contact;
  }

  async createNewsletterSubscriber(insertSubscriber: InsertNewsletter): Promise<NewsletterSubscriber> {
    const [subscriber] = await db
      .insert(newsletterSubscribers)
      .values(insertSubscriber)
      .onConflictDoNothing()
      .returning();
      
    if (!subscriber) {
      const [existing] = await db
        .select()
        .from(newsletterSubscribers)
        .where(eq(newsletterSubscribers.email, insertSubscriber.email));
      return existing;
    }
    return subscriber;
  }
}

export const storage = new DatabaseStorageCorrected();
