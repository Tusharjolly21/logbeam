"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/icons";
import { Reveal } from "@/components/install/parts";
import { RowBody, SettingsRow } from "./settings-ui";

/**
 * A row whose button opens a panel under it with a spring: code, long notes, anything most people never need. `label`
 * names the button ("Show example"); it reads "Hide" while open.
 */
export function DisclosureRow({
  icon,
  title,
  hint,
  label,
  defaultOpen = false,
  open: controlled,
  onOpenChange,
  id,
  children,
}: {
  icon: ReactNode;
  title: ReactNode;
  hint?: ReactNode;
  label: string;
  defaultOpen?: boolean;
  /** Pass with `onOpenChange` to open or close it from outside, such as after a form inside it succeeds. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  id?: string;
  children: ReactNode;
}) {
  const [own, setOwn] = useState(defaultOpen);
  const open = controlled ?? own;
  const setOpen = (next: boolean) => (onOpenChange ? onOpenChange(next) : setOwn(next));
  const panel = useId();
  return (
    <SettingsRow
      id={id}
      icon={icon}
      title={title}
      hint={hint}
      control={
        <button type="button" className="btn btn-sm gap-1 whitespace-nowrap" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
          {open ? "Hide" : label}
          <ChevronDownIcon width={14} height={14} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      }
    >
      <div id={panel}>
        <Reveal open={open}>
          <RowBody>{children}</RowBody>
        </Reveal>
      </div>
    </SettingsRow>
  );
}
