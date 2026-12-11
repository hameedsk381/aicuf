import { and, asc, desc, eq, gte, sql } from "drizzle-orm"
import { db } from "./db"
import { siteContent } from "./db/schema"

export function listPublishedContent(kind: "event" | "news") {
  return db.select().from(siteContent)
    .where(and(eq(siteContent.kind, kind), eq(siteContent.status, "published")))
    .orderBy(kind === "event" ? asc(siteContent.date) : desc(siteContent.date), asc(siteContent.id))
}

export function listUpcomingEvents() {
  return db.select({
    slug: siteContent.slug,
    title: siteContent.title,
    date: siteContent.date,
    summary: siteContent.summary,
    location: siteContent.location,
  }).from(siteContent).where(and(
    eq(siteContent.kind, "event"),
    eq(siteContent.status, "published"),
    gte(siteContent.date, sql`(now() at time zone 'Asia/Kolkata')::date`),
  )).orderBy(asc(siteContent.date), asc(siteContent.id)).limit(3)
}

export async function getPublishedNews(slug: string) {
  const [article] = await db.select().from(siteContent).where(and(
    eq(siteContent.slug, slug), eq(siteContent.kind, "news"), eq(siteContent.status, "published"),
  )).limit(1)
  return article
}
