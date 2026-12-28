/** Serialize cooperating tabs across the entire read/compare/write operation.
 * In browsers without Web Locks, still compare storage synchronously at write time. */
export async function withStorageLock<T>(key: string, operation: () => T): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return await navigator.locks.request(key, operation);
  }
  return operation();
}
