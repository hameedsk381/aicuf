import { listPublishedContent } from "@/lib/content"
import EventsView from "./events-view"

export const dynamic = "force-dynamic"

export default async function EventsPage() {
  const events = await listPublishedContent("event")
  return <EventsView allEvents={events.map((event) => ({
    title: event.title,
    date: event.date,
    description: event.summary,
    location: event.location ?? "",
    type: event.category,
    fee: event.fee || undefined,
    deadline: event.deadline || undefined,
  }))} />
}
