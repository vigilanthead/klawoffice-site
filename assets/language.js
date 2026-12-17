// Navigation is a plain link even when cookies are unavailable.
document.querySelector(".lang-toggle")?.addEventListener("click", event => {
  const link = event.target.closest("a[hreflang]");
  if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const lang = link.hreflang;
  if (!["en", "ko", "ja"].includes(lang)) return;
  try {
    document.cookie = "klaw_lang=" + lang + "; Max-Age=15552000; Path=/; SameSite=Lax; Secure";
  } catch {
    // Browsers that block storage still follow the explicit language link.
  }
});
