const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** API ids are UUIDs; checking first turns a mangled link into "not found" without a round trip. */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}
