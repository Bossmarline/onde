import { useState } from 'react';
import { BarChart3, Check } from 'lucide-react';
import { pollService, type PollData } from '@/services';
import { useToast } from '@/components/ui';
import { cn } from '@/lib/utilities';

export interface PollWidgetProps {
  initialPoll: PollData;
  onUpdated?: (next: PollData) => void;
}

export function PollWidget({ initialPoll, onUpdated }: PollWidgetProps) {
  const [poll, setPoll] = useState<PollData>(initialPoll);
  const [voting, setVoting] = useState(false);
  const { push } = useToast();

  const totalVotes = Math.max(
    poll.total_votes,
    poll.options.reduce((sum, o) => sum + o.votes_count, 0),
  );

  const handleVote = async (optionId: string) => {
    if (voting) return;
    setVoting(true);
    const res = await pollService.votePoll(poll.id, optionId);
    setVoting(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Vote not saved', description: res.error.message });
      return;
    }
    const merged: PollData = {
      ...res.data,
      question: res.data.question || poll.question,
    };
    setPoll(merged);
    onUpdated?.(merged);
  };

  return (
    <div
      className="rounded-2xl border border-[#DCE8F8] bg-[#F5F9FF] p-3.5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mb-2.5 flex items-center gap-2 text-[13.5px] font-semibold text-[#162940]">
        <BarChart3 className="h-4 w-4 shrink-0 text-[#1D6BFF]" aria-hidden="true" />
        <span>{poll.question}</span>
      </div>

      <div className="flex flex-col gap-2">
        {poll.options.map((opt) => {
          const pct = totalVotes > 0 ? Math.round((opt.votes_count / totalVotes) * 100) : 0;
          const isMine = poll.my_vote_option_id === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={voting}
              onClick={() => void handleVote(opt.id)}
              aria-pressed={isMine}
              className="group grid w-full cursor-pointer grid-cols-[minmax(88px,auto)_1fr_40px] items-center gap-2.5 rounded-xl py-1 text-left transition-opacity disabled:opacity-70"
            >
              <span className="inline-flex min-w-0 items-center gap-1 truncate text-[12.5px] font-medium text-[#192B40]">
                {isMine && <Check className="h-3.5 w-3.5 shrink-0 text-[#1D6BFF]" aria-hidden="true" />}
                <span className="truncate">{opt.label}</span>
              </span>

              <span className="relative h-3 w-full overflow-hidden rounded-full bg-[#DCE6F3]">
                <span
                  className={cn(
                    'block h-full rounded-full transition-all duration-300 ease-out',
                    isMine
                      ? 'bg-gradient-to-r from-[#2D7EFF] to-[#1D6BFF]'
                      : totalVotes > 0
                        ? 'bg-[#3B82F6]/85 group-hover:bg-[#1D6BFF]'
                        : 'bg-[#CBD8E8]',
                  )}
                  style={{ width: `${pct}%` }}
                />
              </span>

              <span className="text-right text-[12.5px] font-bold tabular-nums text-[#192B40]">
                {pct}%
              </span>
            </button>
          );
        })}
      </div>

      <p className="mt-2 text-[11px] text-[var(--color-text-muted)]">
        {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
        {poll.my_vote_option_id ? ' • Tap again to remove vote' : ' • Tap an option to vote'}
      </p>
    </div>
  );
}
