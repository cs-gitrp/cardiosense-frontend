/**
 * Where "My heart" writes: IndexedDB in the browser, or memory (tests, and browsers that refuse IndexedDB, such as
 * some private windows). Both take the same small set of calls, so the store's rules are tested once.
 * Hand-rolled on purpose: no dependency for four calls.
 */
import { SCHEMA_VERSION } from "./types";

export type StoreName = "profiles" | "readings" | "analyses" | "strips" | "stripData" | "experiments";
export const STORES: readonly StoreName[] = ["profiles", "readings", "analyses", "strips", "stripData", "experiments"];
export const DB_NAME = "cardiosense-keep";

type Rec = { id: string } & Record<string, unknown>;
export type Op =
  | { store: StoreName; put: object }
  | { store: StoreName; del: string }
  | { store: StoreName; clear: true };

export interface KeepBackend {
  /** False when nothing survives a reload (memory). */
  readonly persistent: boolean;
  all<T>(store: StoreName): Promise<T[]>;
  get<T>(store: StoreName, id: string): Promise<T | undefined>;
  /** All or nothing. */
  write(ops: Op[]): Promise<void>;
}

const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function memoryBackend(): KeepBackend {
  const data: Record<StoreName, Map<string, Rec>> = {
    profiles: new Map(), readings: new Map(), analyses: new Map(), strips: new Map(), stripData: new Map(), experiments: new Map(),
  };
  return {
    persistent: false,
    async all<T>(store: StoreName) {
      return Array.from(data[store].values()).map((v) => copy(v) as unknown as T);
    },
    async get<T>(store: StoreName, id: string) {
      const v = data[store].get(id);
      return v === undefined ? undefined : (copy(v) as unknown as T);
    },
    async write(ops: Op[]) {
      // stage on copies, then swap in: a bad op leaves everything as it was
      const next = Object.fromEntries(STORES.map((s) => [s, new Map(data[s])])) as typeof data;
      for (const op of ops) {
        if ("put" in op) {
          const rec = copy(op.put) as Rec;
          if (typeof rec.id !== "string" || !rec.id) throw new Error("record without an id");
          next[op.store].set(rec.id, rec);
        } else if ("del" in op) next[op.store].delete(op.del);
        else next[op.store].clear();
      }
      for (const s of STORES) data[s] = next[s];
    },
  };
}

/** Creates or upgrades the database. Each version adds what it needs, so old data survives a schema change. */
export function migrate(db: IDBDatabase, oldVersion: number) {
  if (oldVersion < 1) {
    db.createObjectStore("profiles", { keyPath: "id" });
    const r = db.createObjectStore("readings", { keyPath: "id" });
    r.createIndex("profileId", "profileId", { unique: false });
    db.createObjectStore("analyses", { keyPath: "id" });
  }
  if (oldVersion < 2) {
    // the watch diary, beside the readings: nothing that exists is touched
    const s = db.createObjectStore("strips", { keyPath: "id" });
    s.createIndex("profileId", "profileId", { unique: false });
    db.createObjectStore("stripData", { keyPath: "id" });
  }
  if (oldVersion < 3) db.createObjectStore("experiments", { keyPath: "id" }).createIndex("profileId", "profileId", { unique: false });
}

const done = <T,>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

export function openDb(factory: IDBFactory = indexedDB, name = DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(name, SCHEMA_VERSION);
    req.onupgradeneeded = (e) => migrate(req.result, e.oldVersion);
    req.onsuccess = () => {
      const db = req.result;
      // another tab opened a newer version: step aside instead of blocking it
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("blocked"));
  });
}

export function idbBackend(db: IDBDatabase): KeepBackend {
  return {
    persistent: true,
    all<T>(store: StoreName) {
      return done(db.transaction(store, "readonly").objectStore(store).getAll()) as Promise<T[]>;
    },
    get<T>(store: StoreName, id: string) {
      return done(db.transaction(store, "readonly").objectStore(store).get(id)) as Promise<T | undefined>;
    },
    write(ops: Op[]) {
      const names = Array.from(new Set(ops.map((o) => o.store)));
      if (!names.length) return Promise.resolve();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(names, "readwrite");
        for (const op of ops) {
          const os = tx.objectStore(op.store);
          if ("put" in op) os.put(op.put);
          else if ("del" in op) os.delete(op.del);
          else os.clear();
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error("aborted"));
      });
    },
  };
}
