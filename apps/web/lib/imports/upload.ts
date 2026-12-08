/** What importd answers when the upload has been read (services/importd/internal/server Result). */
export interface UploadResult {
  status?: "done" | "failed";
  error?: string;
}

export interface UploadOutcome {
  ok: boolean;
  message: string;
}

const TOO_LARGE = "The file is larger than one upload allows (95 MB). Gzip it, or split it by date range.";
const CODES = {
  invalid_token: "The upload link expired. Choose the file again.",
  import_not_waiting: "This upload was already used. Choose the file again.",
  import_running: "Another import of this site is still running. Wait for it to finish, then upload the next file.",
} as const;

const NETWORK = "The file could not reach LogBeam's import service. Check your connection and try again.";

/** Turns importd's answer into what the page says. Pure, so the wording is tested. */
export function uploadOutcome(httpStatus: number, body: string): UploadOutcome {
  if (httpStatus === 0) return { ok: false, message: NETWORK };
  let parsed: UploadResult = {};
  try {
    parsed = JSON.parse(body) as UploadResult;
  } catch {
    // A proxy error page, not importd's JSON.
  }
  if (httpStatus >= 200 && httpStatus < 300 && parsed.status !== "failed") return { ok: true, message: "Import finished." };
  // Once importd has claimed the import, it answers with a status and a message written for people.
  if (parsed.status && parsed.error) return { ok: false, message: parsed.error };
  // Before that, errors are codes.
  const code = parsed.error ?? "";
  if (Object.hasOwn(CODES, code)) return { ok: false, message: CODES[code as keyof typeof CODES] };
  if (httpStatus === 413) return { ok: false, message: TOO_LARGE };
  return { ok: false, message: "The import service did not answer. Please try again in a minute." };
}

/** Sends the file with XMLHttpRequest, which, unlike fetch, reports upload progress. */
export function sendFile(
  url: string,
  token: string,
  file: File,
  onProgress: (fraction: number) => void,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
    xhr.onerror = () => resolve({ status: 0, body: "" });
    xhr.send(file);
  });
}
