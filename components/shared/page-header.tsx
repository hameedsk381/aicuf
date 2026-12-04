"use client"

import { motion } from "framer-motion"

interface PageHeaderProps {
  title: string
  description?: string
  bgClass?: string
}

export default function PageHeader({ title, description, bgClass = "bg-blue-50" }: PageHeaderProps) {
  return (
    <section className={`w-full site-page-band ${bgClass}`}>
      <div className="site-container">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-center"
        >
          <div className="mx-auto max-w-3xl space-y-2.5">
            <h1 className="site-page-title font-light tracking-tight text-maroon">{title}</h1>
            {description && (
              <p className="site-lead mx-auto text-muted-foreground">
                {description}
              </p>
            )}
          </div>
        </motion.div>
      </div>
    </section>
  )
}
