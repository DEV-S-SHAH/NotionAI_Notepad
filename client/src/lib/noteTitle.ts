/**
 * The name to show for a note. A title of only spaces is truthy, so `title ||
 * "Untitled"` drew it as an empty row, with a delete button whose name was
 * blank too.
 */
export function noteTitle(
  title: string | null | undefined,
  fallback = "Untitled"
): string {
  return (title ?? "").trim() || fallback;
}

/**
 * `YYYY-MM-DD HH:mm` in the viewer's own time zone. `toISOString()` is UTC, so
 * a stamp built from it with no zone named read hours away from the clock on
 * the wall for anyone not on UTC.
 */
export function localStamp(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
