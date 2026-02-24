import { pgTable, text, serial, timestamp, boolean, jsonb, integer } from "drizzle-orm/pg-core";
import { sqliteTable, text as textSqlite, integer as integerSqlite } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// ==========================================
// POSTGRES SCHEMAS (Primary/Production)
// ==========================================

export const contactSubmissions = pgTable("contact_submissions", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  message: text("message").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const newsletterSubscribers = pgTable("newsletter_subscribers", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  active: boolean("active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

export const diagnosticResults = pgTable("diagnostic_results", {
  id: serial("id").primaryKey(),
  url: text("url").notNull(),
  hostname: text("hostname").notNull(),
  scores: jsonb("scores").notNull(),
  checks: jsonb("checks").notNull(),
  diagnosis: jsonb("diagnosis").notNull(),
  suggestions: jsonb("suggestions").notNull(),
  insights: jsonb("insights").notNull(),
  pdfUrl: text("pdf_url"),
  pdfGeneratedAt: timestamp("pdf_generated_at"),
  consent: boolean("consent").default(false),
  leadStage: text("lead_stage").default("frio"), // frio, morno, quente
  opportunity: text("opportunity").default("vender_site"), // vender_site, site_trafego, trafego
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const blogPosts = pgTable("blog_posts", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  content: text("content").notNull(), // HTML renderizado (cache)
  contentJson: jsonb("content_json"), // Estrutura em blocos para IA/Editor
  category: text("category").notNull(),
  excerpt: text("excerpt").notNull(),
  coverImage: text("cover_image"),
  coverImageAlt: text("cover_image_alt"),
  author: text("author").notNull(),
  authorRole: text("author_role"),
  authorBio: text("author_bio"),
  publishedAt: timestamp("published_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  readingTime: text("reading_time"),
  status: text("status").default("draft"), // draft, review, scheduled, published
  seoParams: jsonb("seo_params"), // Deprecated/Legacy
  metaTitle: text("meta_title"),
  metaDescription: text("meta_description"),
  canonicalPath: text("canonical_path"),
  toc: jsonb("toc"),
  relatedPosts: jsonb("related_posts"), // array of slugs
  internalLinks: jsonb("internal_links"), // slugs citados
  sourceRefs: jsonb("source_refs"), // fontes usadas
});

export const systemSettings = pgTable("system_settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const blogAutomationRuns = pgTable("blog_automation_runs", {
  id: serial("id").primaryKey(),
  startedAt: timestamp("started_at").defaultNow(),
  finishedAt: timestamp("finished_at"),
  status: text("status").notNull(), // SUCCESS, SKIP, FAIL
  reason: text("reason"),
  analysisSnapshot: jsonb("analysis_snapshot"),
  decisionSnapshot: jsonb("decision_snapshot"),
  generationSnapshot: jsonb("generation_snapshot"),
  postId: integer("post_id"),
});

// ==========================================
// SQLITE SCHEMAS (Local/Fallback)
// ==========================================

export const contactSubmissionsSqlite = sqliteTable("contact_submissions", {
  id: integerSqlite("id").primaryKey({ autoIncrement: true }),
  name: textSqlite("name").notNull(),
  email: textSqlite("email").notNull(),
  message: textSqlite("message").notNull(),
  createdAt: integerSqlite("created_at", { mode: "timestamp" }).default(new Date()),
});

export const newsletterSubscribersSqlite = sqliteTable("newsletter_subscribers", {
  id: integerSqlite("id").primaryKey({ autoIncrement: true }),
  email: textSqlite("email").notNull().unique(),
  active: integerSqlite("active", { mode: "boolean" }).default(true),
  createdAt: integerSqlite("created_at", { mode: "timestamp" }).default(new Date()),
});

export const diagnosticResultsSqlite = sqliteTable("diagnostic_results", {
  id: integerSqlite("id").primaryKey({ autoIncrement: true }),
  url: textSqlite("url").notNull(),
  hostname: textSqlite("hostname").notNull(),
  scores: textSqlite("scores", { mode: "json" }).notNull(),
  checks: textSqlite("checks", { mode: "json" }).notNull(),
  diagnosis: textSqlite("diagnosis", { mode: "json" }).notNull(),
  suggestions: textSqlite("suggestions", { mode: "json" }).notNull(),
  insights: textSqlite("insights", { mode: "json" }).notNull(),
  pdfUrl: textSqlite("pdf_url"),
  pdfGeneratedAt: integerSqlite("pdf_generated_at", { mode: "timestamp" }),
  consent: integerSqlite("consent", { mode: "boolean" }).default(false),
  leadStage: textSqlite("lead_stage").default("frio"),
  opportunity: textSqlite("opportunity").default("vender_site"),
  notes: textSqlite("notes"),
  createdAt: integerSqlite("created_at", { mode: "timestamp" }).default(new Date()),
});

export const systemSettingsSqlite = sqliteTable("system_settings", {
  id: integerSqlite("id").primaryKey({ autoIncrement: true }),
  key: textSqlite("key").notNull().unique(),
  value: textSqlite("value", { mode: "json" }).notNull(),
  updatedAt: integerSqlite("updated_at", { mode: "timestamp" }).default(new Date()),
});

export const blogPostsSqlite = sqliteTable("blog_posts", {
  id: integerSqlite("id").primaryKey({ autoIncrement: true }),
  slug: textSqlite("slug").notNull().unique(),
  title: textSqlite("title").notNull(),
  content: textSqlite("content").notNull(),
  contentJson: textSqlite("content_json", { mode: "json" }),
  category: textSqlite("category").notNull(),
  excerpt: textSqlite("excerpt").notNull(),
  coverImage: textSqlite("cover_image"),
  coverImageAlt: textSqlite("cover_image_alt"),
  author: textSqlite("author").notNull(),
  authorRole: textSqlite("author_role"),
  authorBio: textSqlite("author_bio"),
  publishedAt: integerSqlite("published_at", { mode: "timestamp" }).default(new Date()),
  updatedAt: integerSqlite("updated_at", { mode: "timestamp" }).default(new Date()),
  readingTime: textSqlite("reading_time"),
  status: textSqlite("status").default("draft"),
  seoParams: textSqlite("seo_params", { mode: "json" }),
  metaTitle: textSqlite("meta_title"),
  metaDescription: textSqlite("meta_description"),
  canonicalPath: textSqlite("canonical_path"),
  toc: textSqlite("toc", { mode: "json" }),
  relatedPosts: textSqlite("related_posts", { mode: "json" }),
  internalLinks: textSqlite("internal_links", { mode: "json" }),
  sourceRefs: textSqlite("source_refs", { mode: "json" }),
});

export const blogAutomationRunsSqlite = sqliteTable("blog_automation_runs", {
  id: integerSqlite("id").primaryKey({ autoIncrement: true }),
  startedAt: integerSqlite("started_at", { mode: "timestamp" }).default(new Date()),
  finishedAt: integerSqlite("finished_at", { mode: "timestamp" }),
  status: textSqlite("status").notNull(),
  reason: textSqlite("reason"),
  analysisSnapshot: textSqlite("analysis_snapshot", { mode: "json" }),
  decisionSnapshot: textSqlite("decision_snapshot", { mode: "json" }),
  generationSnapshot: textSqlite("generation_snapshot", { mode: "json" }),
  postId: integerSqlite("post_id"),
});

// ==========================================
// ZOD SCHEMAS & TYPES
// ==========================================

// We use the Postgres schema for Zod generation as the 'canonical' type source
export const insertContactSchema = createInsertSchema(contactSubmissions).omit({ 
  id: true, 
  createdAt: true 
});

export const insertNewsletterSchema = createInsertSchema(newsletterSubscribers).omit({ 
  id: true, 
  active: true,
  createdAt: true 
});

export const insertDiagnosticSchema = createInsertSchema(diagnosticResults).omit({
  id: true,
  createdAt: true
});

export const insertBlogPostSchema = createInsertSchema(blogPosts).omit({
  id: true,
  publishedAt: true,
  updatedAt: true
});

export const insertBlogAutomationRunSchema = createInsertSchema(blogAutomationRuns).omit({
  id: true,
  startedAt: true
});

export type InsertContact = z.infer<typeof insertContactSchema>;
export type ContactSubmission = typeof contactSubmissions.$inferSelect;

export type InsertNewsletter = z.infer<typeof insertNewsletterSchema>;
export type NewsletterSubscriber = typeof newsletterSubscribers.$inferSelect;

export type InsertDiagnostic = z.infer<typeof insertDiagnosticSchema>;
export type DiagnosticResult = typeof diagnosticResults.$inferSelect;

export type InsertBlogPost = z.infer<typeof insertBlogPostSchema>;
export type BlogPost = typeof blogPosts.$inferSelect;

export type InsertBlogAutomationRun = z.infer<typeof insertBlogAutomationRunSchema>;
export type BlogAutomationRun = typeof blogAutomationRuns.$inferSelect;
