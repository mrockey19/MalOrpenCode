/** A line with its `{blanks}` filled in; a blank with no value stays as it is. */
export function fillLine(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (blank, name: string) =>
    name in values ? String(values[name]) : blank,
  );
}
