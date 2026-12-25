// The list of a package (VPK) as it is in the file. Workshop items are made by anybody, and Source 2 Viewer writes a
// package's files under the names they have in it: one with ".." in its name would be written outside the folder.

import fs from "node:fs";

const SIGNATURE = 0x55aa1234;
/** After a file's name: its sum, how much of it is in the list, its part, its place, its length and the end mark */
const ENTRY = 18;

/** Every file's name, as Source 2 Viewer would write it */
export function packedNames(vpk: string): string[] {
  const file = fs.openSync(vpk, "r");
  try {
    const head = Buffer.alloc(12);
    fs.readSync(file, head, 0, 12, 0);
    const [signature, version, size] = [0, 4, 8].map((at) => head.readUInt32LE(at));
    if (signature !== SIGNATURE || (version !== 1 && version !== 2) || size > fs.fstatSync(file).size) throw new Error("not a package of the game");
    const list = Buffer.alloc(size);
    fs.readSync(file, list, 0, size, version === 2 ? 28 : 12);
    let at = 0;
    const text = () => {
      const end = list.indexOf(0, at);
      if (end < 0) throw new Error("the package's list is cut");
      const read = list.toString("utf8", at, end);
      at = end + 1;
      // A space stands for nothing
      return read;
    };
    const names: string[] = [];
    for (let extension = text(); extension; extension = text()) {
      for (let folder = text(); folder; folder = text()) {
        for (let name = text(); name; name = text()) {
          names.push(`${folder === " " ? "" : `${folder}/`}${name}${extension === " " ? "" : `.${extension}`}`);
          at += ENTRY + list.readUInt16LE(at + 4);
        }
      }
    }
    return names;
  } finally {
    fs.closeSync(file);
  }
}

/** A name that stays under the folder it is written in, on Windows as well */
export const staysInside = (name: string): boolean => !/[\\:\x00-\x1f]/.test(name) && name.split("/").every((part) => part !== "" && !/^[. ]*$/.test(part) && !part.endsWith("."));

/** Refuses a package with a file that would be written elsewhere */
export function checkNames(vpk: string): void {
  const strange = packedNames(vpk).find((name) => !staysInside(name));
  if (strange !== undefined) throw new Error(`the package has a file named ${JSON.stringify(strange.slice(0, 200))}: refused`);
}
