import { Avatar } from "./avatar";

/** A visitor's face. It is derived from the visitor's label, so one visitor always looks the same. */
export function VisitorAvatar({ label, size = 28 }: { label: string; size?: number }) {
  return <Avatar seed={label} size={size} />;
}
