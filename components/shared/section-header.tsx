interface SectionHeaderProps {
  title: string
  description?: string
  align?: "left" | "center" | "right"
  titleColor?: "primary" | "maroon"
  subtitle?: string
  subtitleColor?: "primary" | "maroon"
}

export default function SectionHeader({
  title,
  description,
  align = "center",
  titleColor = "maroon",
  subtitle,
  subtitleColor = "primary",
}: SectionHeaderProps) {
  const alignClass = {
    left: "items-start text-left",
    center: "items-center text-center",
    right: "items-end text-right",
  }

  const titleColorClass = {
    primary: "text-primary",
    maroon: "text-maroon",
  }

  const subtitleColorClass = {
    primary: "text-primary",
    maroon: "text-maroon",
  }

  return (
    <div className={`flex flex-col ${alignClass[align]} site-heading-spacing`}>
      <div className={`flex min-w-0 flex-col gap-2.5 ${alignClass[align]}`}>
        {subtitle && (
          <div className="flex items-center gap-2">
            {align !== "right" && <div className="h-0.5 w-6 sm:w-9 bg-primary"></div>}
            <span className={`text-sm font-light ${subtitleColorClass[subtitleColor]}`}>{subtitle}</span>
            {align !== "left" && <div className="h-0.5 w-6 sm:w-9 bg-primary"></div>}
          </div>
        )}
        <h2 className={`site-section-title font-light tracking-tight ${titleColorClass[titleColor]}`}>{title}</h2>
        {description && (
          <p className="site-lead text-muted-foreground">
            {description}
          </p>
        )}
      </div>
    </div>
  )
}
