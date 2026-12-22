import { downloadName, formatBytes } from "@/lib/assets";
import { isDemo } from "@/lib/config";
import { today } from "@/lib/dates";
import { fetchContent } from "@/lib/drive";
import { getLibrary, savedFiles } from "@/lib/library";
import { can } from "@/lib/permissions";
import { disposition } from "@/lib/serve";
import { getViewer } from "@/lib/session";
import type { Asset } from "@/lib/types";
import { zip, type ZipEntry } from "@/lib/zip";
import { MAX_ZIP_BYTES, sizeOf } from "@/lib/zip-limit";

export const maxDuration = 300;

async function* demoFile(asset: Asset) {
  yield new TextEncoder().encode(`This is a demo file standing in for "${asset.name}".\n`);
}

/** Everything on someone's saved list, in one zip. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return new Response("Sign in to download files.", { status: 401 });
  if (!can(viewer, "hub")) return new Response("Not found", { status: 404 });
  const [library, saved] = await Promise.all([getLibrary(), savedFiles(viewer)]);
  const files = saved.map((id) => library.assets[id]).filter((a) => a && !a.locked);
  if (!files.length) return new Response("You haven't saved any files yet.", { status: 404 });
  const total = sizeOf(files);
  if (total > MAX_ZIP_BYTES) return new Response(`That's ${formatBytes(total)}. One zip can hold ${formatBytes(MAX_ZIP_BYTES)}, so take a few files off your list or download the big ones by themselves.`, { status: 413 });

  const entries: ZipEntry[] = files.map((asset) => ({
    name: isDemo ? `${downloadName(asset)}.txt` : downloadName(asset),
    modified: new Date(asset.modifiedTime),
    open: async () => {
      if (isDemo) return demoFile(asset);
      const res = await fetchContent(asset);
      if (!res.ok || !res.body) throw new Error(`Google Drive couldn't send ${asset.name} (${res.status}).`);
      return res.body as unknown as AsyncIterable<Uint8Array>;
    },
  }));
  const parts = zip(entries);
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await parts.next();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (error) {
        // The download shows as failed instead of saving a zip that's missing files.
        console.error("Zip stopped:", error);
        controller.error(error);
      }
    },
    async cancel() {
      await parts.return(undefined);
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "application/zip", "Content-Disposition": disposition("attachment", `Zinga's files ${today()}.zip`), "Cache-Control": "private, no-store" },
  });
}
