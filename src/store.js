import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { emptyState } from "./engine.js";

export function createStore(file, mode = "paper") {
  let cache = null;
  let writing = Promise.resolve();

  async function load() {
    if (cache) return cache;
    try {
      const raw = await readFile(file, "utf8");
      cache = JSON.parse(raw);
      cache.mode = mode;
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
      cache = emptyState(mode);
    }
    return cache;
  }

  async function persist(next) {
    cache = next;
    const dir = dirname(file);
    await mkdir(dir, { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(next, null, 2));
    await rename(tmp, file);
  }

  return {
    async get() {
      return load();
    },
    async update(mutator) {
      const run = writing.then(async () => {
        const cur = await load();
        const next = await mutator(cur);
        if (next && next !== cur) await persist(next);
        return cache;
      });
      writing = run.then(
        () => {},
        () => {},
      );
      return run;
    },
  };
}
