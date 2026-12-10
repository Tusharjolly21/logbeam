import { EmptyState } from "./card";
import { CodeBlock } from "./code-block";
import { FlagIcon } from "./icons";
import { SetupSteps } from "./install/setup-steps";
import { TRACK_CALL } from "@/lib/install/feature-prompts";

/**
 * The Goals page with no goals. Viewers cannot add one, so they are told who can. A site that already sends custom
 * events only needs a goal picked from them, not the steps to track events again. Only a site that sends none gets
 * the setup steps.
 */
export function GoalsEmpty({ canEdit, sendsEvents, prompt, moreHref }: { canEdit: boolean; sendsEvents: boolean; prompt: string; moreHref: string }) {
  if (!canEdit)
    return (
      <EmptyState icon={<FlagIcon />} title="No goals yet">
        Owners, admins and members of this workspace can add goals here.
      </EmptyState>
    );
  if (sendsEvents)
    return (
      <EmptyState icon={<FlagIcon />} title="No goals yet">
        Add one above: pick a page, or one of the custom events your site already sends, like a sign-up or a checkout.
      </EmptyState>
    );
  return (
    <SetupSteps
      icon={<FlagIcon />}
      title="No goals yet"
      prompt={prompt}
      moreHref={moreHref}
      promptHint="It finds your key actions, like sign-ups and checkouts, and tracks each one."
      byHand={
        <>
          <CodeBlock label="Where the action succeeds" text={TRACK_CALL} />
          <p className="text-xs leading-relaxed text-muted">Then add the event&apos;s name as a goal above.</p>
        </>
      }
    >
      A goal counts the visitors who do something that matters, like signing up or buying. Pick a page above, or let your coding agent track the actions you care about.
    </SetupSteps>
  );
}
