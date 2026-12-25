import type { Analysis } from "./analysis";

/*
 * Analyses live in this browser's IndexedDB (ADR-022): no video and no result leaves the device.
 * Every read is by owner, so the app never shows one account another account's clips. That is all
 * it promises: the records stay after logout, and anyone using this browser profile can read them
 * with the browser's own tools.
 */

const DATABASE = "badminton-hub-analysis";
const STORE = "analyses";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: "id" });
      store.createIndex("owner", "owner");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB is unavailable"));
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB transaction failed"));
      transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
    });
  } finally {
    database.close();
  }
}

/** Newest first. */
export async function listAnalyses(owner: string): Promise<Analysis[]> {
  const all = await run<Analysis[]>("readonly", (store) => store.index("owner").getAll(owner));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getAnalysis(owner: string, id: string): Promise<Analysis | null> {
  const found = await run<Analysis | undefined>("readonly", (store) => store.get(id));
  return found && found.owner === owner ? found : null;
}

export async function saveAnalysis(analysis: Analysis): Promise<void> {
  await run("readwrite", (store) => store.put(analysis));
}

export async function deleteAnalysis(owner: string, id: string): Promise<void> {
  if (await getAnalysis(owner, id)) await run("readwrite", (store) => store.delete(id));
}
