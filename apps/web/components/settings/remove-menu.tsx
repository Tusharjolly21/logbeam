"use client";

import type { ReactNode } from "react";
import { ConfirmDelete } from "@/components/confirm-dialog";
import { TrashIcon } from "@/components/icons";
import { MENU_DANGER, RowMenu } from "./row-menu";

export interface RemoveMenuProps {
  /** Names the "⋯" button for screen readers: "More actions for /admin/**". */
  label: string;
  /** The red item and the dialog's confirm button: "Remove rule". */
  itemLabel: string;
  action: (form: FormData) => void | Promise<void>;
  title: string;
  subject?: string;
  description: ReactNode;
  /** The form's hidden inputs. */
  children: ReactNode;
}

/** A row's "⋯" menu holding only a red remove item, confirmed in a dialog: for list rows such as rules and alerts. */
export function RemoveMenu({ label, itemLabel, action, title, subject, description, children }: RemoveMenuProps) {
  return (
    <RowMenu label={label}>
      <ConfirmDelete
        action={action}
        title={title}
        subject={subject}
        description={description}
        confirmLabel={itemLabel}
        pendingLabel="Removing…"
        trigger={
          <button type="button" data-close className={MENU_DANGER}>
            <TrashIcon width={15} height={15} />
            {itemLabel}
          </button>
        }
      >
        {children}
      </ConfirmDelete>
    </RowMenu>
  );
}
