import type { ExploreRecordType } from '@/lib/api/explore'
import { Button } from '@/components/ui/button'
import { CardDescription, CardTitle } from '@/components/ui/card'
import { Grid, Inline, Stack } from '@/components/ui/stack'

// The first screen of an empty Explore: one card per record type the person can read.
// Two columns on a phone, more as the width allows. Cards grow with their text; the description clamps to two lines.
export function RecordCards({ records, onPick }: Readonly<{ records: readonly ExploreRecordType[]; onPick: (record: ExploreRecordType) => void }>) {
  return (
    <Stack className="gap-3 rounded-ws-card border border-ws-line bg-ws-paper p-5">
      <CardTitle className="text-base">Build a report nobody made yet</CardTitle>
      <CardDescription>Pick the records to count. Then choose what to measure and what to split it by. You’ll see a chart and a table straight away.</CardDescription>
      <Grid className="grid-cols-2 gap-2 tablet:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
        {records.map((record) => (
          <Button key={record.record_type} type="button" variant="quiet" onClick={() => { onPick(record) }} className="h-auto min-h-0 w-full min-w-0 touch:h-auto touch:min-h-0 flex-col items-start justify-start gap-1 whitespace-normal break-words rounded-ws-card border border-ws-line px-3 py-2.5 text-left">
            <Inline className="min-w-0 break-words text-sm font-semibold leading-5">{record.label}</Inline>
            {record.description && <Inline className="line-clamp-2 min-w-0 break-words text-xs font-normal leading-4 text-ws-ink-3">{record.description}</Inline>}
          </Button>
        ))}
      </Grid>
    </Stack>
  )
}
