import { createDeflateRaw, crc32 } from "node:zlib";

// Writes a zip as it goes, so a folder of videos never has to fit in memory. Photos and videos
// are already compressed, so entries are passed through at level 0, which costs almost nothing
// and still opens in every zip program.

export interface ZipEntry {
  name: string;
  modified: Date;
  /** Called when it's this file's turn, so only one file is being fetched at a time. */
  open: () => Promise<AsyncIterable<Uint8Array>>;
}

const u16 = (...n: number[]) => {
  const b = Buffer.alloc(n.length * 2);
  n.forEach((v, i) => b.writeUInt16LE(v, i * 2));
  return b;
};
const u32 = (...n: number[]) => {
  const b = Buffer.alloc(n.length * 4);
  n.forEach((v, i) => b.writeUInt32LE(v >>> 0, i * 4));
  return b;
};

const UTF8_AND_SIZES_AFTER = 0x0808;
const DEFLATE = 8;

function stamp(d: Date) {
  const year = Math.max(1980, d.getUTCFullYear());
  return u16((d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1), ((year - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate());
}

/** Two files with the same name get "(2)" on the second. */
export function uniqueNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((raw) => {
    const name = raw.replace(/[/\\:*?"<>|\u0000-\u001f]/g, "-").replace(/^\.+/, "") || "file";
    const dot = name.lastIndexOf(".");
    const [base, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
    let free = name;
    for (let n = 2; used.has(free.toLowerCase()); n++) free = `${base} (${n})${ext}`;
    used.add(free.toLowerCase());
    return free;
  });
}

export async function* zip(entries: ZipEntry[]): AsyncGenerator<Buffer> {
  const directory: Buffer[] = [];
  let offset = 0;
  const names = uniqueNames(entries.map((e) => e.name));
  for (const [i, entry] of entries.entries()) {
    const name = Buffer.from(names[i], "utf8");
    const when = stamp(entry.modified);
    const start = offset;
    const source = await entry.open();
    const header = Buffer.concat([u32(0x04034b50), u16(20, UTF8_AND_SIZES_AFTER, DEFLATE), when, u32(0, 0, 0), u16(name.length, 0), name]);
    offset += header.length;
    yield header;

    let crc = 0;
    let size = 0;
    let packed = 0;
    const deflate = createDeflateRaw({ level: 0 });
    const feeding = (async () => {
      for await (const chunk of source) {
        crc = crc32(chunk, crc);
        size += chunk.length;
        if (!deflate.write(chunk)) await new Promise<void>((ok) => deflate.once("drain", ok));
      }
      deflate.end();
    })();
    // Without this, a file that stops halfway would leave the zip waiting forever.
    feeding.catch((error) => deflate.destroy(error as Error));
    for await (const chunk of deflate) {
      packed += (chunk as Buffer).length;
      yield chunk as Buffer;
    }
    await feeding;
    const sizes = Buffer.concat([u32(crc, packed, size)]);
    const after = Buffer.concat([u32(0x08074b50), sizes]);
    offset += packed + after.length;
    yield after;
    directory.push(Buffer.concat([u32(0x02014b50), u16(20, 20, UTF8_AND_SIZES_AFTER, DEFLATE), when, sizes, u16(name.length, 0, 0, 0, 0), u32(0, start), name]));
  }
  const central = Buffer.concat(directory);
  yield Buffer.concat([central, u32(0x06054b50), u16(0, 0, directory.length, directory.length), u32(central.length, offset), u16(0)]);
}
