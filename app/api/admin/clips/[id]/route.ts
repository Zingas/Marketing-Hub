import { getViewer } from "@/lib/session";
import { streamUpload } from "@/lib/uploads";

/** HQ only: plays an uploaded clip in the review page. Only files in the uploads Shared Drive are served. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return new Response("Sign in first.", { status: 401 });
  if (viewer.role !== "admin") return new Response("Forbidden", { status: 403 });
  const { id } = await params;
  const res = await streamUpload(id, request.headers.get("range")).catch(() => null);
  return res ?? new Response("Not found.", { status: 404 });
}
