import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { searchIndex } from "@/lib/drive";
import { hasEnded, libraryView, lockedWraps, sharedLogoFolder } from "@/lib/library-view";
import type { Records } from "@/lib/tables";
import type { Asset, HubIndex } from "@/lib/types";
import { uniqueNames, zip } from "@/lib/zip";

const asset = (id: string, name: string, folderId: string): Asset => ({ id, name, folderId, kind: "image", mimeType: "image/jpeg", ext: "jpg", size: 1, createdTime: "", modifiedTime: "", googleNative: false });
const folder = (id: string, name: string, parentId: string | null, folderIds: string[], assetIds: string[]) => ({ id, name, parentId, folderIds, assetIds, totalAssets: 0 });
const index: HubIndex = {
  rootId: "root",
  builtAt: 0,
  folders: { root: folder("root", "Hub", null, ["photos", "wraps"], []), photos: folder("photos", "Photos", "root", [], ["a", "b"]), wraps: folder("wraps", "Vehicle Wraps", "root", ["old"], ["w1"]), old: folder("old", "2025", "wraps", [], ["w2"]) },
  assets: { a: asset("a", "IMG_1 Smith.jpg", "photos"), b: asset("b", "Summer offer.jpg", "photos"), w1: asset("w1", "Van.jpg", "wraps"), w2: asset("w2", "Van old.jpg", "old") },
};
const details = (files: object[], wraps: object[] = []) => ({ files, wraps }) as unknown as Records;

describe("the library as people see it", () => {
  it("renames files but keeps what they are, and finds them by product", () => {
    const view = libraryView(index, details([{ id: "a", name: "Pergola at dusk", products: "Louvered pergolas; Motorized screens", setting: "Pool" }]), "2026-12-22");
    expect(view.assets.a.name).toBe("Pergola at dusk.jpg");
    expect(searchIndex(view, "motorized").assets.map((x) => x.id)).toEqual(["a"]);
    expect(searchIndex(view, "", { product: "Louvered pergolas", setting: "Pool" }).assets.map((x) => x.id)).toEqual(["a"]);
    expect(searchIndex(view, "", { setting: "Bedroom" }).assets).toEqual([]);
    expect(searchIndex(view, "").assets).toEqual([]);
    expect(index.assets.a.name).toBe("IMG_1 Smith.jpg");
  });
  it("drops a file the day after its end date and fixes the counts", () => {
    expect(hasEnded("2026-12-22", "2026-12-22")).toBe(false);
    expect(hasEnded("2026-12-22", "2026-12-23")).toBe(true);
    const view = libraryView(index, details([{ id: "b", ends: "2026-12-21" }]), "2026-12-22");
    expect(view.assets.b).toBeUndefined();
    expect(view.folders.photos.assetIds).toEqual(["a"]);
    expect(view.folders.root.totalAssets).toBe(3);
    expect(libraryView(index, details([{ id: "b", ends: "2026-12-21" }]), "2026-12-22", { withEnded: true }).assets.b).toBeDefined();
  });
  it("locks every wrap but the signed-off one, and nothing before there is one", () => {
    expect(lockedWraps(index, details([]))).toEqual(new Set());
    const locked = lockedWraps(index, details([], [{ file: "w1", status: "Current" }, { file: "a", status: "Replaced" }]));
    expect(locked).toEqual(new Set(["w2", "a"]));
  });
});

describe("the Brand page's logo files", () => {
  const png = (id: string, folderId: string) => asset(id, `${id}.png`, folderId);
  const logos = (extra: { name: string; inside?: string }[]): HubIndex => {
    const folders: HubIndex["folders"] = { root: folder("root", "Hub", null, ["top"], []), top: folder("top", "Logos & Brand", "root", ["shared"], []), shared: folder("shared", "Logos", "top", [], ["s1"]) };
    const assets: HubIndex["assets"] = { s1: png("s1", "shared") };
    extra.forEach(({ name, inside = "top" }, i) => {
      const id = `x${i}`;
      const files = [1, 2, 3].map((n) => `${id}-${n}`);
      folders[id] = folder(id, name, inside, [], files);
      for (const f of files) assets[f] = png(f, id);
    });
    return { rootId: "root", builtAt: 0, folders, assets };
  };

  it("never uses one location's logos, even when there are more of them", () => {
    expect(sharedLogoFolder(logos([{ name: "Zingas of Omaha Logo Files" }]), ["Omaha"])?.id).toBe("shared");
    expect(sharedLogoFolder(logos([{ name: "North Atlanta logos" }]), ["North Atlanta"])?.id).toBe("shared");
    expect(sharedLogoFolder(logos([{ name: "Zinga\u2019s of Omaha" }, { name: "Logos", inside: "x0" }]), [])?.id).toBe("shared");
  });
  it("skips a location that isn't in the hub yet", () => {
    expect(sharedLogoFolder(logos([{ name: "Zinga's of Greenville Logo Files" }]), ["Omaha"])?.id).toBe("shared");
  });
  it("still picks the fullest shared folder, and nothing when there isn't one", () => {
    expect(sharedLogoFolder(logos([{ name: "Logo lockups" }]), ["Omaha", ""])?.id).toBe("x0");
    expect(sharedLogoFolder(index, ["Omaha"])).toBeUndefined();
  });
});

describe("zip", () => {
  it("keeps every name different and safe", () => {
    expect(uniqueNames(["a.jpg", "A.jpg", "x/y.png", "a.jpg"])).toEqual(["a.jpg", "A (2).jpg", "x-y.png", "a (3).jpg"]);
  });
  it("makes a zip that other programs can open", async () => {
    const big = Buffer.alloc(3_000_000, "0123456789abcdef");
    const chunks = async function* (b: Buffer) {
      for (let i = 0; i < b.length; i += 70_000) yield new Uint8Array(b.subarray(i, i + 70_000));
    };
    const parts: Buffer[] = [];
    for await (const p of zip([
      { name: "Café menu.txt", modified: new Date("2026-12-22T10:20:30Z"), open: async () => chunks(Buffer.from("hello")) },
      { name: "big.bin", modified: new Date("2026-12-22T10:20:30Z"), open: async () => chunks(big) },
      { name: "empty.txt", modified: new Date("2026-12-22T10:20:30Z"), open: async () => chunks(Buffer.alloc(0)) },
    ]))
      parts.push(p);
    const dir = mkdtempSync(join(tmpdir(), "hub-zip-"));
    writeFileSync(join(dir, "t.zip"), Buffer.concat(parts));
    const script = "import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; open(sys.argv[2],'wb').write(z.read('big.bin')); print('|'.join(z.namelist()), z.read('Café menu.txt').decode())";
    const out = execFileSync("python3", ["-I", "-c", script, join(dir, "t.zip"), join(dir, "big.bin")], { encoding: "utf8" });
    expect(out.trim()).toBe("Café menu.txt|big.bin|empty.txt hello");
    expect(readFileSync(join(dir, "big.bin")).equals(big)).toBe(true);
  });
  it("fails instead of finishing when a file stops halfway", async () => {
    const broken = async function* () {
      yield new Uint8Array([1, 2, 3]);
      throw new Error("gone");
    };
    await expect(
      (async () => {
        for await (const part of zip([{ name: "a", modified: new Date(), open: async () => broken() }])) void part;
      })(),
    ).rejects.toThrow("gone");
  });
});
