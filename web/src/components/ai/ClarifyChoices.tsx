import { Button } from '@/components/ui/primitives'
import { Inline, Stack } from '@/components/ui/stack'
import type { ChoiceQuestion } from '@/lib/api/ai-chat'

/** Assistant's clarifying question as a group of stacked choices. A tap sends the choice as the person's next message. */
export function ClarifyChoices({ choice, disabled, onPick }: Readonly<{ choice: ChoiceQuestion; disabled: boolean; onPick: (label: string) => void }>) {
  return (
    <Stack role="group" aria-label={choice.question} className="mt-2 gap-1.5">
      {choice.choices.map((option) => (
        <Button
          key={option.label}
          type="button"
          variant="secondary"
          block
          disabled={disabled}
          onClick={() => { onPick(option.label) }}
          className="h-auto min-h-12 flex-col items-start gap-0.5 rounded-xl px-3 py-2 text-left"
        >
          <Inline className="text-sm font-semibold">{option.label}</Inline>
          <Inline className="text-xs font-normal text-ws-ink-3">{option.hint}</Inline>
        </Button>
      ))}
    </Stack>
  )
}
