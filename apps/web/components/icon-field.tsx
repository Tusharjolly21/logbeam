import type { ReactNode } from "react";

/** A text field with a line icon inside it, on the left: the email, password or name it asks for. */
export function IconField({ icon, children }: { icon: ReactNode; /** One `.field` input. */ children: ReactNode }) {
  return (
    <span className="relative mt-1.5 block [&>input]:!mt-0 [&>input]:!pl-9 [&>select]:!mt-0 [&>select]:!pl-9">
      <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 text-muted [&>svg]:size-[15px]">
        {icon}
      </span>
      {children}
    </span>
  );
}
