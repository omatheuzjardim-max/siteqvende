import { db, dbType } from "./db";
import {
  contactSubmissions,
  newsletterSubscribers,
  diagnosticResults,
  blogPosts,
  contactSubmissionsSqlite,
  newsletterSubscribersSqlite,
  diagnosticResultsSqlite,
  blogPostsSqlite,
  systemSettings,
  systemSettingsSqlite,
  blogAutomationRuns,
  blogAutomationRunsSqlite,
  type ContactSubmission,
  type InsertContact,
  type NewsletterSubscriber,
  type InsertNewsletter,
  type DiagnosticResult,
  type InsertDiagnostic,
  type BlogPost,
  type InsertBlogPost,
  type BlogAutomationRun,
  type InsertBlogAutomationRun
} from "@shared/schema";
import { eq, desc, and, inArray } from "drizzle-orm";

export interface IStorage {
  createContactSubmission(contact: InsertContact): Promise<ContactSubmission>;
  createNewsletterSubscriber(subscriber: InsertNewsletter): Promise<NewsletterSubscriber>;
  createDiagnostic(diagnostic: InsertDiagnostic): Promise<DiagnosticResult>;
  getDiagnostics(): Promise<DiagnosticResult[]>;
  getRecentDiagnostics(limit: number): Promise<DiagnosticResult[]>;
  getDiagnostic(id: number): Promise<DiagnosticResult | undefined>;
  getDiagnosticByUrl(url: string): Promise<DiagnosticResult | undefined>;
  updateDiagnostic(id: number, updates: Partial<DiagnosticResult>): Promise<DiagnosticResult | undefined>;
  
  // Blog
  getBlogPosts(): Promise<BlogPost[]>;
  getRecentBlogPosts(limit: number): Promise<BlogPost[]>;
  listBlogPosts(filters?: { status?: string; category?: string; limit?: number; offset?: number }): Promise<BlogPost[]>;
  getBlogPostBySlug(slug: string): Promise<BlogPost | undefined>;
  getBlogPostsBySlugs(slugs: string[]): Promise<BlogPost[]>;
  searchBlogPosts(query: string): Promise<BlogPost[]>;
  getAllBlogPostSlugs(): Promise<{ slug: string; title: string }[]>;
  getBlogPost(id: number): Promise<BlogPost | undefined>;
  createBlogPost(post: InsertBlogPost): Promise<BlogPost>;
  updateBlogPost(id: number, post: Partial<BlogPost>): Promise<BlogPost | undefined>;
  deleteBlogPost(id: number): Promise<void>;
  publishBlogPost(id: number): Promise<BlogPost | undefined>;

  // Settings
  getSystemSetting(key: string): Promise<any>;
  setSystemSetting(key: string, value: any): Promise<void>;

  // Automation Runs
  createAutomationRun(run: InsertBlogAutomationRun): Promise<BlogAutomationRun>;
  updateAutomationRun(id: number, updates: Partial<BlogAutomationRun>): Promise<BlogAutomationRun | undefined>;
  getAutomationRuns(limit?: number): Promise<BlogAutomationRun[]>; 
  getAutomationRun(id: number): Promise<BlogAutomationRun | undefined>;
}

export class PostgresStorage implements IStorage {
  async getSystemSetting(key: string): Promise<any> {
    if (!db) throw new Error("Database not initialized");
    const [setting] = await db.select().from(systemSettings).where(eq(systemSettings.key, key));
    return setting?.value;
  }

  async setSystemSetting(key: string, value: any): Promise<void> {
    if (!db) throw new Error("Database not initialized");
    await db
      .insert(systemSettings)
      .values({ key, value })
      .onConflictDoUpdate({ target: systemSettings.key, set: { value, updatedAt: new Date() } });
  }

  async getBlogPosts(): Promise<BlogPost[]> {
    if (!db) throw new Error("Database not initialized");
    return await db.select().from(blogPosts).orderBy(desc(blogPosts.publishedAt));
  }

  async getRecentBlogPosts(limit: number): Promise<BlogPost[]> {
    if (!db) throw new Error("Database not initialized");
    return await db.select().from(blogPosts).orderBy(desc(blogPosts.publishedAt)).limit(limit);
  }

  async listBlogPosts(filters: { status?: string; category?: string; limit?: number; offset?: number } = {}): Promise<BlogPost[]> {
    if (!db) throw new Error("Database not initialized");
    
    let query = db.select().from(blogPosts);
    const conditions = [];

    if (filters.status) {
      conditions.push(eq(blogPosts.status, filters.status));
    }
    if (filters.category) {
      conditions.push(eq(blogPosts.category, filters.category));
    }

    // Apply conditions
    let queryWithConditions = conditions.length > 0 
      ? query.where(and(...conditions))
      : query;
      
    // Apply sorting and pagination
    return await queryWithConditions
      .orderBy(desc(blogPosts.publishedAt))
      .limit(filters.limit || 100)
      .offset(filters.offset || 0);
  }

  async getBlogPostBySlug(slug: string): Promise<BlogPost | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [post] = await db.select().from(blogPosts).where(eq(blogPosts.slug, slug));
    return post;
  }

  async getBlogPostsBySlugs(slugs: string[]): Promise<BlogPost[]> {
    if (!db) throw new Error("Database not initialized");
    if (slugs.length === 0) return [];
    
    return await db.select().from(blogPosts).where(inArray(blogPosts.slug, slugs));
  }

  async searchBlogPosts(query: string): Promise<BlogPost[]> {
    if (!db) throw new Error("Database not initialized");
    
    // Fetch recent published posts
    // We limit to 100 for performance, assuming relevant content is somewhat recent
    const posts = await db.select().from(blogPosts)
      .where(eq(blogPosts.status, 'published'))
      .orderBy(desc(blogPosts.publishedAt))
      .limit(100);
    
    const lowerQuery = query.toLowerCase();
    
    const typedPosts = posts as unknown as BlogPost[];
    return typedPosts.filter((p: BlogPost) => {
      // 1. Match Title
      if (p.title.toLowerCase().includes(lowerQuery)) return true;
      
      // 2. Match Keywords/Tags
      const seo = p.seoParams as { keywords?: string[] } | null;
      if (seo?.keywords && Array.isArray(seo.keywords)) {
        return seo.keywords.some(k => k.toLowerCase() === lowerQuery || k.toLowerCase().includes(lowerQuery));
      }
      
      return false;
    });
  }

  async getAllBlogPostSlugs(): Promise<{ slug: string; title: string }[]> {
    if (!db) throw new Error("Database not initialized");
    return await db.select({ slug: blogPosts.slug, title: blogPosts.title }).from(blogPosts).where(eq(blogPosts.status, 'published'));
  }

  async getBlogPost(id: number): Promise<BlogPost | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [post] = await db.select().from(blogPosts).where(eq(blogPosts.id, id));
    return post;
  }

  async createBlogPost(post: InsertBlogPost): Promise<BlogPost> {
    if (!db) throw new Error("Database not initialized");
    const [newPost] = await db.insert(blogPosts).values(post).returning();
    return newPost;
  }

  async updateBlogPost(id: number, post: Partial<BlogPost>): Promise<BlogPost | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [updatedPost] = await db
      .update(blogPosts)
      .set({ ...post, updatedAt: new Date() })
      .where(eq(blogPosts.id, id))
      .returning();
    return updatedPost;
  }

  async publishBlogPost(id: number): Promise<BlogPost | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [publishedPost] = await db
      .update(blogPosts)
      .set({ 
        status: "published", 
        publishedAt: new Date(),
        updatedAt: new Date() 
      })
      .where(eq(blogPosts.id, id))
      .returning();
    return publishedPost;
  }
  
  async deleteBlogPost(id: number): Promise<void> {
    if (!db) throw new Error("Database not initialized");
    await db.delete(blogPosts).where(eq(blogPosts.id, id));
  }

  async createContactSubmission(insertContact: InsertContact): Promise<ContactSubmission> {
    if (!db) throw new Error("Database not initialized");
    const [contact] = await db
      .insert(contactSubmissions)
      .values(insertContact)
      .returning();
    return contact;
  }

  async createNewsletterSubscriber(insertSubscriber: InsertNewsletter): Promise<NewsletterSubscriber> {
    if (!db) throw new Error("Database not initialized");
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

  async createDiagnostic(diagnostic: InsertDiagnostic): Promise<DiagnosticResult> {
    if (!db) throw new Error("Database not initialized");
    const [result] = await db
      .insert(diagnosticResults)
      .values(diagnostic)
      .returning();
    return result;
  }

  async getDiagnostics(): Promise<DiagnosticResult[]> {
    if (!db) throw new Error("Database not initialized");
    return await db
      .select()
      .from(diagnosticResults)
      .orderBy(diagnosticResults.createdAt);
  }

  async getRecentDiagnostics(limit: number): Promise<DiagnosticResult[]> {
    if (!db) throw new Error("Database not initialized");
    return await db
      .select()
      .from(diagnosticResults)
      .orderBy(desc(diagnosticResults.createdAt))
      .limit(limit);
  }

  async getDiagnostic(id: number): Promise<DiagnosticResult | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [result] = await db
      .select()
      .from(diagnosticResults)
      .where(eq(diagnosticResults.id, id));
    return result;
  }

  async getDiagnosticByUrl(url: string): Promise<DiagnosticResult | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [result] = await db
      .select()
      .from(diagnosticResults)
      .where(eq(diagnosticResults.url, url));
    return result;
  }

  async updateDiagnostic(id: number, updates: Partial<DiagnosticResult>): Promise<DiagnosticResult | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [result] = await db
      .update(diagnosticResults)
      .set(updates)
      .where(eq(diagnosticResults.id, id))
      .returning();
    return result;
  }

  async createAutomationRun(run: InsertBlogAutomationRun): Promise<BlogAutomationRun> {
    if (!db) throw new Error("Database not initialized");
    const [newRun] = await db.insert(blogAutomationRuns).values(run).returning();
    return newRun;
  }

  async updateAutomationRun(id: number, updates: Partial<BlogAutomationRun>): Promise<BlogAutomationRun | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [updated] = await db.update(blogAutomationRuns)
      .set(updates)
      .where(eq(blogAutomationRuns.id, id))
      .returning();
    return updated;
  }

  async getAutomationRuns(limit = 50): Promise<BlogAutomationRun[]> {
    if (!db) throw new Error("Database not initialized");
    return await db.select().from(blogAutomationRuns).orderBy(desc(blogAutomationRuns.startedAt)).limit(limit);
  }

  async getAutomationRun(id: number): Promise<BlogAutomationRun | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [run] = await db.select().from(blogAutomationRuns).where(eq(blogAutomationRuns.id, id));
    return run;
  }
}

export class SqliteStorage implements IStorage {
  async getSystemSetting(key: string): Promise<any> {
    if (!db) throw new Error("Database not initialized");
    const [setting] = await db.select().from(systemSettingsSqlite).where(eq(systemSettingsSqlite.key, key));
    return setting?.value;
  }

  async setSystemSetting(key: string, value: any): Promise<void> {
    if (!db) throw new Error("Database not initialized");
    // SQLite upsert
    const existing = await this.getSystemSetting(key);
    if (existing !== undefined) {
      await db.update(systemSettingsSqlite).set({ value, updatedAt: new Date() }).where(eq(systemSettingsSqlite.key, key));
    } else {
      await db.insert(systemSettingsSqlite).values({ key, value });
    }
  }

  async getBlogPosts(): Promise<BlogPost[]> {
    if (!db) throw new Error("Database not initialized");
    const posts = await db.select().from(blogPostsSqlite).orderBy(desc(blogPostsSqlite.publishedAt));
    return posts as BlogPost[];
  }

  async getRecentBlogPosts(limit: number): Promise<BlogPost[]> {
    if (!db) throw new Error("Database not initialized");
    const posts = await db.select().from(blogPostsSqlite).orderBy(desc(blogPostsSqlite.publishedAt)).limit(limit);
    return posts as BlogPost[];
  }

  async listBlogPosts(filters: { status?: string; category?: string; limit?: number; offset?: number } = {}): Promise<BlogPost[]> {
    if (!db) throw new Error("Database not initialized");
    
    let query = db.select().from(blogPostsSqlite);
    const conditions = [];

    if (filters.status) {
      conditions.push(eq(blogPostsSqlite.status, filters.status));
    }
    if (filters.category) {
      conditions.push(eq(blogPostsSqlite.category, filters.category));
    }

    let queryWithConditions = conditions.length > 0 
      ? query.where(and(...conditions))
      : query;
      
    const posts = await queryWithConditions
      .orderBy(desc(blogPostsSqlite.publishedAt))
      .limit(filters.limit || 100)
      .offset(filters.offset || 0);
      
    return posts as BlogPost[];
  }

  async getBlogPostBySlug(slug: string): Promise<BlogPost | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [post] = await db.select().from(blogPostsSqlite).where(eq(blogPostsSqlite.slug, slug));
    return post as BlogPost;
  }

  async getBlogPostsBySlugs(slugs: string[]): Promise<BlogPost[]> {
    if (!db) throw new Error("Database not initialized");
    if (slugs.length === 0) return [];
    
    const posts = await db.select().from(blogPostsSqlite).where(inArray(blogPostsSqlite.slug, slugs));
    return posts as BlogPost[];
  }
  
  async searchBlogPosts(query: string): Promise<BlogPost[]> {
    if (!db) throw new Error("Database not initialized");
    
    const posts = await db.select().from(blogPostsSqlite)
      .where(eq(blogPostsSqlite.status, 'published'))
      .orderBy(desc(blogPostsSqlite.publishedAt))
      .limit(100);
    
    const lowerQuery = query.toLowerCase();
    const typedPosts = posts as unknown as BlogPost[];
    
    return typedPosts.filter((p: BlogPost) => {
      if (p.title.toLowerCase().includes(lowerQuery)) return true;
      const seo = p.seoParams as { keywords?: string[] } | null;
      if (seo?.keywords && Array.isArray(seo.keywords)) {
        return seo.keywords.some(k => k.toLowerCase() === lowerQuery || k.toLowerCase().includes(lowerQuery));
      }
      return false;
    });
  }

  async getAllBlogPostSlugs(): Promise<{ slug: string; title: string }[]> {
    if (!db) throw new Error("Database not initialized");
    return await db.select({ slug: blogPostsSqlite.slug, title: blogPostsSqlite.title }).from(blogPostsSqlite).where(eq(blogPostsSqlite.status, 'published'));
  }

  async getBlogPost(id: number): Promise<BlogPost | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [post] = await db.select().from(blogPostsSqlite).where(eq(blogPostsSqlite.id, id));
    return post as BlogPost;
  }

  async createBlogPost(post: InsertBlogPost): Promise<BlogPost> {
    if (!db) throw new Error("Database not initialized");
    const [newPost] = await db.insert(blogPostsSqlite).values(post).returning();
    return newPost as BlogPost;
  }

  async updateBlogPost(id: number, post: Partial<BlogPost>): Promise<BlogPost | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [updatedPost] = await db
      .update(blogPostsSqlite)
      .set({ ...post, updatedAt: new Date() })
      .where(eq(blogPostsSqlite.id, id))
      .returning();
    return updatedPost as BlogPost;
  }

  async deleteBlogPost(id: number): Promise<void> {
    if (!db) throw new Error("Database not initialized");
    await db.delete(blogPostsSqlite).where(eq(blogPostsSqlite.id, id));
  }

  async publishBlogPost(id: number): Promise<BlogPost | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [publishedPost] = await db
      .update(blogPostsSqlite)
      .set({ 
        status: "published", 
        publishedAt: new Date(),
        updatedAt: new Date() 
      })
      .where(eq(blogPostsSqlite.id, id))
      .returning();
    return publishedPost as BlogPost;
  }

  async createContactSubmission(insertContact: InsertContact): Promise<ContactSubmission> {
    if (!db) throw new Error("Database not initialized");
    const [contact] = await db
      .insert(contactSubmissionsSqlite)
      .values(insertContact)
      .returning();
    return contact as ContactSubmission;
  }

  async createNewsletterSubscriber(insertSubscriber: InsertNewsletter): Promise<NewsletterSubscriber> {
    if (!db) throw new Error("Database not initialized");
    // SQLite doesn't support ON CONFLICT DO NOTHING nicely in all versions with Drizzle simple syntax sometimes,
    // but better-sqlite3 usually handles it.
    // However, for safety in SQLite we might check first.
    // Or try insert with ignore. Drizzle sqlite supports onConflictDoNothing.
    
    const [subscriber] = await db
      .insert(newsletterSubscribersSqlite)
      .values(insertSubscriber)
      .onConflictDoNothing()
      .returning();
      
    if (!subscriber) {
       const [existing] = await db
        .select()
        .from(newsletterSubscribersSqlite)
        .where(eq(newsletterSubscribersSqlite.email, insertSubscriber.email));
      return existing as NewsletterSubscriber;
    }
    return subscriber as NewsletterSubscriber;
  }

  async createDiagnostic(diagnostic: InsertDiagnostic): Promise<DiagnosticResult> {
    if (!db) throw new Error("Database not initialized");
    const [result] = await db
      .insert(diagnosticResultsSqlite)
      .values(diagnostic)
      .returning();
    return result as DiagnosticResult;
  }

  async getDiagnostics(): Promise<DiagnosticResult[]> {
    if (!db) throw new Error("Database not initialized");
    const results = await db
      .select()
      .from(diagnosticResultsSqlite)
      .orderBy(diagnosticResultsSqlite.createdAt);
    return results as DiagnosticResult[];
  }

  async getRecentDiagnostics(limit: number): Promise<DiagnosticResult[]> {
    if (!db) throw new Error("Database not initialized");
    const results = await db
      .select()
      .from(diagnosticResultsSqlite)
      .orderBy(desc(diagnosticResultsSqlite.createdAt))
      .limit(limit);
    return results as DiagnosticResult[];
  }

  async getDiagnostic(id: number): Promise<DiagnosticResult | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [result] = await db
      .select()
      .from(diagnosticResultsSqlite)
      .where(eq(diagnosticResultsSqlite.id, id));
    return result as DiagnosticResult;
  }

  async getDiagnosticByUrl(url: string): Promise<DiagnosticResult | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [result] = await db
      .select()
      .from(diagnosticResultsSqlite)
      .where(eq(diagnosticResultsSqlite.url, url));
    return result as DiagnosticResult;
  }

  async updateDiagnostic(id: number, updates: Partial<DiagnosticResult>): Promise<DiagnosticResult | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [result] = await db
      .update(diagnosticResultsSqlite)
      .set(updates)
      .where(eq(diagnosticResultsSqlite.id, id))
      .returning();
    return result as DiagnosticResult;
  }

  async createAutomationRun(run: InsertBlogAutomationRun): Promise<BlogAutomationRun> {
    if (!db) throw new Error("Database not initialized");
    const [newRun] = await db.insert(blogAutomationRunsSqlite).values(run).returning();
    return newRun as BlogAutomationRun;
  }

  async updateAutomationRun(id: number, updates: Partial<BlogAutomationRun>): Promise<BlogAutomationRun | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [updated] = await db.update(blogAutomationRunsSqlite)
      .set(updates)
      .where(eq(blogAutomationRunsSqlite.id, id))
      .returning();
    return updated as BlogAutomationRun;
  }

  async getAutomationRuns(limit = 50): Promise<BlogAutomationRun[]> {
    if (!db) throw new Error("Database not initialized");
    const runs = await db.select().from(blogAutomationRunsSqlite).orderBy(desc(blogAutomationRunsSqlite.startedAt)).limit(limit);
    return runs as BlogAutomationRun[];
  }

  async getAutomationRun(id: number): Promise<BlogAutomationRun | undefined> {
    if (!db) throw new Error("Database not initialized");
    const [run] = await db.select().from(blogAutomationRunsSqlite).where(eq(blogAutomationRunsSqlite.id, id));
    return run as BlogAutomationRun;
  }
}

export const storage = dbType === 'postgres' ? new PostgresStorage() : new SqliteStorage();
