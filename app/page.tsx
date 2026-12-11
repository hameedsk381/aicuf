import dynamic from "next/dynamic"
import Header from "@/components/layout/header"
import Footer from "@/components/layout/footer"
import HeroSection from "@/components/home/hero-section"
import { getCurrentElection, nominationsAreOpen } from "@/lib/election"
import { listUpcomingEvents } from "@/lib/content"

export const revalidate = 0

const AboutPreview = dynamic(() => import("@/components/home/about-preview"))
const MissionVision = dynamic(() => import("@/components/home/mission-vision"))
const ProgramsPreview = dynamic(() => import("@/components/home/programs-preview"))
const EventsPreview = dynamic(() => import("@/components/home/events-preview"))
const CentennialCelebration = dynamic(() => import("@/components/home/centennial-celebration"))
const GalleryPreview = dynamic(() => import("@/components/home/gallery-preview"))
const ContactPreview = dynamic(() => import("@/components/home/contact-preview"))
const NewsletterSection = dynamic(() => import("@/components/home/newsletter-section"))

export default async function Home() {
  const [election, events] = await Promise.all([
    getCurrentElection().catch((error: unknown) => {
      console.error("Could not load the homepage election status", error)
      return undefined
    }),
    listUpcomingEvents().catch((error: unknown) => {
      console.error("Could not load upcoming events", error)
      return undefined
    }),
  ])

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <Header />
      <main className="flex-1" id="main-content" role="main">
        <HeroSection nominationsOpen={nominationsAreOpen(election)} />
        <AboutPreview />
        <MissionVision />
        <ProgramsPreview />
        <EventsPreview events={events} />
        <CentennialCelebration />
        <GalleryPreview />
        <ContactPreview />
        <NewsletterSection />
      </main>
      <Footer />
    </div>
  )
}
