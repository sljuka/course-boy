// Copy of electron/course-order.ts (orderIds), to be replaced by @matko/course (SLJ-187).
// Keep the two the same: docs/contracts.md, "Ids never change; order is a list".
//
// The items on disk in their order: the listed ones first, in the list's
// order (ids no longer on disk skipped), then any not listed, by the number in
// their id (a package from before the lists, or one edited by hand).
export function orderIds(listed: unknown, onDisk: string[]): string[] {
  const present = new Set(onDisk);
  const ordered = Array.isArray(listed)
    ? [...new Set(listed.filter((id): id is string => typeof id === "string" && present.has(id)))]
    : [];
  const included = new Set(ordered);
  const rest = onDisk
    .filter((id) => !included.has(id))
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));

  return [...ordered, ...rest];
}
