import "server-only";
import { config, isDemo } from "./config";
import { DEMO_TASKS } from "./demo-tasks";
import { googleFetch, googleJson } from "./google";
import { parseTasks, type TaskList } from "./team-tasks";
import { SheetWriteError } from "./write-error";

// Keeps the launch task list as one private file, "_Team tasks.csv", in the uploads Shared Drive.
// It isn't one of the hub's records: those are read on every page, and this is thousands of rows
// that are always replaced together. Loading a new list replaces the file, so Drive keeps the
// older versions.

const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const NAME = "_Team tasks.csv";

export interface LoadedList extends TaskList {
  /** When it was loaded into the hub, and by whom. */
  loadedAt: string;
  loadedBy: string;
}

interface Stored {
  id: string;
  modifiedTime: string;
  appProperties?: Record<string, string>;
}

const demoGlobal = globalThis as typeof globalThis & { __hubDemoTasks?: { csv: string; at: string; by: string } };

export const teamTasksEnabled = () => isDemo || Boolean(config.uploadsFolderId);

async function find(): Promise<Stored | null> {
  const q = `'${config.uploadsFolderId}' in parents and name = '${NAME}' and trashed = false`;
  const { files } = await googleJson<{ files: Stored[] }>(
    `${API}?q=${encodeURIComponent(q)}&fields=files(id,modifiedTime,appProperties)&orderBy=createdTime&supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives`,
    {},
    "write",
  );
  return files[0] ?? null;
}

/** The list, or null if none has been loaded. */
export async function readTeamTasks(): Promise<LoadedList | null> {
  if (isDemo) {
    const { csv, at, by } = demoGlobal.__hubDemoTasks ?? { csv: DEMO_TASKS, at: "2026-12-21T14:00:00.000Z", by: "Alex Rivera" };
    return { ...parseTasks(csv), loadedAt: at, loadedBy: by };
  }
  if (!teamTasksEnabled()) return null;
  const file = await find();
  if (!file) return null;
  const res = await googleFetch(`${API}/${file.id}?alt=media&supportsAllDrives=true`, {}, "write");
  if (!res.ok) throw new Error(`Google Drive didn't return the task list (${res.status}).`);
  return { ...parseTasks(await res.text()), loadedAt: file.modifiedTime, loadedBy: file.appProperties?.hubLoadedBy ?? "" };
}

/** Replaces the whole list. A file that isn't a task list is refused and the old list stays. */
export async function saveTeamTasks(csv: string, by: string): Promise<TaskList> {
  let list: TaskList;
  try {
    list = parseTasks(csv);
  } catch (error) {
    throw new SheetWriteError((error as Error).message);
  }
  if (!list.tasks.length) throw new SheetWriteError("There are no open tasks in that file, so the old list was kept.");
  if (isDemo) {
    demoGlobal.__hubDemoTasks = { csv, at: new Date().toISOString(), by };
    return list;
  }
  if (!teamTasksEnabled()) throw new SheetWriteError("Set HUB_UPLOADS_FOLDER_ID to keep a task list.");
  const old = await find();
  const about = { appProperties: { hubLoadedBy: by.slice(0, 60) }, ...(old ? {} : { name: NAME, mimeType: "text/csv", parents: [config.uploadsFolderId] }) };
  const mark = `hub-${crypto.randomUUID()}`;
  const body = `--${mark}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(about)}\r\n--${mark}\r\nContent-Type: text/csv; charset=UTF-8\r\n\r\n${csv}\r\n--${mark}--`;
  const res = await googleFetch(
    `${UPLOAD}${old ? `/${old.id}` : ""}?uploadType=multipart&supportsAllDrives=true&fields=id`,
    { method: old ? "PATCH" : "POST", headers: { "Content-Type": `multipart/related; boundary=${mark}` }, body },
    "write",
  );
  if (!res.ok) throw new Error(`Google Drive didn't save the task list (${res.status}).`);
  return list;
}
