/**
 * What the share sheet's buttons do, written against the few browser APIs they need so each can be tested with a
 * stand-in. Each answers whether it worked; none throws.
 */

interface ClipboardLike {
  write?: (items: ClipboardItem[]) => Promise<void>;
}

type ClipboardItemCtor = new (items: Record<string, Blob | Promise<Blob>>) => ClipboardItem;

/** Puts the PNG on the clipboard, ready to paste into a post. False where the browser cannot copy images. */
export async function copyImage(blob: Blob, clipboard: ClipboardLike | undefined = globalThis.navigator?.clipboard, Item: ClipboardItemCtor | undefined = globalThis.ClipboardItem): Promise<boolean> {
  if (!clipboard?.write || !Item) return false;
  try {
    await clipboard.write([new Item({ "image/png": blob })]);
    return true;
  } catch {
    return false;
  }
}

interface ShareNavigator {
  canShare?: (data: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
}

/** True where the device can hand a picture to its own share sheet (phones, Safari, some desktops). */
export function canShareFile(file: File, nav: ShareNavigator | undefined = globalThis.navigator): boolean {
  try {
    return Boolean(nav?.share && nav.canShare?.({ files: [file] }));
  } catch {
    return false;
  }
}

/**
 * Opens the device's share sheet with the picture and the post text. "cancelled" when the person closed it, which
 * is not an error worth a message.
 */
export async function shareFile(file: File, text: string, nav: ShareNavigator | undefined = globalThis.navigator): Promise<"shared" | "cancelled" | "failed"> {
  if (!nav?.share) return "failed";
  try {
    await nav.share({ files: [file], text });
    return "shared";
  } catch (e) {
    return e instanceof Error && e.name === "AbortError" ? "cancelled" : "failed";
  }
}

/** Saves the picture under its file name through a temporary link. */
export function downloadImage(url: string, fileName: string, doc: Document = document): void {
  const a = doc.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  doc.body.appendChild(a);
  a.click();
  a.remove();
}
