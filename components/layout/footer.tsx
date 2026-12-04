import Image from "next/image"
import Link from "next/link"
import { Instagram, Facebook, Mail, Phone } from "lucide-react"
import { siteConfig } from "@/lib/config"

export default function Footer() {
  return (
    <footer className="w-full border-t py-8 sm:py-10 bg-white" role="contentinfo">
      <div className="site-container">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8 mb-6 sm:mb-8">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center gap-2">
              <Image
                src="/aicuf-centennial-logo.png"
                alt="AICUF Centennial Logo"
                width={40}
                height={40}
                className="rounded-full"
              />
              <span className="text-lg font-light text-maroon">{siteConfig.name}</span>
            </div>
            <p className="text-sm text-muted-foreground font-extralight">
              {siteConfig.description}
            </p>
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <h3 className="text-sm font-semibold text-maroon">Contact Us</h3>
            <div className="flex flex-col gap-2">
              <a href={`mailto:${siteConfig.contact.email}`} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors">
                <Mail className="h-4 w-4" />
                <span className="min-w-0 break-words">{siteConfig.contact.email}</span>
              </a>
              <a href={`tel:${siteConfig.contact.phone.replace(/\s/g, '')}`} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors">
                <Phone className="h-4 w-4" />
                <span>{siteConfig.contact.phone}</span>
              </a>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <h3 className="text-sm font-semibold text-maroon">Follow Us</h3>
            <div className="flex gap-4">
              <a 
                href={siteConfig.social.instagram}
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center justify-center w-10 h-10 rounded-full border border-primary/20 hover:bg-primary/10 hover:border-primary/40 transition-colors"
                aria-label="Follow us on Instagram"
              >
                <Instagram className="h-5 w-5 text-primary" />
              </a>
              <a 
                href={siteConfig.social.facebook}
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center justify-center w-10 h-10 rounded-full border border-primary/20 hover:bg-primary/10 hover:border-primary/40 transition-colors"
                aria-label="Follow us on Facebook"
              >
                <Facebook className="h-5 w-5 text-primary" />
              </a>
            </div>
          </div>
        </div>

        <div className="flex flex-col xl:flex-row items-center justify-between gap-3 pt-5 sm:pt-6 border-t">
          <p className="text-center text-sm leading-relaxed text-muted-foreground xl:text-left font-extralight">
            © {new Date().getFullYear()} Andhra-Telangana All India Catholic University Federation. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-center xl:justify-end">
            <Link
              href="/privacy-policy"
              className="text-sm text-muted-foreground hover:text-primary transition-colors font-extralight"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              className="text-sm text-muted-foreground hover:text-primary transition-colors font-extralight"
            >
              Terms of Service
            </Link>
            <Link
              href="/cookies"
              className="text-sm text-muted-foreground hover:text-primary transition-colors font-extralight"
            >
              Cookie Policy
            </Link>
            <a
              href="https://hamathopc.in"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-muted-foreground hover:text-primary transition-colors font-extralight"
            >
              Built by Hamath OPC Pvt Ltd
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
