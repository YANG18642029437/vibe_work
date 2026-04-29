import {
  Bot,
  Brain,
  Code2,
  FileSearch,
  FlaskConical,
  Lightbulb,
  Rocket,
  SquareTerminal,
  Terminal,
  UserRound
} from "lucide-react";
import type { ComponentType } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ConversationEvent, ConversationEventType } from "@/types/workbench";

const eventIcons: Record<ConversationEventType, ComponentType<{ className?: string }>> = {
  user_message: UserRound,
  assistant_thought: Brain,
  file_read_event: FileSearch,
  planning_result: Lightbulb,
  code_reference: Code2,
  command_suggestion: Terminal,
  runtime_command: SquareTerminal,
  runtime_output: Bot,
  test_result: FlaskConical,
  deployment_event: Rocket
};

const eventTone: Record<ConversationEventType, string> = {
  user_message: "border-border bg-background",
  assistant_thought: "border-sky-200 bg-sky-50 text-sky-950",
  file_read_event: "border-cyan-200 bg-cyan-50 text-cyan-950",
  planning_result: "border-amber-200 bg-amber-50 text-amber-950",
  code_reference: "border-zinc-200 bg-zinc-50 text-zinc-950",
  command_suggestion: "border-emerald-200 bg-emerald-50 text-emerald-950",
  runtime_command: "border-slate-300 bg-slate-50 text-slate-950",
  runtime_output: "border-lime-200 bg-lime-50 text-lime-950",
  test_result: "border-rose-200 bg-rose-50 text-rose-950",
  deployment_event: "border-indigo-200 bg-indigo-50 text-indigo-950"
};

interface ConversationEventCardProps {
  event: ConversationEvent;
}

export const ConversationEventCard = ({ event }: ConversationEventCardProps) => {
  const Icon = eventIcons[event.type];
  const metadataEntries = Object.entries(event.metadata ?? {});

  return (
    <article className={cn("rounded-lg border p-3 text-xs shadow-sm", eventTone[event.type])}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-current/15 bg-white/70">
            <Icon className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-sm">{event.title}</strong>
              <Badge variant="outline">{event.type}</Badge>
            </div>
            <p className="mt-1 text-[11px] opacity-75">{event.description}</p>
          </div>
        </div>
        <time className="shrink-0 text-[11px] opacity-70">{event.createdAt}</time>
      </div>

      {metadataEntries.length > 0 ? (
        <dl className="mb-3 grid gap-2 sm:grid-cols-2">
          {metadataEntries.map(([key, value]) => (
            <div key={key} className="rounded-md border border-current/10 bg-white/60 p-2">
              <dt className="text-[11px] font-medium opacity-70">{key}</dt>
              <dd className="mt-1 break-words font-mono text-[11px]">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <pre className="whitespace-pre-wrap break-words rounded-md border border-current/10 bg-white/60 p-3 text-[11px] leading-relaxed">
        {event.content}
      </pre>
    </article>
  );
};
