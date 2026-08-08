/**
 * JSON safe to sit inside a <script> element. `</script>` inside a string
 * literal would close the element, and U+2028/U+2029 are line terminators in
 * JavaScript but legal inside JSON strings.
 */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
