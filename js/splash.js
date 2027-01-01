/* Light title splash. Dismiss opens the map, the shop list, or favorites. */
(() => {
  const splash = document.getElementById("splash");
  if (!splash) return;

  const imgBg = document.getElementById("splash-bg");
  const enterBtn = document.getElementById("splash-enter");
  let active = true;
  let finished = false;

  function packFor(lang) {
    const dict = window.DW_I18N || {};
    return dict[lang] || dict.ja || null;
  }

  function applySplashLang(lang) {
    const pack = packFor(lang);
    const title = document.getElementById("splash-title");
    const sub = document.getElementById("splash-sub");
    const disc = document.getElementById("splash-disclaimer");
    if (title && pack) title.textContent = pack.splashTitle || pack.title;
    if (sub && pack) sub.textContent = pack.splashSub || "Dinner with Writers";
    if (disc && pack) disc.textContent = pack.splashDisclaimer || "";
    document.querySelectorAll(".splash-lang-btn").forEach((btn) => {
      const on = btn.dataset.lang === lang;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    document.documentElement.lang = lang;
    if (pack && pack.title) document.title = pack.title + " — Dinner with Writers";
    window.DW_SPLASH_LANG = lang;
    if (window.DW_applyI18n) window.DW_applyI18n(lang);
  }

  function finish() {
    if (finished) return;
    finished = true;
    splash.classList.add("is-dismissed");
    splash.setAttribute("aria-hidden", "true");
    splash.hidden = true;
    document.body.classList.remove("splash-open");
    if (document.activeElement && splash.contains(document.activeElement)) document.activeElement.blur();
  }

  function dismiss() {
    if (!active) return;
    active = false;
    if (enterBtn) {
      enterBtn.classList.add("is-pressed");
      enterBtn.setAttribute("aria-disabled", "true");
    }
    splash.classList.add("is-leaving");
    const app = document.getElementById("app");
    if (app) app.inert = false;
    window.dispatchEvent(new CustomEvent("dw-splash-dismiss"));
    window.setTimeout(finish, 420);
  }

  function onKey(e) {
    if (!active) return;
    if (e.key !== "Enter" && e.key !== " " && e.key !== "Spacebar") return;
    if (e.target && e.target.closest && e.target.closest(".splash-lang-btn")) return;
    e.preventDefault();
    dismiss();
  }

  document.querySelectorAll(".splash-lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lang = btn.dataset.lang;
      applySplashLang(lang);
      window.dispatchEvent(new CustomEvent("dw-set-lang", { detail: { lang: lang } }));
    });
  });
  document.querySelectorAll(".splash-enter").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      window.DW_SPLASH_ACTION = btn.getAttribute("data-splash-action") || "map";
      dismiss();
    });
  });
  window.addEventListener("keydown", onKey, true);

  const app = document.getElementById("app");
  if (app) app.inert = true;
  document.body.classList.add("splash-open");
  const startLang = (window.DW_detectLang && window.DW_detectLang()) || "ja";
  applySplashLang(startLang);
  if (imgBg && !imgBg.complete) {
    imgBg.addEventListener("load", () => {});
  }
  window.setTimeout(() => {
    if (active && enterBtn) enterBtn.focus({ preventScroll: true });
  }, 0);
})();
