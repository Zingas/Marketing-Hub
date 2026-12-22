/** Sends a streamed file with the name it should save as. */
export function disposition(type: "inline" | "attachment", filename: string) {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export const wantsDownload = (request: Request) => new URL(request.url).searchParams.get("download") === "1";
