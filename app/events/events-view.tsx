"use client"

import { useState, useMemo } from "react"
import Header from "@/components/layout/header"
import Footer from "@/components/layout/footer"
import PageHeader from "@/components/shared/page-header"
import SectionHeader from "@/components/shared/section-header"
import NewsletterSection from "@/components/home/newsletter-section"
import { Calendar, MapPin, List, CalendarDays } from "lucide-react"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import EventFilters, { EventFilters as EventFiltersType } from "@/components/event-filters"
import CalendarView from "@/components/calendar-view"

interface Event {
  date: string
  title: string
  description: string
  location: string
  fee?: string
  deadline?: string
  type: string
}

export default function EventsView({ allEvents }: { allEvents: Event[] }) {
  const [filters, setFilters] = useState<EventFiltersType>({
    location: "all",
    month: "all",
    type: "all",
  })
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list')

  const filteredEvents = useMemo(() => {
    return allEvents.filter((event) => {
      const eventMonth = event.date.slice(0, 7)

      const locationMatch = filters.location === "all" ||
        event.location === filters.location

      const monthMatch = filters.month === "all" || eventMonth === filters.month

      const typeMatch = filters.type === "all" || event.type === filters.type

      return locationMatch && monthMatch && typeMatch
    })
  }, [allEvents, filters])

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: allEvents.map((event) => ({
      "@type": "Event",
      name: event.title,
      description: event.description,
      startDate: event.date,
      location: { "@type": "Place", name: event.location },
    })),
  }

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <Header />
      <main className="flex-1" id="main-content">
        <script type="application/ld+json" dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }} />
        <PageHeader
          title="Events & Activities"
          description="Join us for these upcoming events and activities to get involved with APTSAICUF."
        />

        <section className="w-full site-section bg-white">
          <div className="site-container">
            <div className="flex flex-wrap items-center justify-end gap-2 mb-4 sm:mb-6">
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => setViewMode('list')}
                  variant={viewMode === 'list' ? 'default' : 'outline'}
                  className={`rounded-none ${viewMode === 'list' ? 'bg-maroon hover:bg-maroon/90 text-white' : 'border-primary text-primary'}`}
                >
                  <List className="h-4 w-4 mr-2" />
                  List View
                </Button>
                <Button
                  onClick={() => setViewMode('calendar')}
                  variant={viewMode === 'calendar' ? 'default' : 'outline'}
                  className={`rounded-none ${viewMode === 'calendar' ? 'bg-maroon hover:bg-maroon/90 text-white' : 'border-primary text-primary'}`}
                >
                  <CalendarDays className="h-4 w-4 mr-2" />
                  Calendar View
                </Button>
              </div>
            </div>

            <EventFilters events={allEvents} onFilterChange={setFilters} />

            {filteredEvents.length === 0 && (
              <div className="text-center py-12">
                <p className="text-muted-foreground font-extralight">No events found matching your filters. Try adjusting your search criteria.</p>
              </div>
            )}

            {viewMode === 'calendar' ? (
              <CalendarView
                events={filteredEvents.map(e => ({
                  date: e.date,
                  title: e.title,
                  type: e.type,
                  location: e.location
                }))}
              />
            ) : (
              <>
            <SectionHeader
              title="Upcoming Events"
              description={`${filteredEvents.length} event${filteredEvents.length !== 1 ? 's' : ''} found`}
              subtitle="Join Us"
            />
            <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:gap-8 md:grid-cols-2">
              {filteredEvents.map((event, index) => {
                const eventDate = new Date(event.date + "T00:00:00")
                const formattedDate = eventDate.toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric'
                })

                return (
                  <div key={index} className="group relative overflow-hidden border border-primary/10 site-card-padding transition-all hover:border-primary/30 hover:shadow-sm rounded-lg bg-white">
                    <div className="flex items-center gap-4 mb-4">
                      <Calendar className="h-5 w-5 text-primary" />
                      <span className="text-sm text-muted-foreground font-extralight">{formattedDate}</span>
                    </div>
                    <h3 className="text-xl font-light mb-2 text-maroon">{event.title}</h3>
                    <p className="text-muted-foreground font-extralight">{event.description}</p>
                    <div className="flex items-center gap-4 mt-4">
                      <MapPin className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground font-extralight">{event.location}</span>
                    </div>
                    {(event.fee || event.deadline) && (
                      <div className="mt-6 flex flex-col gap-2">
                        {event.fee && (
                          <div className="flex justify-between items-center">
                            <span className="text-sm font-light">Registration Fee:</span>
                            <span className="text-sm font-light">{event.fee}</span>
                          </div>
                        )}
                        {event.deadline && (
                          <div className="flex justify-between items-center">
                            <span className="text-sm font-light">Registration Deadline:</span>
                            <span className="text-sm font-light">{event.deadline}</span>
                          </div>
                        )}
                      </div>
                    )}
                    <Link href="/register">
                      <Button className="mt-4 w-full rounded-none bg-maroon hover:bg-maroon/90 text-white">
                        Register Now
                      </Button>
                    </Link>
                  </div>
                )
              })}
            </div>
                </>
            )}
          </div>
        </section>

        <section className="w-full site-section bg-blue-50">
          <div className="site-container">
            <SectionHeader
              title="Centennial Celebration Events"
              description="Special events to celebrate 100 years of AICUF"
              subtitle="1924-2024"
            />
            <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:gap-8 md:grid-cols-2 lg:grid-cols-3">
              <div className="group relative overflow-hidden border border-primary/10 site-card-padding transition-all hover:border-primary/30 hover:shadow-sm rounded-lg bg-white">
                <div className="flex items-center gap-4 mb-4">
                  <Calendar className="h-5 w-5 text-primary" />
                  <span className="text-sm text-muted-foreground font-extralight">October 10, 2024</span>
                </div>
                <h3 className="text-xl font-light mb-2 text-maroon">Centennial Inauguration</h3>
                <p className="text-muted-foreground font-extralight">
                  The official inauguration of the centennial year celebrations with special guests and cultural
                  programs.
                </p>
                <div className="flex items-center gap-4 mt-4">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground font-extralight">Chennai, Tamil Nadu</span>
                </div>
                <Button className="mt-6 w-full rounded-none bg-maroon hover:bg-maroon/90 text-white">Learn More</Button>
              </div>
              <div className="group relative overflow-hidden border border-primary/10 site-card-padding transition-all hover:border-primary/30 hover:shadow-sm rounded-lg bg-white">
                <div className="flex items-center gap-4 mb-4">
                  <Calendar className="h-5 w-5 text-primary" />
                  <span className="text-sm text-muted-foreground font-extralight">November 15-20, 2024</span>
                </div>
                <h3 className="text-xl font-light mb-2 text-maroon">National Symposium</h3>
                <p className="text-muted-foreground font-extralight">
                  A national symposium on &quot;100 Years of Student Activism: Challenges and Opportunities&quot; with keynote
                  speakers and panel discussions.
                </p>
                <div className="flex items-center gap-4 mt-4">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground font-extralight">Delhi, India</span>
                </div>
                <Button className="mt-6 w-full rounded-none bg-maroon hover:bg-maroon/90 text-white">Learn More</Button>
              </div>
              <div className="group relative overflow-hidden border border-primary/10 site-card-padding transition-all hover:border-primary/30 hover:shadow-sm rounded-lg bg-white">
                <div className="flex items-center gap-4 mb-4">
                  <Calendar className="h-5 w-5 text-primary" />
                  <span className="text-sm text-muted-foreground font-extralight">December 8, 2024</span>
                </div>
                <h3 className="text-xl font-light mb-2 text-maroon">Centennial Mass</h3>
                <p className="text-muted-foreground font-extralight">
                  A special Mass to commemorate 100 years of AICUF, followed by a cultural program and fellowship
                  dinner.
                </p>
                <div className="flex items-center gap-4 mt-4">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground font-extralight">Bangalore, Karnataka</span>
                </div>
                <Button className="mt-6 w-full rounded-none bg-maroon hover:bg-maroon/90 text-white">Learn More</Button>
              </div>
            </div>
          </div>
        </section>

        <NewsletterSection />
      </main>
      <Footer />
    </div>
  )
}