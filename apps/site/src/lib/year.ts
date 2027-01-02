/**
 * The site is static, so a year written at build time freezes until the next
 * deploy. This fills every `[data-current-year]` element with the visitor's
 * current year when the page loads; the built year stays as the no-JS fallback.
 */
export function showCurrentYear(doc: Document = document, now: Date = new Date()): void {
  const year = String(now.getFullYear())
  doc.querySelectorAll<HTMLElement>('[data-current-year]').forEach((el) => {
    el.textContent = year
  })
}
