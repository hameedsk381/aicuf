"use client"

import { motion } from "framer-motion"
import { Calendar, MapPin } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"

type UpcomingEvent = {
  slug: string
  title: string
  date: string
  summary: string
  location: string | null
}

const eventDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "UTC" })

export default function EventsPreview({
  events,
  title = "Upcoming Events",
  subtitle = "Join Us",
}: {
  events: UpcomingEvent[] | undefined
  title?: string
  subtitle?: string
}) {
  const fadeInUp = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.6 },
    },
  }

  return (
    <section id="events" className="w-full site-section bg-blue-50">
      <div className="site-container">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={fadeInUp}
          className="flex flex-col items-center justify-center space-y-4 text-center site-heading-spacing"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-center gap-2 mb-4">
              <div className="h-1 w-12 bg-maroon"></div>
              <span className="text-sm font-light text-maroon">{subtitle}</span>
              <div className="h-1 w-12 bg-maroon"></div>
            </div>
            <h2 className="site-section-title font-light tracking-tighter text-maroon">{title}</h2>
            <p className="site-lead mx-auto text-muted-foreground">
              Join us for these upcoming events and activities.
            </p>
          </div>
        </motion.div>
        {!events?.length ? (
          <p className="text-center text-muted-foreground">
            {events ? "No upcoming events are scheduled." : "Upcoming events are temporarily unavailable."}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:gap-8 md:grid-cols-2 lg:grid-cols-3">
            {events.map((event, index) => (
              <motion.div
                key={event.slug}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                whileHover={{ y: -5 }}
                className="group relative overflow-hidden border border-primary/10 site-card-padding transition-all hover:border-primary/30 hover:shadow-sm"
              >
                <div className="flex items-center gap-4 mb-4">
                  <Calendar className="h-5 w-5 text-primary" />
                  <time dateTime={event.date} className="text-sm text-muted-foreground font-extralight">{eventDate.format(new Date(event.date))}</time>
                </div>
                <h3 className="text-xl font-light mb-2 text-maroon">{event.title}</h3>
                <p className="text-muted-foreground font-extralight">{event.summary}</p>
                {event.location && (
                  <div className="flex items-center gap-4 mt-4">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground font-extralight">{event.location}</span>
                  </div>
                )}
                <Link href="/register">
                  <Button className="mt-6 w-full rounded-none bg-maroon hover:bg-maroon/90 text-white">
                    Register Now
                  </Button>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="flex justify-center mt-6 md:mt-9"
        >
          <Link href="/events">
            <Button variant="outline" className="rounded-none border-primary hover:bg-blue-50 text-primary">
              View All Events
            </Button>
          </Link>
        </motion.div>
      </div>
    </section>
  )
}
