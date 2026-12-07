"use client";

import { useState } from "react";
import { setShareAction } from "@/app/actions";

export function ShareButton({
  sessionId,
  initialPublic,
  shareId,
}: {
  sessionId: string;
  initialPublic: boolean;
  shareId: string | null;
}) {
  const [isPublic, setIsPublic] = useState(initialPublic);
  const [currentShare, setCurrentShare] = useState(shareId);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const url = currentShare ? `${typeof window !== "undefined" ? window.location.origin : ""}/s/${currentShare}` : "";

  async function share() {
    setBusy(true);
    setError("");
    try {
      const result = await setShareAction(sessionId, true);
      if (result.error) throw new Error(result.error);
      setIsPublic(true);
      if (result.shareId) setCurrentShare(result.shareId);
      const link = result.shareId ? `${window.location.origin}/s/${result.shareId}` : url;
      try {
        await navigator.clipboard.writeText(link);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2400);
      } catch {
        setError("Link is public. Copy it from the address bar after opening it.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not share.");
    } finally {
      setBusy(false);
    }
  }

  async function makePrivate() {
    setBusy(true);
    setError("");
    try {
      const result = await setShareAction(sessionId, false);
      if (result.error) throw new Error(result.error);
      setIsPublic(false);
      setCopied(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change sharing.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setError("Could not copy automatically. Open the link and copy the address.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {error ? <span className="text-[12px] text-dissent">{error}</span> : null}
      {isPublic ? (
        <>
          <button type="button" onClick={() => void copy()} className="btn btn-quiet !min-h-[38px] !text-[13px]">
            {copied ? "Link copied" : "Copy share link"}
          </button>
          <button type="button" onClick={() => void makePrivate()} className="label hover:text-ink" disabled={busy}>
            Make private
          </button>
        </>
      ) : (
        <button type="button" onClick={() => void share()} className="btn btn-quiet !min-h-[38px] !text-[13px]" disabled={busy}>
          {busy ? "Sharing…" : "Share session"}
        </button>
      )}
    </div>
  );
}
