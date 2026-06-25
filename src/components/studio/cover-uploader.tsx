"use client";

import * as React from "react";
import Image from "next/image";
import { requestCoverUpload, confirmCoverUpload } from "@/app/(studio)/studio/games/actions";

const MAX_BYTES = 5 * 1024 * 1024;
const grotesk = "font-[family-name:var(--font-grotesk)]";

export function CoverUploader({ gameId, initialUrl }: { gameId: string; initialUrl: string | null }) {
  const [altText, setAltText] = React.useState("");
  const [preview, setPreview] = React.useState<string | null>(initialUrl);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const objectUrlRef = React.useRef<string | null>(null);

  React.useEffect(() => () => { if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current); }, []);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > MAX_BYTES) {
      setError("Image must be 5 MB or smaller");
      return;
    }
    if (!altText.trim()) {
      setError("Add alt text first (describe the image)");
      return;
    }
    setBusy(true);
    try {
      const req = await requestCoverUpload(gameId, { contentType: file.type, altText });
      if (!req.ok) {
        setError(req.error);
        return;
      }
      const put = await fetch(req.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
      if (!put.ok) {
        setError("Upload to storage failed");
        return;
      }
      const done = await confirmCoverUpload({ gameId, assetId: req.assetId, sizeBytes: file.size });
      if (!done.ok) {
        setError(done.error);
        return;
      }
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      setPreview(url);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {preview ? (
        <div className="relative h-40 w-full overflow-hidden rounded-md border border-border">
          <Image src={preview} alt="Cover preview" fill className="object-cover" unoptimized />
        </div>
      ) : null}
      <label className={`block text-sm text-muted-foreground ${grotesk}`}>
        Alt text (required)
        <input
          value={altText}
          onChange={(e) => setAltText(e.target.value)}
          placeholder="A stone gate in the old city"
          className="mt-1 h-10 w-full rounded-full border border-border bg-background px-3 text-sm text-foreground"
        />
      </label>
      <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={onFile} className={`text-sm ${grotesk}`} />
      {error ? <p role="alert" className={`text-sm text-destructive ${grotesk}`}>{error}</p> : null}
      {busy ? <p className={`text-sm text-muted-foreground ${grotesk}`}>Uploading…</p> : null}
    </div>
  );
}
