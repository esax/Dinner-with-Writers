/* 文豪の食卓 — map of restaurants writers visited. */
(() => {
  const PIX = window.DW_PIXELS || {};
  const FAV_KEY = "dinner_with_writers_favorites_v1";
  const CUISINE_COLOR_KEY = {
    japanese: "japanese", sushi: "japanese", meat: "meat", chinese: "chinese",
    french: "western", italian: "western", western: "western", noodles: "noodles", cafe: "cafe", other: "other"
  };
  const PREFECTURES = [
    "北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県", "茨城県", "栃木県", "群馬県",
    "埼玉県", "千葉県", "東京都", "神奈川県", "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県",
    "岐阜県", "静岡県", "愛知県", "三重県", "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県",
    "鳥取県", "島根県", "岡山県", "広島県", "山口県", "徳島県", "香川県", "愛媛県", "高知県", "福岡県",
    "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県"
  ];

  const state = {
    lang: "ja",
    writerFilters: new Set(),
    cuisineFilter: "all",
    prefectureFilter: "all",
    favOnly: false,
    hideClosed: false,
    selectedId: null,
    searchQuery: "",
    yearFrom: 1959,
    yearTo: 1959,
    yearMin: 1959,
    yearMax: 1959,
    writers: [],
    visits: [],
    data: [],
    filtered: [],
    favs: loadFavs(),
    byId: new Map(),
    writerById: new Map(),
    statusWriter: null
  };

  let map, clusterGroup;
  let searchTimer = 0;
  let searchComposing = false;
  const markerById = new Map();
  const mobileQuery = window.matchMedia("(max-width: 768px)");

  function loadFavs() {
    try {
      const v = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
      return new Set(Array.isArray(v) ? v : []);
    } catch (e) { return new Set(); }
  }
  function saveFavs() {
    try { localStorage.setItem(FAV_KEY, JSON.stringify([...state.favs])); } catch (e) { /* ignore */ }
  }

  function currentLang() {
    return (window.DW_normalizeLang && window.DW_normalizeLang(state.lang)) || "ja";
  }
  const t = () => window.DW_I18N[currentLang()] || window.DW_I18N.ja;
  const loc = (value) => (window.DW_text ? window.DW_text(value, currentLang()) : (value && value.ja) || value || "");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function writerName(id) {
    const w = state.writerById.get(id);
    return w ? loc(w.name) : id;
  }
  function portrait(id, cls) {
    const html = PIX[id] || PIX.default || "";
    return '<span class="px24-wrap ' + (cls || "") + '" role="img" aria-label="' + esc(writerName(id)) + '">' + html + "</span>";
  }
  function cuisineDot(cat) {
    const key = CUISINE_COLOR_KEY[cat] || "other";
    return '<span class="cdot cdot-' + key + '" aria-hidden="true"></span>';
  }
  function isMobile() { return mobileQuery.matches; }
  function preferPanel() {
    if (isMobile()) return true;
    if ((navigator.maxTouchPoints || 0) > 0) return true;
    return window.matchMedia("(pointer: coarse)").matches;
  }
  let detailGuardUntil = 0;
  function armDetailGuard() {
    detailGuardUntil = Date.now() + 550;
    const panel = document.getElementById("rpg-dialog");
    panel.classList.add("detail-guard");
    window.setTimeout(() => panel.classList.remove("detail-guard"), 550);
  }
  function detailGuarded() { return Date.now() < detailGuardUntil; }

  function detectPrefecture(address) {
    const text = address || "";
    for (let i = 0; i < PREFECTURES.length; i++) {
      if (text.indexOf(PREFECTURES[i]) !== -1) return PREFECTURES[i];
    }
    return "";
  }

  function visitYears(v) {
    if (Array.isArray(v.years) && v.years.length) return v.years.map(Number).filter((n) => Number.isFinite(n));
    if (v.year) return [Number(v.year)];
    return [];
  }

  function visitsForPeriod(r) {
    const visits = r.visits || [];
    return visits.filter((v) => {
      const years = visitYears(v);
      if (!years.length) return true;
      return years.some((y) => y >= state.yearFrom && y <= state.yearTo);
    });
  }

  function visitsForView(r) {
    const visits = visitsForPeriod(r);
    if (!state.writerFilters.size) return visits;
    return visits.filter((v) => state.writerFilters.has(v.writer_id));
  }

  function yearRangeActive() {
    return state.yearFrom > state.yearMin || state.yearTo < state.yearMax;
  }

  function restaurantPassesFilters(r) {
    if (r.lat == null || r.lng == null) return false;
    const visits = visitsForPeriod(r);
    if (yearRangeActive() && visits.length === 0) return false;
    if (state.writerFilters.size) {
      const hit = visits.some((v) => state.writerFilters.has(v.writer_id));
      if (!hit) return false;
    }
    if (state.cuisineFilter !== "all" && r.category !== state.cuisineFilter) return false;
    if (state.prefectureFilter !== "all" && r.prefecture !== state.prefectureFilter) return false;
    if (state.hideClosed && r.status === "closed") return false;
    if (state.favOnly && !state.favs.has(r.id)) return false;
    const q = (state.searchQuery || "").trim().toLowerCase();
    if (q && !(r._searchKey || "").includes(q)) return false;
    return true;
  }

  function buildSearchKey(r) {
    const writerBits = (r.visits || []).map((v) => {
      const w = state.writerById.get(v.writer_id);
      if (!w) return "";
      return [w.name && w.name.ja, w.name && w.name["zh-Hans"], w.name && w.name["zh-Hant"], w.reading].filter(Boolean).join(" ");
    });
    return [r.name, r.reading, r.address, r.area, r.prefecture].concat(writerBits).filter(Boolean).join(" ").toLowerCase();
  }

  function sourceHtml(sources) {
    if (!sources || !sources.length) return "";
    return '<ol class="source-list">' + sources.map((s) => {
      const title = esc(s.title || s.citation || "");
      if (s.url) return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + title + "</a></li>";
      return "<li>" + title + (s.citation && s.citation !== s.title ? " — " + esc(s.citation) : "") + "</li>";
    }).join("") + "</ol>";
  }

  function shopLinksHtml(r) {
    const L10N = t();
    const bits = [];
    if (r.official_url) {
      bits.push('<a class="rpg-btn shop-link" href="' + esc(r.official_url) + '" target="_blank" rel="noopener noreferrer">' + esc(L10N.officialBtn) + "</a>");
    }
    if (r.tabelog_url) {
      const rating = (typeof r.tabelog_rating === "number") ? " " + r.tabelog_rating.toFixed(2) : "";
      const closed = r.status === "closed" ? " · " + L10N.closed : "";
      const date = r.tabelog_rating_date ? ' title="' + esc(L10N.tabelogRead + " " + r.tabelog_rating_date) + '"' : "";
      bits.push('<a class="rpg-btn shop-link"' + date + ' href="' + esc(r.tabelog_url) + '" target="_blank" rel="noopener noreferrer">' + esc(L10N.tabelogBtn) + rating + esc(closed) + "</a>");
    }
    if (!bits.length) return "";
    return '<div class="shop-links">' + bits.join("") + "</div>";
  }

  function cardHtml(r) {
    const L10N = t();
    const visits = visitsForPeriod(r);
    const closed = r.status === "closed";
    const genre = (L10N.cuisines && L10N.cuisines[r.category]) || r.category || "";
    const on = state.favs.has(r.id);
    const visitBlocks = visits.map((v) => {
      const w = state.writerById.get(v.writer_id);
      return '<div class="visitor-row">' +
        '<button type="button" class="writer-status-trigger" data-status-writer="' + esc(v.writer_id) + '">' + portrait(v.writer_id, "chip-px") + "</button>" +
        '<div><button type="button" class="visitor-name writer-status-trigger" data-status-writer="' + esc(v.writer_id) + '">' + esc(w ? loc(w.name) : v.writer_id) + "</button>" +
        '<div class="visitor-meta">' + esc(L10N.periodLabel) + "：" + esc(loc(v.period) || (visitYears(v).join("–"))) + "</div>" +
        (v.dish ? '<div class="visitor-meta">' + esc(L10N.dishLabel) + "：" + esc(loc(v.dish)) + "</div>" : "") +
        (v.note ? '<div class="dialog-note">' + esc(loc(v.note)) + "</div>" : "") +
        (v.year_note ? '<div class="visitor-meta">' + esc(loc(v.year_note)) + "</div>" : "") +
        "</div></div>";
    }).join("");
    const sources = [];
    visits.forEach((v) => (v.sources || []).forEach((s) => sources.push(s)));
    (r.sources || []).forEach((s) => sources.push(s));
    return '<div class="rpg-card" data-card-id="' + esc(r.id) + '">' +
      '<div class="card-head">' +
        '<div class="card-title"><span class="dialog-cursor">▶</span><span class="card-name">' + esc(r.name) + "</span>" +
          (closed ? '<span class="badge-closed">' + esc(L10N.closed) + "</span>" : "") +
        "</div>" +
        '<div class="card-actions">' +
          '<button type="button" class="star-btn' + (on ? " on" : "") + '" data-star-id="' + esc(r.id) + '" aria-pressed="' + on + '" aria-label="' + esc(on ? L10N.starRemove : L10N.starAdd) + '">' + (on ? "★" : "☆") + "</button>" +
          '<button type="button" class="rpg-close-btn card-close" aria-label="Close">✕</button>' +
        "</div>" +
      "</div>" +
      '<div class="dialog-meta-bar"><span class="meta-badge">' + cuisineDot(r.category) + " " + esc(genre) + "</span></div>" +
      shopLinksHtml(r) +
      '<div class="dialog-block"><div class="dialog-section-label">' + esc(L10N.addressLabel) + "</div><div class=\"dialog-address\">" + esc(r.address || "") + "</div></div>" +
      (r.note ? '<div class="dialog-block"><div class="dialog-section-label">' + esc(L10N.statusLabel) + "</div><div class=\"dialog-note\">" + esc(loc(r.note)) + "</div></div>" : "") +
      '<div class="dialog-block"><div class="dialog-section-label">' + esc(L10N.partyLabel) + "</div>" + visitBlocks + "</div>" +
      '<div class="dialog-block"><div class="dialog-section-label">' + esc(L10N.sourcesLabel) + "</div>" + sourceHtml(sources) + "</div>" +
    "</div>";
  }

  function bindCard(root) {
    if (!root) return;
    const close = root.querySelector(".card-close");
    if (close) close.onclick = () => closeDetailView();
    root.querySelectorAll("[data-star-id]").forEach((btn) => {
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleFav(btn.getAttribute("data-star-id"));
      };
    });
    root.querySelectorAll("[data-status-writer]").forEach((btn) => {
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openStatus(btn.getAttribute("data-status-writer"));
      };
    });
  }

  function initMap() {
    const first = state.data.find((r) => r.lat != null);
    const center = first ? [first.lat, first.lng] : [35.724419, 139.927521];
    map = L.map("map", { center: center, zoom: first ? 16 : 12 });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> | ' + t().mapCredit,
      maxZoom: 19
    }).addTo(map);
    clusterGroup = L.markerClusterGroup({
      maxClusterRadius: 44,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      iconCreateFunction: (cluster) => {
        const count = cluster.getChildCount();
        return L.divIcon({ html: "<div>" + count + "</div>", className: "rpg-cluster", iconSize: [32, 32] });
      }
    });
    map.addLayer(clusterGroup);
    map.on("popupopen", (e) => {
      if (preferPanel()) {
        map.closePopup();
        renderSidePanel();
        return;
      }
      const el = e.popup.getElement();
      bindCard(el);
      if (el) {
        L.DomEvent.disableClickPropagation(el);
        L.DomEvent.disableScrollPropagation(el);
      }
    });
  }

  function buildPinIcon(r) {
    const fav = state.favs.has(r.id);
    const closed = r.status === "closed";
    const html = '<div class="rpg-pin' + (closed ? " closed" : "") + (fav ? " fav" : "") + '">' +
      (closed ? '<span class="cdot cdot-closed"></span>' : cuisineDot(r.category)) +
      (fav ? '<span class="rpg-pin-star">★</span>' : "") +
      '<span class="rpg-pin-label">' + esc(r.name) + "</span></div>";
    return L.divIcon({ html: html, className: "rpg-pin-icon", iconSize: [36, 36], iconAnchor: [18, 18], popupAnchor: [0, -18] });
  }

  function updateMarkers() {
    state.filtered = state.data.filter(restaurantPassesFilters);
    clusterGroup.clearLayers();
    markerById.clear();
    const layers = [];
    state.filtered.forEach((r) => {
      const marker = L.marker([r.lat, r.lng], { icon: buildPinIcon(r), title: r.name });
      if (!preferPanel()) marker.bindPopup(() => cardHtml(r), { className: "rpg-popup", maxWidth: 420, maxHeight: 420, closeButton: false });
      marker.on("click", () => {
        state.selectedId = r.id;
        document.getElementById("map-hint").classList.add("hidden");
        if (preferPanel()) renderSidePanel();
        renderLists();
      });
      markerById.set(r.id, marker);
      layers.push(marker);
    });
    clusterGroup.addLayers(layers);
    const writerIds = new Set();
    let records = 0;
    state.filtered.forEach((r) => {
      visitsForView(r).forEach((v) => {
        records += 1;
        writerIds.add(v.writer_id);
      });
    });
    document.getElementById("stat-writers").textContent = String(writerIds.size || state.writers.length);
    document.getElementById("stat-spots").textContent = String(state.filtered.length);
    document.getElementById("stat-visits").textContent = String(records);
    const clusterRow = document.getElementById("lg-cluster-row");
    if (clusterRow) clusterRow.hidden = state.data.length < 2;
    renderWriterFilters();
    renderWriterStrip();
    renderPrefectureSelect();
    renderLists();
    updateFavButtons();
    updateFilterBadge();
    if (state.selectedId) {
      const still = state.filtered.some((r) => r.id === state.selectedId);
      if (!still) closeDetailView();
      else if (!document.getElementById("rpg-dialog").classList.contains("hidden") || preferPanel()) renderSidePanel();
    }
  }

  function renderWriterFilters() {
    const L10N = t();
    const wrap = document.getElementById("writer-filters");
    wrap.innerHTML = "";
    const allOn = state.writerFilters.size === 0;
    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = "writer-chip" + (allOn ? " active" : "");
    allBtn.textContent = L10N.allWriters;
    allBtn.onclick = () => { state.writerFilters.clear(); updateMarkers(); };
    wrap.appendChild(allBtn);
    state.writers.forEach((w) => {
      const on = state.writerFilters.has(w.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "writer-chip" + (on ? " active" : "");
      btn.innerHTML = portrait(w.id, "chip-px") + "<span>" + esc(loc(w.name)) + "</span>";
      btn.onclick = () => {
        if (state.writerFilters.has(w.id)) state.writerFilters.delete(w.id);
        else state.writerFilters.add(w.id);
        updateMarkers();
      };
      wrap.appendChild(btn);
    });
  }

  function renderWriterStrip() {
    const wrap = document.getElementById("writer-strip");
    if (!wrap) return;
    const L10N = t();
    wrap.innerHTML = "";
    wrap.setAttribute("aria-label", L10N.writerStrip);
    state.writers.forEach((w) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "writer-avatar";
      btn.setAttribute("aria-label", loc(w.name));
      btn.innerHTML = portrait(w.id, "chip-px") + "<span>" + esc(loc(w.name)) + "</span>";
      btn.onclick = () => openStatus(w.id);
      wrap.appendChild(btn);
    });
  }

  function renderCuisineSelect() {
    const L10N = t();
    const sel = document.getElementById("cuisine-select");
    const used = new Set(state.data.map((r) => r.category).filter(Boolean));
    sel.innerHTML = '<option value="all">' + esc(L10N.allCuisines) + "</option>";
    Object.keys(L10N.cuisines).forEach((k) => {
      if (!used.has(k) && used.size) return;
      const opt = document.createElement("option");
      opt.value = k;
      opt.textContent = L10N.cuisines[k];
      if (k === state.cuisineFilter) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  function renderPrefectureSelect() {
    const L10N = t();
    const sel = document.getElementById("prefecture-select");
    const counts = new Map();
    state.data.forEach((r) => {
      if (!r.prefecture) return;
      counts.set(r.prefecture, (counts.get(r.prefecture) || 0) + 1);
    });
    sel.innerHTML = "";
    const add = (value, label) => {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = label;
      if (value === state.prefectureFilter) opt.selected = true;
      sel.appendChild(opt);
    };
    add("all", L10N.allPrefectures);
    [...counts.keys()].sort().forEach((name) => add(name, name + " (" + counts.get(name) + ")"));
  }

  function rankingStats(r) {
    const visits = visitsForView(r);
    const writers = new Set(visits.map((v) => v.writer_id));
    return { visits: visits.length, writers: writers.size };
  }

  function compareRanking(a, b) {
    const sa = rankingStats(a);
    const sb = rankingStats(b);
    return sb.writers - sa.writers || sb.visits - sa.visits || String(a.name).localeCompare(String(b.name), "ja");
  }

  function listItemHtml(r, i) {
    const L10N = t();
    const closed = r.status === "closed" ? ' <span class="badge-closed">' + esc(L10N.closed) + "</span>" : "";
    const stats = rankingStats(r);
    const writers = [...new Set(visitsForView(r).map((v) => writerName(v.writer_id)))].join("・");
    const rank = (i == null ? "" : (i + 1) + ". ");
    return '<div class="ranking-item' + (state.selectedId === r.id ? " sel" : "") + '" data-id="' + esc(r.id) + '">' +
      '<div class="ranking-item-top"><div class="ranking-name">' + rank + esc(r.name) + closed + "</div>" +
      '<span class="ranking-count">' + stats.writers + esc(L10N.rankingWriters) + " · " + stats.visits + esc(L10N.rankingRecords) + "</span></div>" +
      '<div class="ranking-sub">' + esc(r.area || r.address || "") + (writers ? " · " + esc(writers) : "") + "</div></div>";
  }

  function renderLists() {
    const list = document.getElementById("shop-list");
    const ranked = state.filtered.slice().sort(compareRanking);
    list.innerHTML = ranked.map((r, i) => listItemHtml(r, i)).join("") || "";
    const favs = [...state.favs].map((id) => state.byId.get(id)).filter(Boolean);
    const favList = document.getElementById("fav-list");
    const L10N = t();
    favList.innerHTML = favs.length
      ? favs.map((r) => listItemHtml(r, null)).join("")
      : '<div class="fav-empty"><p>' + esc(L10N.favEmpty) + '</p><button type="button" class="rpg-btn" id="btn-fav-view-map">' + esc(L10N.favViewMap) + "</button></div>";
    const viewMap = document.getElementById("btn-fav-view-map");
    if (viewMap) viewMap.onclick = () => hideDrawers();
    document.querySelectorAll("#shop-list .ranking-item, #fav-list .ranking-item").forEach((el) => {
      el.addEventListener("click", () => {
        const r = state.byId.get(el.dataset.id);
        if (r) openSpot(r);
      });
    });
  }

  function openSpot(r) {
    state.selectedId = r.id;
    hideDrawers();
    document.getElementById("map-hint").classList.add("hidden");
    const mk = markerById.get(r.id);
    if (mk && map) {
      map.setView([r.lat, r.lng], Math.max(map.getZoom(), 16), { animate: false });
      if (preferPanel()) renderSidePanel();
      else mk.openPopup();
    } else if (preferPanel()) {
      renderSidePanel();
    }
    renderLists();
  }

  function renderSidePanel() {
    const panel = document.getElementById("rpg-dialog");
    const backdrop = document.getElementById("dialog-backdrop");
    const r = state.selectedId ? state.byId.get(state.selectedId) : null;
    if (!r) {
      panel.classList.add("hidden");
      backdrop.classList.add("hidden");
      backdrop.hidden = true;
      document.body.classList.remove("detail-open");
      return;
    }
    panel.innerHTML = cardHtml(r);
    panel.classList.remove("hidden");
    if (isMobile()) {
      backdrop.hidden = false;
      backdrop.classList.remove("hidden");
      document.body.classList.add("detail-open");
    } else {
      backdrop.classList.add("hidden");
      backdrop.hidden = true;
      document.body.classList.remove("detail-open");
    }
    bindCard(panel);
    armDetailGuard();
  }

  function closeDetailView() {
    const panel = document.getElementById("rpg-dialog");
    const backdrop = document.getElementById("dialog-backdrop");
    panel.classList.add("hidden");
    backdrop.classList.add("hidden");
    backdrop.hidden = true;
    document.body.classList.remove("detail-open");
    state.selectedId = null;
    if (map) map.closePopup();
    renderLists();
  }

  function toggleFav(id) {
    if (state.favs.has(id)) state.favs.delete(id); else state.favs.add(id);
    saveFavs();
    updateFavButtons();
    const m = markerById.get(id);
    const r = state.byId.get(id);
    if (m && r) m.setIcon(buildPinIcon(r));
    if (state.selectedId === id) {
      if (preferPanel()) renderSidePanel();
      else {
        const mk = markerById.get(id);
        if (mk && mk.getPopup() && mk.getPopup().isOpen()) {
          mk.getPopup().setContent(cardHtml(r));
          bindCard(mk.getPopup().getElement());
        }
      }
    }
    if (state.favOnly) updateMarkers();
    else renderLists();
  }

  function updateFavButtons() {
    const n = [...state.favs].filter((id) => state.byId.has(id)).length;
    document.getElementById("fav-count").textContent = String(n);
    const mobile = document.getElementById("fav-count-mobile");
    if (mobile) mobile.textContent = String(n);
  }

  function activeFilterCount() {
    let n = 0;
    if (state.writerFilters.size) n++;
    if (state.cuisineFilter !== "all") n++;
    if (state.prefectureFilter !== "all") n++;
    if (state.favOnly) n++;
    if (state.hideClosed) n++;
    if (state.searchQuery) n++;
    if (yearRangeActive()) n++;
    return n;
  }
  function updateFilterBadge() {
    const n = activeFilterCount();
    const badge = document.getElementById("filter-badge");
    badge.textContent = n ? String(n) : "";
    badge.hidden = n === 0;
  }

  function hideDrawers() {
    document.getElementById("list-drawer").classList.add("hidden");
    document.getElementById("fav-drawer").classList.add("hidden");
  }
  function showDrawer(which) {
    const list = document.getElementById("list-drawer");
    const fav = document.getElementById("fav-drawer");
    const target = which === "fav" ? fav : list;
    const opening = target.classList.contains("hidden");
    hideDrawers();
    if (opening) target.classList.remove("hidden");
    renderLists();
  }

  function setFiltersOpen(open) {
    if (!isMobile()) open = false;
    const panel = document.getElementById("filter-panel");
    const backdrop = document.getElementById("filter-backdrop");
    const btn = document.getElementById("btn-filters");
    panel.classList.toggle("is-open", open);
    backdrop.classList.toggle("is-open", open);
    backdrop.hidden = !open;
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    document.body.classList.toggle("filters-open", open);
  }

  function openStatus(id) {
    const w = state.writerById.get(id);
    if (!w) return;
    state.statusWriter = id;
    const L10N = t();
    const spots = state.data.filter((r) => (r.visits || []).some((v) => v.writer_id === id));
    const works = (w.works && (w.works[currentLang()] || w.works.ja)) || [];
    const life = [w.birth, w.death].filter(Boolean).join(" – ");
    document.getElementById("status-body").innerHTML =
      '<div class="status-hero">' + portrait(id) +
        "<div><div class=\"status-hero-name\">" + esc(loc(w.name)) + "</div>" +
        '<div class="status-hero-meta">' + esc(w.reading || "") + (life ? " · " + esc(life) : "") + "</div></div></div>" +
      (w.bio ? '<div class="dialog-section-label">' + esc(L10N.statusBio) + '</div><p class="status-bio">' + esc(loc(w.bio)) + "</p>" : "") +
      (works.length ? '<div class="dialog-section-label">' + esc(L10N.statusWorks) + '</div><ul class="status-works">' + works.map((title) => "<li>" + esc(title) + "</li>").join("") + "</ul>" : "") +
      (w.portrait_note ? '<div class="dialog-note">' + esc(loc(w.portrait_note)) + "</div>" : "") +
      '<div class="dialog-section-label">' + esc(L10N.statusSpots) + "</div>" +
      spots.map((r) => '<button type="button" class="status-shop" data-home-id="' + esc(r.id) + '">' + esc(r.name) + "</button>").join("") +
      '<div class="dialog-section-label">' + esc(L10N.sourcesLabel) + "</div>" +
      sourceHtml(w.sources);
    const drawer = document.getElementById("status-drawer");
    const backdrop = document.getElementById("status-backdrop");
    backdrop.hidden = false;
    backdrop.classList.remove("hidden");
    drawer.classList.remove("hidden");
    document.getElementById("status-body").querySelectorAll("[data-home-id]").forEach((btn) => {
      btn.onclick = () => {
        closeStatus();
        const r = state.byId.get(btn.getAttribute("data-home-id"));
        if (r) openSpot(r);
      };
    });
  }
  function closeStatus() {
    document.getElementById("status-drawer").classList.add("hidden");
    const backdrop = document.getElementById("status-backdrop");
    backdrop.classList.add("hidden");
    backdrop.hidden = true;
  }

  function syncYearControls() {
    const from = document.getElementById("year-from");
    const to = document.getElementById("year-to");
    [from, to].forEach((el) => {
      el.min = String(state.yearMin);
      el.max = String(state.yearMax);
    });
    from.value = String(state.yearFrom);
    to.value = String(state.yearTo);
    document.getElementById("year-from-value").textContent = String(state.yearFrom);
    document.getElementById("year-to-value").textContent = String(state.yearTo);
    document.getElementById("year-range-label").textContent = state.yearFrom + "–" + state.yearTo;
    document.getElementById("btn-year-all").classList.toggle("active", !yearRangeActive());
  }

  function applyYearRange(from, to) {
    let a = Math.max(state.yearMin, Math.min(state.yearMax, Number(from) || state.yearMin));
    let b = Math.max(state.yearMin, Math.min(state.yearMax, Number(to) || state.yearMax));
    if (a > b) { const tmp = a; a = b; b = tmp; }
    state.yearFrom = a;
    state.yearTo = b;
    syncYearControls();
    updateMarkers();
  }

  function applyStaticText() {
    state.lang = currentLang();
    const L10N = t();
    document.documentElement.lang = state.lang;
    if (window.DW_saveLang) window.DW_saveLang(state.lang);
    document.getElementById("ui-title").textContent = L10N.title;
    document.title = L10N.title + " — Dinner with Writers";
    document.getElementById("ui-subtitle").textContent = L10N.subtitle;
    document.getElementById("ui-stat-writers").textContent = L10N.statWriters;
    document.getElementById("ui-stat-spots").textContent = L10N.statSpots;
    document.getElementById("ui-stat-visits").textContent = L10N.statVisits;
    document.getElementById("ui-filter-btn").textContent = L10N.filterBtn;
    document.getElementById("ui-filter-heading").textContent = L10N.filterBtn;
    document.getElementById("ui-filter-done").textContent = L10N.filterDone;
    document.getElementById("btn-filter-close").setAttribute("aria-label", L10N.filterDone);
    document.getElementById("ui-hide-closed").textContent = L10N.hideClosed;
    document.getElementById("ui-fav-btn").textContent = L10N.favBtn;
    document.getElementById("ui-fav-title").textContent = L10N.favTitle;
    document.getElementById("ui-fav-only").textContent = L10N.favOnly;
    document.getElementById("ui-list-btn").textContent = L10N.listBtn;
    document.getElementById("ui-list-title").textContent = L10N.listTitle;
    document.getElementById("ui-list-note").textContent = L10N.listNote;
    document.getElementById("ui-hint-text").textContent = L10N.hintText;
    document.getElementById("ui-legend-title").textContent = L10N.legendTitle;
    document.getElementById("lg-normal").textContent = L10N.legendNormal;
    document.getElementById("lg-closed").textContent = L10N.legendClosed;
    document.getElementById("lg-fav").textContent = L10N.legendFav;
    document.getElementById("lg-cluster").textContent = L10N.legendCluster;
    document.getElementById("ui-year-label").textContent = L10N.yearLabel;
    document.getElementById("ui-year-all").textContent = L10N.yearAll;
    document.getElementById("ui-year-from").textContent = L10N.yearFrom;
    document.getElementById("ui-year-to").textContent = L10N.yearTo;
    document.getElementById("ui-status-title").textContent = L10N.statusTitle;
    const search = document.getElementById("search-input");
    search.placeholder = L10N.searchPlaceholder;
    search.setAttribute("aria-label", L10N.searchPlaceholder);
    document.querySelectorAll(".lang-btn").forEach((b) => b.classList.toggle("active", b.dataset.lang === state.lang));
    document.querySelectorAll(".splash-lang-btn").forEach((b) => {
      const on = b.dataset.lang === state.lang;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    const splashTitle = document.getElementById("splash-title");
    if (splashTitle) splashTitle.textContent = L10N.splashTitle;
    const splashSub = document.getElementById("splash-sub");
    if (splashSub) splashSub.textContent = L10N.splashSub;
    const disc = document.getElementById("splash-disclaimer");
    if (disc) disc.textContent = L10N.splashDisclaimer;
    if (window.DW_applyI18n) window.DW_applyI18n(state.lang);
    renderCuisineSelect();
    if (state.data.length) updateMarkers();
    if (state.statusWriter && !document.getElementById("status-drawer").classList.contains("hidden")) openStatus(state.statusWriter);
  }

  function bindEvents() {
    document.querySelectorAll(".lang-btn").forEach((btn) => btn.addEventListener("click", () => {
      state.lang = window.DW_normalizeLang(btn.dataset.lang) || "ja";
      applyStaticText();
    }));
    document.getElementById("cuisine-select").addEventListener("change", (e) => {
      state.cuisineFilter = e.target.value;
      updateMarkers();
    });
    document.getElementById("prefecture-select").addEventListener("change", (e) => {
      state.prefectureFilter = e.target.value;
      updateMarkers();
    });
    document.getElementById("btn-hide-closed").addEventListener("click", (e) => {
      state.hideClosed = !state.hideClosed;
      e.currentTarget.classList.toggle("active", state.hideClosed);
      e.currentTarget.setAttribute("aria-pressed", state.hideClosed ? "true" : "false");
      updateMarkers();
    });
    document.getElementById("btn-list").addEventListener("click", () => showDrawer("list"));
    document.getElementById("btn-list-mobile").addEventListener("click", () => showDrawer("list"));
    document.getElementById("close-list").addEventListener("click", () => document.getElementById("list-drawer").classList.add("hidden"));
    document.getElementById("btn-fav").addEventListener("click", () => showDrawer("fav"));
    document.getElementById("btn-fav-mobile").addEventListener("click", () => showDrawer("fav"));
    document.getElementById("close-fav").addEventListener("click", () => document.getElementById("fav-drawer").classList.add("hidden"));
    document.getElementById("btn-fav-only").addEventListener("click", () => {
      state.favOnly = !state.favOnly;
      document.getElementById("btn-fav-only").classList.toggle("active", state.favOnly);
      updateMarkers();
    });
    document.getElementById("btn-filters").addEventListener("click", () => setFiltersOpen(!document.getElementById("filter-panel").classList.contains("is-open")));
    document.getElementById("btn-filter-done").addEventListener("click", () => setFiltersOpen(false));
    document.getElementById("btn-filter-close").addEventListener("click", () => setFiltersOpen(false));
    document.getElementById("filter-backdrop").addEventListener("click", () => setFiltersOpen(false));
    document.getElementById("close-status").addEventListener("click", closeStatus);
    document.getElementById("status-backdrop").addEventListener("click", closeStatus);
    document.getElementById("dialog-backdrop").addEventListener("click", () => {
      if (detailGuarded()) return;
      closeDetailView();
    });
    document.getElementById("legend-toggle").addEventListener("click", () => {
      const box = document.getElementById("map-legend");
      const collapsed = !box.classList.contains("collapsed");
      box.classList.toggle("collapsed", collapsed);
      document.getElementById("legend-caret").textContent = collapsed ? "▸" : "▾";
    });
    document.getElementById("year-from").addEventListener("input", (e) => applyYearRange(e.target.value, state.yearTo));
    document.getElementById("year-to").addEventListener("input", (e) => applyYearRange(state.yearFrom, e.target.value));
    document.getElementById("btn-year-all").addEventListener("click", () => applyYearRange(state.yearMin, state.yearMax));

    const input = document.getElementById("search-input");
    const clear = document.getElementById("search-clear");
    const focusSearch = () => {
      if (!map || !(state.searchQuery || "").trim() || !state.filtered.length) return;
      if (state.filtered.length === 1) {
        const r = state.filtered[0];
        map.setView([r.lat, r.lng], Math.max(map.getZoom(), 15), { animate: false });
        return;
      }
      const bounds = L.latLngBounds(state.filtered.map((r) => [r.lat, r.lng]));
      if (bounds.isValid()) map.fitBounds(bounds.pad(0.25), { animate: false, maxZoom: 15 });
    };
    const applySearch = () => {
      state.searchQuery = input.value || "";
      clear.hidden = !input.value;
      updateMarkers();
      focusSearch();
    };
    input.addEventListener("compositionstart", () => { searchComposing = true; });
    input.addEventListener("compositionend", () => {
      searchComposing = false;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(applySearch, 160);
    });
    input.addEventListener("input", () => {
      clear.hidden = !input.value;
      if (searchComposing) return;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(applySearch, 160);
    });
    clear.addEventListener("click", () => { input.value = ""; applySearch(); });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!document.getElementById("status-drawer").classList.contains("hidden")) { closeStatus(); return; }
      if (!document.getElementById("rpg-dialog").classList.contains("hidden")) { closeDetailView(); return; }
      setFiltersOpen(false);
    });
    window.addEventListener("resize", () => {
      if (!isMobile()) setFiltersOpen(false);
      if (map) map.invalidateSize();
      if (state.selectedId && preferPanel()) renderSidePanel();
    });
  }

  window.addEventListener("dw-set-lang", (e) => {
    const lang = window.DW_normalizeLang(e.detail && e.detail.lang);
    if (!lang) return;
    state.lang = lang;
    applyStaticText();
  });

  window.addEventListener("dw-splash-dismiss", () => {
    const action = window.DW_SPLASH_ACTION;
    if (action === "list") showDrawer("list");
    if (action === "fav") showDrawer("fav");
    if (map) {
      map.invalidateSize();
      setTimeout(() => map && map.invalidateSize(), 80);
    }
  });

  async function boot() {
    state.lang = window.DW_normalizeLang(window.DW_SPLASH_LANG) || window.DW_detectLang() || "ja";
    const [writers, restaurants, visits] = await Promise.all([
      fetch("data/writers.json").then((r) => r.json()),
      fetch("data/restaurants.json").then((r) => r.json()),
      fetch("data/visits.json").then((r) => r.json())
    ]);
    state.writers = writers;
    state.visits = visits;
    writers.forEach((w) => state.writerById.set(w.id, w));
    const years = [];
    visits.forEach((v) => visitYears(v).forEach((y) => years.push(y)));
    if (years.length) {
      state.yearMin = Math.min.apply(null, years);
      state.yearMax = Math.max.apply(null, years);
      state.yearFrom = state.yearMin;
      state.yearTo = state.yearMax;
    }
    state.data = restaurants.map((r) => {
      const copy = Object.assign({}, r);
      copy.visits = visits.filter((v) => v.restaurant_id === r.id);
      copy.prefecture = detectPrefecture(r.address);
      copy.closed = r.status === "closed";
      return copy;
    });
    state.data.forEach((r) => {
      r._searchKey = buildSearchKey(r);
      state.byId.set(r.id, r);
    });
    initMap();
    bindEvents();
    fitAllSpots();
    const yearBox = document.getElementById("year-filter");
    if (yearBox) yearBox.hidden = state.yearMin === state.yearMax;
    if (isMobile()) {
      document.getElementById("map-legend").classList.add("collapsed");
      document.getElementById("legend-caret").textContent = "▸";
    }
    syncYearControls();
    applyStaticText();
    updateMarkers();
    setTimeout(() => {
      if (map) map.invalidateSize();
      fitAllSpots();
    }, 300);
  }

  function fitAllSpots() {
    if (!map || !state.data.length) return;
    if (state.data.length === 1) {
      map.setView([state.data[0].lat, state.data[0].lng], 16, { animate: false });
      return;
    }
    const bounds = L.latLngBounds(state.data.filter((r) => r.lat != null).map((r) => [r.lat, r.lng]));
    if (bounds.isValid()) map.fitBounds(bounds.pad(0.18), { animate: false, maxZoom: 14 });
  }

  boot().catch((err) => console.error("Boot error:", err));
})();
