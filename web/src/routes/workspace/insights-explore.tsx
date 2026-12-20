import { useState } from 'react'
import { useSearch } from '@tanstack/react-router'
import { format } from 'date-fns'
import { ExplorePage } from '@/components/explore/ExplorePage'
import { searchRecord } from '@/components/explore/explore-model'
import { PageFrame } from '@/components/layout/PageFrame'
import { InsightsGate } from '@/components/insights/InsightsGate'

// Explore: the question is the route's search, so the URL reopens the same report.
export default function InsightsExploreRoute() {
  return <InsightsGate><ExploreLibrary /></InsightsGate>
}

function ExploreLibrary() {
  const [today] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const search: unknown = useSearch({ strict: false })
  return (
    <PageFrame>
      <ExplorePage raw={searchRecord(search)} today={today} />
    </PageFrame>
  )
}
