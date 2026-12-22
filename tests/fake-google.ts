// A small stand-in for the parts of Google Drive and Sheets the hub uses, so the real saving
// code can be tested without an account. It's strict where Google is: a range wider than the
// tab, a second tab with the same name, or a tab that isn't there is an error.

interface FakeTab {
  sheetId: number;
  title: string;
  columnCount: number;
  rows: string[][];
}

interface FakeFile {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  trashed: boolean;
  createdTime: string;
  size?: string;
  appProperties: Record<string, string>;
  permissions: { type: string; role?: string; emailAddress?: string }[];
}

const SHEET = "application/vnd.google-apps.spreadsheet";
const unquote = (text = "") => text.replace(/\\(.)/g, "$1");

export class FakeGoogle {
  files = new Map<string, FakeFile>();
  sheets = new Map<string, FakeTab[]>();
  /** Uploads that have started, by session address. */
  uploads = new Map<string, Partial<FakeFile> & { received: number }>();
  reads = 0;
  writes = 0;
  /** Runs before each call to the Sheets API, to put two people's saves in a particular order. */
  before: ((method: string, path: string) => Promise<void> | void) | null = null;
  private next = 1;

  addSheet(name: string, parents: string[], tabs: Record<string, { columns: number; rows: string[][] }> = {}, id = `sheet-${this.next++}`) {
    this.addFile({ id, name, mimeType: SHEET, parents });
    this.sheets.set(
      id,
      Object.entries(tabs).map(([title, t]) => ({ sheetId: this.next++, title, columnCount: t.columns, rows: t.rows.map((r) => [...r]) })),
    );
    return id;
  }

  addFile(file: Partial<FakeFile>) {
    const id = file.id ?? `file-${this.next++}`;
    const createdTime = new Date(Date.UTC(2026, 11, 1) + this.next++ * 1000).toISOString();
    this.files.set(id, { name: "", mimeType: "", parents: [], trashed: false, createdTime, appProperties: {}, permissions: [{ type: "user" }], ...file, id });
    return id;
  }

  /** Where a file is, by folder name: "Vero Beach, FL/2026-12 December/A script/clip.mov". */
  pathOf(id: string): string {
    const file = this.files.get(id);
    return file ? [this.pathOf(file.parents[0]), file.name].filter(Boolean).join("/") : "";
  }

  tab(id: string, title: string): FakeTab {
    const tab = this.sheets.get(id)?.find((t) => t.title === title);
    if (!tab) throw new Refused(400, `Unable to parse range: ${title}`);
    return tab;
  }

  fetch = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    const method = init.method ?? "GET";
    if (url.pathname.startsWith("/upload/")) return this.upload(url, method, init);
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    try {
      const answer = url.hostname === "sheets.googleapis.com" ? await this.sheetsCall(url, method, body) : this.driveCall(url, method, body);
      return Response.json(answer);
    } catch (error) {
      if (error instanceof Refused) return Response.json({ error: { message: error.message } }, { status: error.status });
      throw error;
    }
  };

  /** Resumable uploads: a POST starts one and says where the bytes go, then each PUT sends some. */
  private upload(url: URL, method: string, init: RequestInit): Response {
    if (method === "POST") {
      const address = `https://www.googleapis.com/upload/session/${this.next++}`;
      const headers = new Headers(init.headers);
      this.uploads.set(address, { ...JSON.parse(String(init.body)), mimeType: headers.get("X-Upload-Content-Type")!, size: headers.get("X-Upload-Content-Length")!, received: 0 });
      return new Response(null, { headers: { Location: address } });
    }
    const session = this.uploads.get(url.href)!;
    const [, start, end, total] = new Headers(init.headers).get("Content-Range")!.match(/^bytes (\d+)-(\d+)\/(\d+)$/)!.map(Number);
    if (start !== session.received) return new Response("out of order", { status: 400 });
    session.received = end + 1;
    if (session.received < total) return new Response(null, { status: 308, headers: { Range: `bytes=0-${end}` } });
    const { received: _, ...file } = session;
    return Response.json({ id: this.addFile(file) });
  }

  private driveCall(url: URL, method: string, body: any) {
    const [, id, more] = url.pathname.match(/^\/drive\/v3\/files(?:\/([^/]+))?(?:\/(permissions))?$/) ?? [];
    if (more && method === "POST") {
      this.file(id).permissions.push(body);
      return body;
    }
    if (more) return { permissions: this.file(id).permissions };
    if (id && method === "PATCH") {
      const file = this.file(id);
      const { appProperties = {}, ...rest } = body;
      Object.assign(file, rest);
      // Setting one of these to null removes it.
      for (const [k, v] of Object.entries(appProperties)) v === null ? delete file.appProperties[k] : (file.appProperties[k] = String(v));
      return file;
    }
    if (id) return this.file(id);
    if (method === "POST") return { id: body.mimeType === SHEET ? this.addSheet(body.name, body.parents, { Sheet1: { columns: 26, rows: [] } }) : this.addFile(body) };

    const q = url.searchParams.get("q") ?? "";
    const parent = q.match(/'([^']+)' in parents/)?.[1];
    const name = q.match(/name = '((?:[^'\\]|\\.)*)'/)?.[1];
    const [, not, type] = q.match(/mimeType (!?)= '([^']+)'/) ?? [];
    const [, key, value] = q.match(/appProperties has \{ key='([^']+)' and value='((?:[^'\\]|\\.)*)' \}/) ?? [];
    const files = [...this.files.values()]
      .filter((f) => !f.trashed)
      .filter((f) => !parent || f.parents.includes(parent))
      .filter((f) => name === undefined || f.name === unquote(name))
      .filter((f) => !type || (f.mimeType === type) === !not)
      .filter((f) => !key || f.appProperties[key] === unquote(value))
      .sort((a, b) => a.createdTime.localeCompare(b.createdTime));
    return { files: url.searchParams.get("orderBy")?.endsWith(" desc") ? files.reverse() : files };
  }

  private file(id: string) {
    const file = this.files.get(id);
    if (!file) throw new Refused(404, "File not found");
    return file;
  }

  private async sheetsCall(url: URL, method: string, body: any): Promise<unknown> {
    const path = decodeURIComponent(url.pathname.replace("/v4/spreadsheets/", ""));
    if (method === "GET") this.reads++;
    else this.writes++;
    await this.before?.(method, path);
    const id = path.split(/[/:]/)[0];
    const rest = path.slice(id.length);
    const tabs = this.sheets.get(id);
    if (!tabs) throw new Refused(404, "Requested entity was not found.");
    if (rest === "") return { sheets: tabs.map((t) => ({ properties: { sheetId: t.sheetId, title: t.title, gridProperties: { columnCount: t.columnCount } } })) };
    if (rest === ":batchUpdate") return { replies: body.requests.map((r: any) => this.change(tabs, r)) };
    if (rest === "/values:batchGet") return { valueRanges: url.searchParams.getAll("ranges").map((r) => ({ values: this.read(id, r) })) };
    if (rest === "/values:batchUpdate") return body.data.map((d: any) => this.write(id, d.range, d.values));
    const range = rest.replace(/^\/values\//, "");
    if (range.endsWith(":append")) return this.append(id, range.slice(0, -":append".length), body.values);
    if (method === "PUT") return this.write(id, range, body.values);
    return { values: this.read(id, range) };
  }

  private change(tabs: FakeTab[], request: any) {
    if (request.addSheet) {
      const { title } = request.addSheet.properties;
      if (tabs.some((t) => t.title === title)) throw new Refused(400, `A sheet with the name "${title}" already exists.`);
      const tab = { sheetId: this.next++, title, columnCount: 26, rows: [] };
      tabs.push(tab);
      return { addSheet: { properties: { sheetId: tab.sheetId } } };
    }
    if (request.appendDimension) {
      tabs.find((t) => t.sheetId === request.appendDimension.sheetId)!.columnCount += request.appendDimension.length;
      return {};
    }
    const { sheetId, startIndex, endIndex } = request.deleteDimension.range;
    tabs.find((t) => t.sheetId === sheetId)!.rows.splice(startIndex, endIndex - startIndex);
    return {};
  }

  private where(id: string, range: string) {
    const [, title, from, to, last] = range.match(/^'((?:[^']|'')+)'!A(\d+):([A-Z])(\d+)?$/) ?? [];
    if (!title) throw new Refused(400, `Unable to parse range: ${range}`);
    const tab = this.tab(id, title.replace(/''/g, "'"));
    const width = to.charCodeAt(0) - 64;
    if (width > tab.columnCount) throw new Refused(400, `Range (${range}) exceeds grid limits.`);
    return { tab, width, start: Number(from) - 1, end: last ? Number(last) : undefined };
  }

  /** Like Google, leaves empty cells off the end of a row and empty rows off the end of the list. */
  private read(id: string, range: string) {
    const { tab, width, start, end } = this.where(id, range);
    const rows = tab.rows.slice(start, end).map((r) => {
      const cells = r.slice(0, width);
      while (cells.length && !cells[cells.length - 1]) cells.pop();
      return cells;
    });
    while (rows.length && !rows[rows.length - 1].length) rows.pop();
    return rows.length ? rows : undefined;
  }

  private write(id: string, range: string, values: string[][]) {
    const { tab, start } = this.where(id, range);
    values.forEach((v, i) => {
      while (tab.rows.length <= start + i) tab.rows.push([]);
      tab.rows[start + i] = [...v];
    });
    return {};
  }

  /** New rows go below the block of filled rows that starts at the header. */
  private append(id: string, range: string, values: string[][]) {
    const { tab } = this.where(id, range);
    let at = 0;
    while (tab.rows[at]?.some(Boolean)) at++;
    tab.rows.splice(at, 0, ...values.map((v) => [...v]));
    return {};
  }
}

class Refused extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
