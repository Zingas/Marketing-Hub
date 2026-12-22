import type { Upload } from "@/lib/types";

interface Props {
  file: Pick<Upload, "id" | "name" | "mimeType">;
  /** Demo mode's sample clips are only names, so there's nothing to play. */
  playable: boolean;
  src?: string;
  /** Load the first frame, for a page showing one or two videos. */
  eager?: boolean;
}

export const clipSrc = (id: string) => `/api/social/clips/${encodeURIComponent(id)}`;

/** An uploaded clip or photo, ready to watch. */
export function ClipMedia({ file, playable, src = clipSrc(file.id), eager }: Props) {
  if (playable && (file.mimeType.startsWith("video/") || /\.(mp4|mov|m4v|webm)$/i.test(file.name))) {
    return <video className="clip-media" controls playsInline preload={eager ? "metadata" : "none"} src={src} aria-label={file.name} />;
  }
  if (playable && file.mimeType.startsWith("image/")) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="clip-media" src={src} alt={file.name} loading="lazy" />;
  }
  return (
    <div className="clip-placeholder">
      <span aria-hidden="true">▶</span>
      {playable ? null : <span className="small">Sample clip, nothing to play</span>}
    </div>
  );
}
