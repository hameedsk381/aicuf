"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Calendar, MapPin, Filter } from "lucide-react"

interface EventFiltersProps {
  events: { location: string; date: string; type: string }[]
  onFilterChange: (filters: EventFilters) => void
}

export interface EventFilters {
  location: string
  month: string
  type: string
}

export default function EventFilters({ events, onFilterChange }: EventFiltersProps) {
  const [filters, setFilters] = useState<EventFilters>({
    location: "all",
    month: "all",
    type: "all",
  })

  const handleFilterChange = (key: keyof EventFilters, value: string) => {
    const newFilters = { ...filters, [key]: value }
    setFilters(newFilters)
    onFilterChange(newFilters)
  }

  const clearFilters = () => {
    const defaultFilters: EventFilters = {
      location: "all",
      month: "all",
      type: "all",
    }
    setFilters(defaultFilters)
    onFilterChange(defaultFilters)
  }

  const hasActiveFilters = Object.values(filters).some(v => v !== "all")

  const locations = [...new Set(events.map(({ location }) => location).filter(Boolean))].sort()
  const months = [...new Set(events.map(({ date }) => date.slice(0, 7)))].sort()
  const types = [...new Set(events.map(({ type }) => type))].sort()

  return (
    <div className="bg-blue-50 border border-primary/10 rounded-lg p-6 mb-8">
      <div className="flex items-center gap-2 mb-4">
        <Filter className="h-5 w-5 text-primary" />
        <h3 className="text-lg font-light text-maroon">Filter Events</h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-light text-muted-foreground mb-2">
            <MapPin className="inline h-4 w-4 mr-1" />
            Location
          </label>
          <Select value={filters.location} onValueChange={(value) => handleFilterChange("location", value)}>
            <SelectTrigger aria-label="Location">
              <SelectValue placeholder="All Locations" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Locations</SelectItem>
              {locations.map((location) => <SelectItem key={location} value={location}>{location}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="block text-sm font-light text-muted-foreground mb-2">
            <Calendar className="inline h-4 w-4 mr-1" />
            Month
          </label>
          <Select value={filters.month} onValueChange={(value) => handleFilterChange("month", value)}>
            <SelectTrigger aria-label="Month">
              <SelectValue placeholder="All Months" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Months</SelectItem>
              {months.map((month) => (
                <SelectItem key={month} value={month}>
                  {new Date(month + "-01T00:00:00").toLocaleDateString("en", { month: "long", year: "numeric" })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="block text-sm font-light text-muted-foreground mb-2">
            Event Type
          </label>
          <Select value={filters.type} onValueChange={(value) => handleFilterChange("type", value)}>
            <SelectTrigger aria-label="Event type">
              <SelectValue placeholder="All Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              {types.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {hasActiveFilters && (
        <div className="mt-4">
          <Button
            onClick={clearFilters}
            variant="outline"
            className="rounded-none border-primary text-primary hover:bg-primary/10"
          >
            Clear Filters
          </Button>
        </div>
      )}
    </div>
  )
}
