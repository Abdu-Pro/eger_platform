"use client";
import { useState } from "react";
export function Reading() {
  const [status, setStatus] = useState("");
  const busy = status === "Preparing…";
  async function download() {
    if (busy) return;
    setStatus("Preparing…");
    try {
      const res = await fetch("/reading", {
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        mode: "same-origin",
        signal: AbortSignal.timeout(15000),
      });
      if (
        !res.ok ||
        res.headers.get("X-Eger-Reading") !== "1" ||
        !res.headers.get("content-type")?.startsWith("text/plain;")
      )
        throw Error();
      const file = await res.text();
      if (!file.startsWith("EGER public reading · v1 ·")) throw Error();
      const a = document.createElement("a");
      const url = URL.createObjectURL(
        new Blob([file], { type: "text/plain;charset=utf-8" }),
      );
      a.href = url;
      a.download = "eger-public-v1.txt";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setStatus(
        "Download requested. Open eger-public-v1.txt in Downloads. Replace any older copies.",
      );
    } catch {
      setStatus(
        "Could not refresh. Check your connection and retry. Treat previous copies as outdated.",
      );
    }
  }
  return (
    <details className="notice neutral-notice">
      <summary>Offline reading</summary>
      <p>
        Save all current public sample colleges and exam tips as a text file. No
        personal selections or tasks. Anyone using this device can read it.
      </p>
      <p>
        Open in Downloads. Refresh online within 24 hours and before using
        dates. Compare and planner actions need a connection. To clear, delete
        the file and old copies from Downloads and Trash.
      </p>
      <button
        type="button"
        className="button secondary"
        aria-disabled={busy}
        onClick={download}
      >
        Download or refresh public copy
      </button>
      <p role="status">{status}</p>
    </details>
  );
}
