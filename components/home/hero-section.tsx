"use client"

import { Button } from "@/components/ui/button"
import Image from "next/image"
import Link from "next/link"
import { motion } from "framer-motion"
import { Carousel } from "@/components/ui/carousel"
import { Vote } from "lucide-react"

export default function HeroSection() {
  const fadeInUp = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.6 },
    },
  }

  const carouselImages = [
    {
      src: "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/IMG-20250518-WA0053.jpg-e2MTkZg1HsdxBzPxQBbliv3vs2U2r1.jpeg",
      alt: "APTSAICUF members participating in the #EmpowerHerPeriod awareness campaign",
    },
    {
      src: "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/IMG-20250518-WA0052.jpg-p3oCH80RViVhUZWJIOMzFQYeMr5cJf.jpeg",
      alt: "Young students raising awareness about menstruation taboos with AICUF",
    },
    {
      src: "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/IMG-20250518-WA0054.jpg-wW05yWzg2y5waswZ9KLRaWaC2hwta0.jpeg",
      alt: "AICUF members at YESJ Centre giving thumbs up during a gathering",
    },
  ]

  return (
    <section className="w-full py-14 md:py-24 lg:py-32 overflow-hidden bg-gradient-to-b from-blue-50 to-white">
      <div className="container px-4 md:px-6">
        <div className="grid gap-6 lg:grid-cols-[1fr_500px] lg:gap-12 xl:grid-cols-[1fr_600px]">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={fadeInUp}
            className="flex flex-col justify-center space-y-6 sm:space-y-8"
          >
            <div className="space-y-4">
              <div className="inline-flex items-center rounded-full border px-3 py-1 text-sm font-medium text-maroon bg-red-50 w-fit">
                <span className="flex h-2 w-2 rounded-full bg-maroon mr-2"></span>
                Celebrating 100 Years
              </div>
              <h1 className="text-4xl font-bold tracking-tight sm:text-5xl xl:text-6xl/none text-foreground">
                Andhra-Telangana <span className="text-maroon">All India Catholic University Federation</span>
              </h1>
              <p className="max-w-[600px] text-muted-foreground text-lg md:text-xl leading-relaxed">
                Empowering Catholic students to be agents of social change through faith, justice, and leadership since 1924.
              </p>
            </div>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6, duration: 0.5 }}
              className="space-y-4"
            >
              <div className="flex flex-wrap gap-2.5 sm:gap-3" role="group" aria-label="Election actions">
                <Button asChild className="h-12 gap-2 bg-maroon px-4 text-base font-semibold text-white shadow-sm hover:bg-maroon/90 sm:px-5">
                  <Link href="/vote"><Vote className="h-5 w-5" aria-hidden="true" /> Cast your vote</Link>
                </Button>
                <Button asChild variant="outline" className="h-12 border-maroon/30 bg-white px-4 text-base font-semibold text-maroon hover:bg-red-50 sm:px-5">
                  <Link href="/voter/register">Register to vote</Link>
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-maroon">
                <Link href="/register" className="inline-flex min-h-9 items-center underline-offset-4 hover:underline">Join APTSAICUF Today</Link>
                <Link href="/about" className="inline-flex min-h-9 items-center underline-offset-4 hover:underline">Learn More</Link>
              </div>
            </motion.div>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="flex justify-center items-center"
          >
            <Carousel className="w-full h-[240px] xs:h-[280px] sm:h-[320px] lg:h-[400px] rounded-lg shadow-lg overflow-hidden">
              {carouselImages.map((image, index) => (
                <div key={index} className="relative w-full h-full">
                  <Image
                    src={image.src || "/placeholder.svg"}
                    alt={image.alt}
                    fill
                    className="object-cover"
                    priority={index === 0}
                    placeholder="blur"
                    blurDataURL="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIAAoDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAhEAACAQMDBQAAAAAAAAAAAAABAgMABAUGIWEREiMxUf/EABUBAQEAAAAAAAAAAAAAAAAAAAMF/8QAGhEAAgIDAAAAAAAAAAAAAAAAAAECEgMRkf/aAAwDAQACEQMRAD8AltJagyeH0AthI5xdrLcNM91BF5pX2HaH9bcfaSXWGaRmknyJckliyjqTzSlT54b6bk+h0R//2Q=="
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent"></div>
                </div>
              ))}
            </Carousel>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
