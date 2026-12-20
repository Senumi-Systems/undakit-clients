// What a pinned tile reads: its own stored question, over the period the question names (relative to today), as one
// number with the change from the period before. Kept out of the component files so they export only components.
import { requestFor } from '@/components/explore/explore-model'
import { questionOfSavedQuestion } from '@/components/explore/explore-reports'
import type { Question } from '@/components/explore/explore-model'
import type { ExploreQueryRequest, ExploreRecordType, SavedQuestion } from '@/lib/api/explore'

/**
 * The question a pin reruns, with its own period. A pin never takes the dashboard's range: "Sales last week" stays
 * last week, counted from today.
 */
export function pinnedQuestion(pin: SavedQuestion, record: ExploreRecordType, today: string): Question {
  return questionOfSavedQuestion(pin, record, today)
}

/**
 * The request a pinned tile sends: the question's record type, measure and filters over its own dates, as one total
 * with the change from the period before. A split in the stored question is not drawn on a tile.
 */
export function pinnedRequest(question: Question, record: ExploreRecordType): ExploreQueryRequest {
  const request = requestFor(question, record)
  return {
    metrics: request.metrics,
    measures: request.measures,
    from: question.from,
    to: question.to,
    grain: 'range',
    compare: 'previous_period',
    ...(request.filters ? { filters: request.filters } : {}),
  }
}
