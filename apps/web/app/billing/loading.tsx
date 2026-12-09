import { ShellSkeleton } from "@/components/app-header";
import { CardSkeleton, Skeleton } from "@/components/skeleton";

export default function Loading() {
  return (
    <ShellSkeleton>
      <div className="space-y-5" role="status" aria-label="Loading">
        <Skeleton className="h-9 w-40 !rounded-xl" />
        <CardSkeleton rows={2} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CardSkeleton rows={3} />
          <CardSkeleton rows={3} />
          <CardSkeleton rows={3} />
        </div>
      </div>
    </ShellSkeleton>
  );
}
