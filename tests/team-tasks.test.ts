import { beforeEach, describe, expect, it, vi } from "vitest";
import { groupByTask, isLate, isMarketing, isSoon, parseTasks } from "@/lib/team-tasks";

vi.mock("google-auth-library", () => ({ GoogleAuth: class { getAccessToken = async () => "token"; } }));

const HEAD = "Task,Launch,Person,Team,Workstream,Status,Due,Date note,Week,Link,As of";
const csv = (...rows: string[]) => [HEAD, ...rows].join("\n");

describe("reading a task list", () => {
  it("reads quoted cells, several people, weeks and dates", () => {
    const { tasks, asOf } = parseTasks(`\uFEFF${csv('"Order signs, ""big"" ones",Omaha,"Riley Brooks, Alex Rivera",HQ Marketing,Marketing,Not started,1/5/2027,,-6,https://example.com/1,2026-12-30').replace(/\n/g, "\r\n")}\r\n`);
    expect(asOf).toBe("2026-12-30");
    expect(tasks).toEqual([{ title: 'Order signs, "big" ones', launch: "Omaha", people: ["Riley Brooks", "Alex Rivera"], team: "HQ Marketing", workstream: "Marketing", status: "Not started", due: "2027-01-05", dateNote: "", week: -6, link: "https://example.com/1", suggested: [], when: "", note: "" }]);
  });

  it("keeps suggested owners apart from the people named on a task", () => {
    const { tasks } = parseTasks("Task,Person,Status,Due,Suggested,Note,When\nSigns,,Open,,\"Alex Rivera, Riley Brooks\",Check first,Now");
    expect(tasks[0]).toMatchObject({ people: [], suggested: ["Alex Rivera", "Riley Brooks"], when: "Now", note: "Check first" });
  });

  it("leaves out finished tasks and milestones, and links that aren't web pages", () => {
    const { tasks } = parseTasks(csv("A,Omaha,,,,Done,,,,,", "B,Omaha,,,,Milestone,,,,,", "C,Omaha,,,,Stuck,,,,javascript:alert(1),"));
    expect(tasks.map((t) => [t.title, t.link])).toEqual([["C", ""]]);
  });

  it("refuses a file it can't trust, saying why", () => {
    expect(() => parseTasks("Name,Date\nA,B")).toThrow(/no Task, Person, Status, Due column/);
    expect(() => parseTasks(csv("A,Omaha,,,,Stuck,soon,,,,"))).toThrow(/Row 2 has a due date/);
    expect(() => parseTasks(csv('"A,Omaha'))).toThrow(/quoted cell/);
  });
});

it("sorts out what's late, soon, marketing's and repeated", () => {
  const { tasks } = parseTasks(
    csv("Signs,Omaha,,HQ Marketing,Operations,Open,2027-01-29,,,,", "Signs,Nashville,,HQ Marketing,Operations,Open,2026-12-29,,,,", "Lease,Omaha,,Franchisee,Legal,Open,2027-01-30,,,,", "Ads,Omaha,,Agency,Marketing,Open,,,-5,,"),
  );
  const now = "2026-12-30";
  expect(tasks.filter((t) => isLate(t, now)).map((t) => t.launch)).toEqual(["Nashville"]);
  expect(tasks.filter((t) => isSoon(t, now)).map((t) => t.title)).toEqual(["Signs"]);
  expect(tasks.filter(isMarketing).map((t) => t.title)).toEqual(["Signs", "Signs", "Ads"]);
  expect(groupByTask(tasks).map((g) => [g.title, g.tasks.map((t) => t.launch)])).toEqual([["Signs", ["Nashville", "Omaha"]], ["Lease", ["Omaha"]], ["Ads", ["Omaha"]]]);
});

describe("keeping the list in Drive", () => {
  let file: { id: string; modifiedTime: string; appProperties: Record<string, string>; content: string; parents: string[] } | null;
  const calls: string[] = [];
  beforeEach(() => {
    vi.resetModules();
    file = null;
    calls.length = 0;
    for (const [k, v] of Object.entries({ HUB_DEMO: "", GOOGLE_SERVICE_ACCOUNT_KEY: "{}", HUB_DRIVE_FOLDER_ID: "library", HUB_UPLOADS_FOLDER_ID: "uploads" })) vi.stubEnv(k, v);
    vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
      const url = new URL(input);
      const method = init.method ?? "GET";
      if (url.searchParams.get("uploadType") === "multipart") {
        calls.push(method);
        const mark = new Headers(init.headers).get("Content-Type")!.split("boundary=")[1];
        const [about, content] = String(init.body).split(`--${mark}`).slice(1, 3).map((p) => p.slice(p.indexOf("\r\n\r\n") + 4, -2));
        file = { ...(file ?? { id: "f1" }), ...JSON.parse(about), content, modifiedTime: "2026-12-30T15:00:00Z" };
        return Response.json({ id: "f1" });
      }
      if (url.searchParams.get("alt") === "media") return new Response(file!.content);
      return Response.json({ files: file ? [file] : [] });
    });
  });

  it("makes one file, replaces it next time, and keeps the old list when the new file is wrong", async () => {
    const { readTeamTasks, saveTeamTasks } = await import("@/lib/team-tasks-file");
    expect(await readTeamTasks()).toBeNull();
    await saveTeamTasks(csv("Señal,Omaha,,,,Open,,,,,"), "Riley Brooks");
    expect(file!.parents).toEqual(["uploads"]);
    expect(await readTeamTasks()).toMatchObject({ loadedBy: "Riley Brooks", tasks: [{ title: "Señal" }] });
    await saveTeamTasks(csv("New,Omaha,,,,Open,,,,,"), "Alex Rivera");
    expect(calls).toEqual(["POST", "PATCH"]);
    await expect(saveTeamTasks("oops", "Alex Rivera")).rejects.toThrow(/no Task/);
    await expect(saveTeamTasks(csv("Old,Omaha,,,,Done,,,,,"), "Alex Rivera")).rejects.toThrow(/no open tasks/);
    expect((await readTeamTasks())!.tasks.map((t) => t.title)).toEqual(["New"]);
  });
});
