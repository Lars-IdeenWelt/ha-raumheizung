/* Oberfläche der Integration Raumheizung. Reines JavaScript, kein Build nötig. */
import { LV, MODES, esc, ico, deg, deg1, hm, clone, iso, dmy, clock, uid, nowMin, same, plural, plan, spans, bar, badge, contacts, go } from "./common.js?v=0.3.1";
const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const DAYLONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const ACT = { none: "nichts tun", eco: "auf Eco absenken", frost: "nur Frostschutz", off: "Heizungen ausschalten", temp: "auf feste Temperatur", lower: "absenken um" };
const ICONS = ["sofa", "bed", "shower", "countertop", "teddy-bear", "desk", "silverware-fork-knife", "coat-rack", "stairs", "washing-machine", "garage", "home"];
const PERSON = ["person", "device_tracker", "input_boolean", "binary_sensor"];

const CSS = `
:host{display:block;height:100%;color:var(--primary-text-color);background:var(--primary-background-color);font:15px/1.45 var(--ha-font-family-body,Roboto,sans-serif);
--n:#3b6fb6;--e:#1f8a70;--k:#e8833a;--w:#c8372d;--pri:var(--primary-color,#0288c4);--card:var(--card-background-color,#fff);--line:var(--divider-color,#e0e0e0);--mut:var(--secondary-text-color,#666)}
*{box-sizing:border-box;min-width:0}#root{height:100%;overflow:auto}
header{position:sticky;top:0;z-index:5;background:var(--app-header-background-color,var(--card));color:var(--app-header-text-color,var(--primary-text-color));border-bottom:1px solid var(--line);min-height:60px;padding:8px 20px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
header h1{font-size:20px;font-weight:400;margin:0;flex:1 1 120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}header .btn{color:var(--primary-text-color)}header .pri{color:#fff}
main{padding:20px;max-width:1320px;margin:auto}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:18px}
h2{font-size:17px;font-weight:500;margin:0 0 12px}h3{font-size:14px;font-weight:500;margin:0 0 6px}
.row{display:flex;align-items:center;gap:10px}.sp{justify-content:space-between}.wrap{flex-wrap:wrap}.g{flex:1}.mut{color:var(--mut)}.s{font-size:13px}.end{align-items:flex-end}
.grid{display:grid;gap:18px}.c3{grid-template-columns:repeat(auto-fill,minmax(min(100%,310px),1fr))}.c2{grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}.top{align-items:start}
button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;text-align:inherit}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid var(--pri);outline-offset:2px}
.btn{display:inline-flex;align-items:center;gap:7px;min-height:40px;padding:0 15px;border-radius:20px;border:1px solid var(--line);background:var(--card);font-size:14px;font-weight:500;white-space:nowrap}
.pri{background:#0277a8;color:#fff;border-color:#0277a8}.sel{border-color:var(--pri);background:color-mix(in srgb,var(--pri) 16%,var(--card))}.red{color:var(--error-color,#c62828)}.btn:disabled{opacity:.45;cursor:default}
.ib{width:40px;height:40px;border-radius:50%;display:inline-grid;place-items:center;flex:none}.ib:hover,.pick:hover{background:color-mix(in srgb,var(--mut) 12%,transparent)}
.chip{display:inline-flex;align-items:center;gap:5px;min-height:28px;padding:2px 10px;border-radius:14px;background:color-mix(in srgb,var(--mut) 13%,var(--card));font-size:13px}
.hot{background:color-mix(in srgb,var(--k) 24%,var(--card))}.cool{background:color-mix(in srgb,var(--n) 20%,var(--card))}.ok{background:color-mix(in srgb,var(--e) 17%,var(--card))}.warn{background:color-mix(in srgb,#d9a400 24%,var(--card))}
.big{font-size:42px;line-height:1}.room{display:block;width:100%}.room:hover{border-color:var(--pri)}
.bar{height:14px;position:relative}.bar i{position:absolute;top:0;bottom:0;border-radius:3px}.now{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--primary-text-color)}
.night{background:var(--n);color:#fff}.eco{background:var(--e);color:#fff}.comfort{background:var(--k);color:#2a1200}.warm{background:var(--w);color:#fff}.fix{background:#6b5b95;color:#fff}
.li{display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px solid var(--line)}.li:first-of-type{border-top:0}
label.f{display:block}label.f>span{display:block;font-size:13px;color:var(--mut);margin-bottom:4px}
input:not([type=checkbox]),select{font:inherit;font-size:16px;color:inherit;background:var(--card);border:1px solid color-mix(in srgb,var(--mut) 45%,var(--card));border-radius:8px;height:44px;padding:0 10px;width:100%;color-scheme:light dark}
select{text-overflow:ellipsis}
.sw{appearance:none;width:40px;height:24px;border-radius:12px;background:color-mix(in srgb,var(--mut) 60%,var(--card));position:relative;flex:none;margin:0;cursor:pointer}.sw:after{content:"";position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:left .15s}.sw:checked{background:#0277a8}.sw:checked:after{left:19px}
.ent{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:8px;padding:6px 4px 6px 12px;margin-bottom:6px}.ent small,.pick small{display:block;color:var(--mut);overflow-wrap:anywhere}
.step{display:grid;grid-template-columns:90px 110px 1fr;gap:6px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}.step .ib{justify-self:end}.step .act{grid-column:1/4}.step .ext{grid-column:1/4;display:flex;gap:14px;align-items:center;flex-wrap:wrap}
.day{display:grid;grid-template-columns:36px 1fr;align-items:center;margin-bottom:7px}.track{position:relative;height:58px}
.blk{position:absolute;top:0;bottom:0;border-radius:6px;padding:8px 9px;overflow:hidden;font-size:13px;line-height:1.35;touch-action:none;cursor:grab;white-space:nowrap;user-select:none}.blk b{font-size:15px;font-weight:600}.blk.on,.vb.on{outline:3px solid var(--primary-text-color);outline-offset:1px;z-index:1}
.hd{position:absolute;top:0;bottom:0;width:14px;margin-left:-8px;cursor:ew-resize;touch-action:none;z-index:2}.hd:hover:after{content:"";position:absolute;left:5px;top:12px;bottom:12px;width:4px;border-radius:2px;background:#fff;box-shadow:0 0 0 1px #0006}
.vb{width:100%;border-radius:10px;padding:0 14px;display:flex;align-items:center;justify-content:space-between}
.dot{width:40px;height:40px;border-radius:50%;border:1px solid var(--line);display:inline-grid;place-items:center;font-size:13px;font-weight:500;flex:none}.dot.on{background:#0277a8;color:#fff;border-color:#0277a8}
.sched{display:grid;grid-template-columns:1fr 320px;gap:18px;align-items:start}.detail{display:grid;grid-template-columns:320px 1fr;gap:18px;align-items:start}
.narrow .sched,.narrow .detail{grid-template-columns:minmax(0,1fr)}.narrow main{padding:12px}.narrow header{padding:8px 10px;gap:6px}.narrow header h1{font-size:17px;flex-basis:60px}.narrow header .btn{padding:0 11px;font-size:13px}.narrow header .btn ha-icon{display:none}
dialog{border:0;border-radius:16px;padding:20px;width:min(480px,calc(100vw - 24px));max-height:85vh;background:var(--card);color:inherit;overflow:auto}dialog::backdrop{background:#0008}
.pick{display:flex;gap:12px;align-items:center;width:100%;padding:9px 6px;border-radius:8px}
.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#263238;color:#fff;border-radius:10px;padding:12px 18px;z-index:20;max-width:90vw}
details summary{cursor:pointer;font-weight:500;min-height:40px;display:flex;align-items:center}
svg text{fill:var(--mut);font-size:12.5px}@media(prefers-reduced-motion:reduce){*{transition:none!important}}`;

class RaumheizungPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `<style>${CSS}</style><div id="root"></div><dialog></dialog><div id="toast" role="status"></div>`;
    this.root = this.shadowRoot.getElementById("root");
    this.dlg = this.shadowRoot.querySelector("dialog");
    this.view = { page: "home" };
    this.drafts = {};
    this.undo = [];
    this.sel = { day: (new Date().getDay() + 6) % 7, i: 0 };
    this.hist = {};
    for (const box of [this.root, this.dlg]) {
      box.addEventListener("click", (e) => this.click(e));
      box.addEventListener("change", (e) => this.change(e));
    }
    this.dlg.addEventListener("input", (e) => e.target.id === "q" && this.fillPicker());
    this.dlg.addEventListener("cancel", (e) => { e.preventDefault(); this.close(); });
    this.root.addEventListener("pointerdown", (e) => this.dragStart(e));
    this.release = () => { this.down = false; if (this.late) this.live(); };
    this.root.addEventListener("pointerdown", () => (this.down = true));
  }

  connectedCallback() {
    addEventListener("pointerup", this.release);
    addEventListener("pointercancel", this.release);
    this.size = new ResizeObserver(() => {
      const w = this.clientWidth, n = w < 860;
      if (w && n !== this.slim) { this.slim = n; this.render(); }
    });
    this.size.observe(this);
    this.tick = setInterval(() => { this.hist = {}; this.live(); }, 120000);
    this.subscribe();
  }

  disconnectedCallback() {
    removeEventListener("pointerup", this.release);
    removeEventListener("pointercancel", this.release);
    this.size.disconnect();
    clearInterval(this.tick);
    this.unsub?.then((f) => f()).catch(() => {});
    this.unsub = null;
  }

  set hass(h) { this._hass = h; this.subscribe(); }
  get hass() { return this._hass; }
  set narrow(v) { this._narrow = v; }
  set panel(_) {}
  set route(r) {
    const [page = "home", room] = (r?.path || "").split("/").filter(Boolean);
    const next = { page: ["room", "schedule", "setup", "settings"].includes(page) ? page : "home", room };
    if (!same(next, this.view)) { this.view = next; this.root.scrollTop = 0; this.undo = []; this.render(); }
  }

  subscribe() {
    if (this.unsub || !this._hass || !this.isConnected) return;
    this.unsub = this._hass.connection.subscribeMessage((d) => { this.data = d; this.live(); }, { type: "raumheizung/subscribe" });
    this.unsub.catch(() => { this.unsub = null; this.failed = true; this.render(); });
  }

  /* Neue Messwerte: Bearbeitungsseiten bleiben stehen, damit keine Eingabe verloren geht */
  live() {
    if (this.down) { this.late = true; return; }
    this.late = false;
    const editing = ["setup", "schedule", "settings"].includes(this.view.page);
    if (!editing || !this.shown) this.render();
  }

  go(page, room, replace) {
    const path = page === "home" ? "/raumheizung" : `/raumheizung/${page}${room ? "/" + room : ""}`;
    go(path, replace);
  }

  get admin() { return this._hass?.user?.is_admin; }
  room(id = this.view.room) { return this.data?.rooms.find((r) => r.config.id === id); }
  draft() {
    const id = this.view.room;
    if (!this.drafts[id]) {
      const r = this.room(id);
      this.drafts[id] = r ? clone(r.config) : null;
    }
    return this.drafts[id];
  }
  dirty(id = this.view.room) { const r = this.room(id); return !!this.drafts[id] && !(r && same(r.config, this.drafts[id])); }
  name(e) { return this._hass.states[e]?.attributes.friendly_name || e; }

  async call(type, data = {}, ok) {
    try {
      const r = await this._hass.connection.sendMessagePromise({ type: `raumheizung/${type}`, ...data });
      if (ok) this.toast(ok);
      return r || true;
    } catch (e) {
      this.toast(e.message || "Das hat nicht geklappt");
      return null;
    }
  }
  toast(t) {
    const el = this.shadowRoot.getElementById("toast");
    el.className = "toast"; el.textContent = t;
    clearTimeout(this.tt); this.tt = setTimeout(() => { el.className = ""; el.textContent = ""; }, 4000);
  }

  /* ---------------------------------------------------------------- Bereiche aus Home Assistant */
  areas() { return Object.values(this._hass.areas || {}).sort((a, b) => a.name.localeCompare(b.name, "de")); }
  areaOf(c) { return this._hass.areas?.[c.area_id] || this.areas().find((a) => a.name.toLowerCase() === c.name.trim().toLowerCase()); }
  /* Sucht in einem Bereich alles, was zum Heizen gehört */
  scan(areaId) {
    const h = this._hass, found = { heaters: [], temp_sensors: [], humidity_sensors: [], lux: [], windows: [], doors: [] };
    const list = Object.values(h.entities || {}).filter((e) => (e.area_id || h.devices?.[e.device_id]?.area_id) === areaId && !e.hidden && !e.entity_category && e.platform !== "raumheizung" && h.states[e.entity_id]);
    const heats = list.filter((e) => e.entity_id.startsWith("climate.") && (h.states[e.entity_id].attributes.hvac_modes || []).some((m) => ["heat", "auto", "heat_cool"].includes(m)));
    /* Fühler und Fenstererkennung im Thermostat selbst sind keine Raumsensoren */
    const own = new Set(heats.map((e) => e.device_id).filter(Boolean));
    found.heaters = heats.map((e) => e.entity_id);
    for (const e of list) {
      if (own.has(e.device_id)) continue;
      const dom = e.entity_id.split(".")[0], dc = h.states[e.entity_id].attributes.device_class;
      const key = dom === "sensor" ? { temperature: "temp_sensors", humidity: "humidity_sensors", illuminance: "lux" }[dc] : dom === "binary_sensor" ? { window: "windows", opening: "windows", door: "doors" }[dc] : null;
      if (key) found[key].push(e.entity_id);
    }
    return found;
  }
  /* Ergänzt Gefundenes, vorhandene Auswahl bleibt. Liefert die Zahl der neuen Geräte. */
  fill(c, areaId) {
    const f = this.scan(areaId); let n = 0;
    const add = (list, items) => items.forEach((e) => { if (!list.includes(e)) { list.push(e); n++; } });
    f.heaters.forEach((e) => { if (!c.heaters.some((x) => x.entity === e)) { c.heaters.push({ entity: e, role: "main", compensate: true }); n++; } });
    add(c.temp_sensors, f.temp_sensors); add(c.humidity_sensors, f.humidity_sensors); add(c.windows.entities, f.windows); add(c.doors.entities, f.doors);
    if (!c.lux_sensor && f.lux.length) { c.lux_sensor = f.lux[0]; n++; }
    c.area_id = areaId;
    return n;
  }
  fromArea(a) {
    const c = this.newRoom(), n = a.name.toLowerCase();
    const guess = [[/schlaf/, "bed"], [/kind|baby/, "teddy-bear"], [/bad|dusch|wc|toilette/, "shower"], [/küche/, "countertop"], [/ess/, "silverware-fork-knife"], [/büro|arbeit/, "desk"], [/flur|diele|eingang/, "coat-rack"], [/trepp/, "stairs"], [/wasch|hauswirt/, "washing-machine"], [/garage/, "garage"], [/wohn/, "sofa"]].find(([r]) => r.test(n));
    c.name = a.name.slice(0, 60); c.icon = a.icon || "mdi:" + (guess ? guess[1] : "home");
    this.fill(c, a.area_id);
    return c;
  }
  areaDialog() {
    const taken = (a) => this.data.rooms.some((r) => this.areaOf(r.config)?.area_id === a.area_id);
    const rows = this.areas().map((a) => {
      const f = this.scan(a.area_id), used = taken(a), parts = [[f.heaters, "Heizung", "Heizungen"], [f.temp_sensors, "Temperaturfühler", "Temperaturfühler"], [f.humidity_sensors, "Feuchtefühler", "Feuchtefühler"], [f.windows, "Fenster", "Fenster"], [f.doors, "Tür", "Türen"]].filter(([l]) => l.length).map(([l, o, m]) => plural(l.length, o, m));
      return { heat: f.heaters.length, used, html: `<label class="li" style="cursor:pointer;${used ? "opacity:.55" : ""}">${ico(a.icon || "home-outline")}<span class="g">${esc(a.name)}<span class="mut s" style="display:block">${used ? "schon angelegt" : parts.join(", ") || "keine passenden Geräte"}</span></span><input type="checkbox" class="sw" data-area="${esc(a.area_id)}" ${used ? "disabled" : f.heaters.length ? "checked" : ""}></label>` };
    });
    if (!rows.length) return this.create();
    rows.sort((a, b) => a.used - b.used || !!b.heat - !!a.heat);
    this.open(`<h2>Räume aus Home Assistant übernehmen</h2><p class="mut s">Gefunden wird, was dem Bereich zugeordnet ist. Einen einzelnen Raum kannst du vor dem Speichern prüfen. Mehrere werden sofort angelegt und nach dem Standard-Zeitplan geregelt.</p>${rows.map((r) => r.html).join("")}<div class="row wrap" style="justify-content:flex-end;margin-top:18px"><button class="btn" data-a="close">Abbrechen</button><button class="btn" data-a="emptyroom">Leerer Raum</button><button class="btn pri" data-a="import">Übernehmen</button></div>`);
  }
  async importAreas() {
    const ids = [...this.dlg.querySelectorAll("[data-area]:checked")].map((e) => e.dataset.area);
    if (!ids.length) return this.toast("Bitte mindestens einen Raum auswählen");
    const rooms = ids.map((id) => this.fromArea(this._hass.areas[id]));
    this.close();
    if (rooms.length === 1) return this.create(rooms[0]);
    let done = 0;
    for (const room of rooms) if (await this.call("save_room", { room })) done++;
    if (done === rooms.length) this.toast(`${done} Räume übernommen`);
  }

  /* ---------------------------------------------------------------- Zeichnen */
  render() {
    if (!this.data) { this.root.innerHTML = `<main>${this.failed ? "Raumheizung ist nicht erreichbar. Bitte Seite neu laden." : "Lädt …"}</main>`; return; }
    const v = this.view, needs = ["room", "schedule", "setup"].includes(v.page);
    let html;
    if (needs && v.page !== "setup" && !this.room()) html = this.head("Raumheizung", "home") + `<main>Diesen Raum gibt es nicht mehr.</main>`;
    else if (v.page === "setup" && !this.draft()) html = this.head("Raumheizung", "home") + `<main>Diesen Raum gibt es nicht mehr.</main>`;
    else html = { home: () => this.home(), room: () => this.detail(), schedule: () => this.schedule(), setup: () => this.setup(), settings: () => this.settings() }[v.page]();
    const act = this.shadowRoot.activeElement, key = act?.dataset && JSON.stringify(act.dataset);
    this.root.className = this.slim ? "narrow" : "";
    this.root.innerHTML = html;
    this.shown = true;
    if (key && key !== "{}" && !this.dlg.contains(act)) [...this.root.querySelectorAll("button,input,select")].find((e) => JSON.stringify(e.dataset) === key)?.focus({ preventScroll: true });
    if (v.page === "room") this.chart();
  }
  head(t, back, right = "") {
    const nav = back
      ? `<button class="ib" data-a="go" data-x="${back}" aria-label="Zurück">${ico("arrow-left")}</button>`
      : this._narrow || this.slim ? `<button class="ib" data-a="menu" aria-label="Menü">${ico("menu")}</button>` : "";
    return `<header>${nav}<h1>${esc(t)}</h1>${right}</header>`;
  }

  home() {
    const { rooms, global: g, outdoor } = this.data;
    const vac = g.vacation, d = new Date(), loc = `${iso(d)}T${hm(nowMin())}`, vacOn = vac.start && vac.start <= loc && loc < vac.end;
    const right = this.admin ? `<button class="ib" data-a="go" data-x="settings" aria-label="Einstellungen">${ico("cog")}</button><button class="btn pri" data-a="newroom">${ico("plus", 18)}Raum</button>` : "";
    const open = rooms.reduce((n, r) => n + r.status.windows_open.length, 0);
    const fact = (l, v) => `<div><div class="mut s">${l}</div><div style="font-size:26px">${v}</div></div>`;
    const card = (r) => {
      const s = r.status, b = badge(s);
      return `<button class="card room" data-a="go" data-x="room" data-r="${esc(r.config.id)}"><div class="row sp"><span class="row" style="font-size:17px;font-weight:500">${ico(r.config.icon)}${esc(r.config.name)}</span><span class="chip ${b[0]}">${ico(b[1], 16)}${esc(b[2])}</span></div>
      <div class="row sp end" style="margin:18px 0 16px"><span class="big">${deg1(s.temp)}</span><span class="mut" style="text-align:right">${s.off ? "Ausgeschaltet" : `Soll <b style="color:var(--primary-text-color)">${deg1(s.target)}</b>`}${s.manual ? " (von Hand)" : ""}<br>${s.humidity == null ? "" : `${Math.round(s.humidity)} % Feuchte`}</span></div>${bar(r)}
      <div class="mut s row sp" style="margin-top:12px"><span>${plural(r.config.heaters.length, "Heizung", "Heizungen")}</span><span>${contacts(r)}</span></div>
      ${s.mold ? `<div class="chip warn" style="margin-top:10px">${ico("water-alert", 16)}Schimmelgefahr, bitte lüften</div>` : ""}${s.warnings.map((w) => `<div class="chip warn" style="margin-top:10px">${ico("alert", 16)}${esc(w)}</div>`).join("")}</button>`;
    };
    if (!rooms.length) return this.head("Raumheizung", null, right) + `<main><div class="card" style="text-align:center;padding:48px 20px">${ico("home-thermometer", 56)}<h2 style="margin-top:12px">Lege deinen ersten Raum an</h2><p class="mut">Räume, Heizungen, Fühler, Fenster und Türen werden aus Home Assistant übernommen. Einen Zeitplan bekommt jeder Raum gleich mit.</p>${this.admin ? `<button class="btn pri" data-a="newroom">${ico("plus", 18)}Raum anlegen</button>` : ""}</div></main>`;
    return this.head("Raumheizung", null, right) + `<main><div class="card row wrap sp" style="gap:16px 36px;margin-bottom:18px"><div class="row wrap" style="gap:12px 36px">${outdoor == null ? "" : fact("Außen", deg1(outdoor))}${fact("Räume, die heizen", `${rooms.filter((r) => r.status.heating).length} von ${rooms.length}`)}${fact("Offene Fenster", open)}</div>
    <div class="row wrap">${Object.entries(MODES).map(([k, m]) => `<button class="btn ${g.mode === k ? "sel" : ""}" aria-pressed="${g.mode === k}" data-a="mode" data-x="${k}">${ico(m[1], 18)}${m[0]}</button>`).join("")}${this.admin ? `<button class="btn ${vacOn ? "sel" : ""}" data-a="vacation">${ico("beach", 18)}Urlaub${vacOn ? ` bis ${dmy(vac.end)}` : ""}</button>` : ""}</div></div>
    <div class="grid c3">${rooms.map(card).join("")}</div>
    <div class="row s mut wrap" style="margin-top:16px;gap:8px 18px">Heute: ${Object.entries(LV).map(([k, n]) => `<span class="row" style="gap:6px"><i class="${k}" style="width:14px;height:14px;border-radius:3px"></i>${n}</span>`).join("")}</div></main>`;
  }

  detail() {
    const r = this.room(), c = r.config, s = r.status, target = this.pend ?? s.target;
    const ang = (t) => ((-225 + (Math.min(30, Math.max(5, t)) - 5) / 25 * 270) * Math.PI) / 180;
    const pt = (t) => [120 + 100 * Math.cos(ang(t)), 110 + 100 * Math.sin(ang(t))].map((n) => n.toFixed(1));
    const arc = (a, b) => `M${pt(a)}A100 100 0 ${(b - a) / 25 * 270 > 180 ? 1 : 0} 1 ${pt(b)}`;
    const li = (ic, a, b, chip, col) => `<div class="li">${ico(ic)}<div class="g"><div>${esc(a)}</div><div class="mut s">${esc(b)}</div></div><span class="chip ${col}">${chip}</span></div>`;
    const heaters = c.heaters.map((h) => {
      const st = this._hass.states[h.entity], bad = !st || st.state === "unavailable", on = s.heaters_on[h.entity];
      const clim = h.entity.startsWith("climate."), a = st?.attributes || {};
      const info = bad ? "nicht erreichbar" : clim ? (st.state === "off" ? "ausgeschaltet" : `eingestellt auf ${deg(a.temperature)}, misst ${deg(a.current_temperature)}`) : "Schaltaktor";
      return li(clim ? "radiator" : "heating-coil", this.name(h.entity), (h.role === "boost" ? "Zusatzheizung, " : "") + info, bad ? "Fehlt" : on ? "Heizt" : "Ruht", bad ? "warn" : on ? "hot" : "");
    }).join("");
    const con = (list, a, b) => list.map((e) => {
      const st = this._hass.states[e], bad = !st || ["unavailable", "unknown"].includes(st.state), on = st?.state === "on";
      return li(on ? a : b, this.name(e), bad ? "nicht erreichbar" : `seit ${new Date(st.last_changed).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`, bad ? "Fehlt" : on ? "Offen" : "Zu", bad ? "warn" : on ? "cool" : "ok");
    }).join("");
    const right = this.admin ? `<button class="btn" data-a="go" data-x="schedule" data-r="${esc(c.id)}">${ico("calendar-clock", 18)}Zeitplan</button><button class="btn" data-a="go" data-x="setup" data-r="${esc(c.id)}">${ico("cog", 18)}Einrichten</button>` : "";
    const missing = s.temp != null && s.target != null ? s.target - s.temp : 0;
    const fact = (i, l, v) => `<span class="row" style="gap:7px">${ico(i, 20)}${l} <b>${v}</b></span>`;
    const until = s.until && s.source !== "mode" ? ` Gilt bis ${new Date(s.until).toDateString() === new Date().toDateString() ? "" : dmy(s.until) + ", "}${clock(s.until)} Uhr.` : "";
    return this.head(c.name, "home", right) + `<main><div class="detail"><div class="grid">
    <div class="card" style="text-align:center"><svg viewBox="0 0 240 200" width="240" style="max-width:100%"><g fill="none" stroke-width="16" stroke-linecap="round"><path d="${arc(5, 30)}" stroke="var(--line)"/>${target > 5.3 && !s.off ? `<path d="${arc(5, target)}" stroke="var(--k)"/>` : ""}</g><text x="120" y="76" text-anchor="middle">Soll</text><text x="120" y="124" text-anchor="middle" style="font-size:46px;fill:var(--primary-text-color)">${s.off ? "Aus" : deg1(target)}</text><text x="120" y="152" text-anchor="middle" style="font-size:15px">Ist ${deg1(s.temp)}</text></svg>
    <div class="row" style="justify-content:center"><button class="btn" data-a="nudge" data-x="-0.5" aria-label="0,5 Grad kälter">− 0,5</button><button class="btn" data-a="nudge" data-x="0.5" aria-label="0,5 Grad wärmer">+ 0,5</button></div></div>
    <div class="card" style="background:color-mix(in srgb,var(--k) 8%,var(--card))"><h2>${s.heating ? "Warum wird geheizt?" : "Warum wird nicht geheizt?"}</h2>${esc([s.reason, ...s.notes].join(", "))}.${esc(until)} ${missing > 0.05 && !s.off ? `Es fehlen ${deg(missing)}.` : s.off ? "" : "Der Raum ist warm genug."}${s.next && !s.manual && s.source === "schedule" ? `<div class="mut s" style="margin-top:8px">Danach: ${LV[s.next.level] || "Ausnahme"} mit ${deg(s.next.temp)}</div>` : ""}</div>
    <div class="card"><h2>Kurz übersteuern</h2><div class="row wrap"><button class="btn" data-a="ovr" data-x="temp" data-t="${c.temps.warm}" data-m="60">1 Stunde warm</button><button class="btn" data-a="ovr" data-x="temp" data-t="${c.temps.eco}">Eco bis zum nächsten Block</button><button class="btn" data-a="ovr" data-x="off">Aus</button>${s.manual ? `<button class="btn pri" data-a="ovr" data-x="clear">Zurück zum Zeitplan</button>` : ""}</div></div></div>
    <div class="grid">${[...s.warnings, ...(s.mold ? [`Schimmelgefahr: geschätzt ${s.wall_humidity} % Feuchte an der kältesten Wandstelle. Bitte lüften oder wärmer heizen.`] : [])].map((w) => `<div class="card warn row">${ico("alert")}${esc(w)}</div>`).join("")}
    <div class="card"><h2>Heute</h2><div id="chart" style="height:250px;position:relative"></div></div>
    <div class="grid c2"><div class="card"><h2>Heizungen</h2>${heaters || `<span class="mut">Noch keine Heizung ausgewählt.</span>`}</div><div class="card"><h2>Fenster und Türen</h2>${con(c.windows.entities, "window-open-variant", "window-closed-variant") + con(c.doors.entities, "door-open", "door-closed") || `<span class="mut">Keine Kontakte ausgewählt.</span>`}</div></div>
    <div class="card row wrap" style="gap:12px 30px">${fact("thermometer", "Raum", deg1(s.temp))}${s.humidity == null ? "" : fact("water-percent", "Feuchte", Math.round(s.humidity) + " %")}${s.outdoor == null ? "" : fact("home-thermometer", "Außen", deg1(s.outdoor))}${fact("trending-up", "Aufheizen", `${s.heat_rate.toLocaleString("de-DE")}° pro Stunde`)}</div></div></div></main>`;
  }

  async chart() {
    const r = this.room(), id = r.config.id, ent = r.status.entity_id, wins = [...r.config.windows.entities];
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    if (!this.hist[id]) {
      const get = (ids, attrs) => this._hass.connection.sendMessagePromise({ type: "history/history_during_period", start_time: t0.toISOString(), entity_ids: ids, minimal_response: !attrs, no_attributes: !attrs, significant_changes_only: false }).catch(() => ({}));
      this.hist[id] = Promise.all([ent ? get([ent], true) : {}, wins.length ? get(wins, false) : {}]);
    }
    const [h, w] = await this.hist[id];
    const box = this.root.querySelector("#chart");
    if (!box || this.view.room !== id || this.view.page !== "room") return;
    const W = Math.max(280, box.clientWidth), H = 250, now = nowMin(), min = (s) => Math.max(0, (s * 1000 - t0) / 60000);
    const pts = (h[ent] || []).filter((e) => e.a?.current_temperature != null).map((e) => [min(e.lu ?? e.lc), e.a.current_temperature, e.a.temperature]);
    if (r.status.temp != null) pts.push([now, r.status.temp, r.status.target]);
    const past = pts.filter((p) => p[2] != null).map((p, i, a) => ({ a: p[0], b: a[i + 1]?.[0] ?? now, t: p[2] }));
    const st = r.status, hold = !["schedule", "preheat", "exception"].includes(st.source) && st.target != null;
    const till = !hold ? now : st.manual && st.until && new Date(st.until) < +t0 + 864e5 ? min(new Date(st.until) / 1000) : ["window", "door", "frost"].includes(st.source) ? now : 1440;
    const ahead = plan(r.config, new Date(), st.profile).filter((s) => s.b > till).map((s) => ({ a: Math.max(till, s.a), b: s.b, t: s.t }));
    if (till > now) ahead.unshift({ a: now, b: till, t: st.target });
    const all = [...pts.map((p) => p[1]), ...past.map((p) => p.t), ...ahead.map((p) => p.t)];
    const lo = Math.floor(Math.min(...all) - 0.5), hi = Math.ceil(Math.max(...all) + 1), X = (m) => 34 + m / 1440 * (W - 46), Y = (t) => H - 26 - (t - lo) / (hi - lo) * (H - 44);
    const line = (a) => a.map((s, i) => `${i ? "L" : "M"}${X(s.a).toFixed(1)} ${Y(s.t).toFixed(1)}L${X(s.b).toFixed(1)} ${Y(s.t).toFixed(1)}`).join("");
    const gap = Math.max(1, Math.ceil((hi - lo) / 5)), ticks = []; for (let t = lo; t <= hi; t += gap) ticks.push(t);
    const open = wins.flatMap((e) => (w[e] || []).map((x, i, a) => (x.s === "on" ? [min(x.lu ?? x.lc), a[i + 1] ? min(a[i + 1].lu ?? a[i + 1].lc) : now] : null)).filter(Boolean));
    box.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Temperaturverlauf heute">${open.map(([a, b]) => `<rect x="${X(a)}" y="14" width="${Math.max(2, X(b) - X(a))}" height="${H - 40}" fill="var(--n)" opacity=".22"><title>Fenster offen</title></rect>`).join("")}
    ${ticks.map((t) => `<line x1="34" x2="${W - 12}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="28" y="${Y(t) + 4}" text-anchor="end">${t}°</text>`).join("")}${[0, 6, 12, 18, 24].map((x) => `<text x="${X(x * 60)}" y="${H - 6}" text-anchor="${x === 24 ? "end" : "middle"}">${x}:00</text>`).join("")}
    <path d="${line(past)}" fill="none" stroke="var(--mut)" stroke-width="2"/><path d="${line(ahead)}" fill="none" stroke="var(--mut)" stroke-width="2" stroke-dasharray="5 4"/>
    <path d="${pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("")}" fill="none" stroke="#d9691c" stroke-width="2.5" stroke-linejoin="round"/>${pts.length ? `<circle cx="${X(now)}" cy="${Y(pts.at(-1)[1])}" r="5" fill="#d9691c" stroke="var(--card)" stroke-width="2"/>` : ""}<line id="x" y1="14" y2="${H - 26}" stroke="var(--mut)" visibility="hidden"/></svg>
    <div class="row s mut wrap" style="position:absolute;right:0;top:-34px;gap:14px"><span class="row" style="gap:6px"><i style="width:16px;height:3px;background:#d9691c"></i>Ist</span><span class="row" style="gap:6px"><i style="width:16px;height:2px;background:var(--mut)"></i>Soll</span>${open.length ? `<span class="row" style="gap:6px"><i style="width:12px;height:12px;background:var(--n);opacity:.3"></i>Fenster offen</span>` : ""}</div><div id="tip" class="chip" style="position:absolute;top:0;display:none;pointer-events:none;border:1px solid var(--line);white-space:nowrap"></div>`;
    const tip = box.querySelector("#tip"), x = box.querySelector("#x");
    box.onpointermove = (e) => {
      const m = Math.min(1440, Math.max(0, (e.clientX - box.getBoundingClientRect().left - 34) / (W - 46) * 1440)), p = m <= now && pts.filter((q) => q[0] <= m).at(-1), s = p ? p[2] : ahead.find((q) => q.a <= m && m <= q.b)?.t;
      tip.style.display = ""; tip.textContent = `${hm(Math.min(1439, Math.round(m)))}  ${p ? `Ist ${deg1(p[1])}, ` : ""}Soll ${deg1(s)}`;
      tip.style.left = Math.min(W - tip.offsetWidth, Math.max(0, X(m) - tip.offsetWidth / 2)) + "px";
      x.setAttribute("x1", X(m)); x.setAttribute("x2", X(m)); x.setAttribute("visibility", "visible");
    };
    box.onpointerleave = () => { tip.style.display = "none"; x.setAttribute("visibility", "hidden"); };
  }

  /* ---------------------------------------------------------------- Formularteile
     data-p = Pfad im Entwurf, data-t = Typ, data-d = neu zeichnen */
  target() { return this.dialog?.obj || (this.view.page === "settings" ? (this.gd ||= clone(this.data.global)) : this.draft()); }
  at(path, o = this.target()) { return path.split(".").reduce((v, k) => v?.[k], o); }
  num(l, p, step = 0.5, ph = "", unit = "°C") { return `<label class="f"><span>${l}${unit ? ` (${unit})` : ""}</span><input type="number" inputmode="decimal" step="${step}" data-p="${p}" data-t="num" placeholder="${ph}" value="${this.at(p) ?? ""}"></label>`; }
  inp(l, p, type = "text", extra = "") { return `<label class="f"><span>${l}</span><input type="${type}" data-p="${p}" data-t="text" value="${esc(this.at(p) ?? "")}" ${extra}></label>`; }
  pickOne(l, p, opts, redraw) { return `<label class="f"><span>${l}</span>${this.selc(p, opts, redraw)}</label>`; }
  selc(p, opts, redraw, lab = "") { const v = this.at(p); return `<select data-p="${p}" data-t="text" ${redraw ? "data-d" : ""} ${lab ? `aria-label="${lab}"` : ""}>${Object.entries(opts).map(([k, n]) => `<option value="${esc(k)}" ${String(v ?? "") === k ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>`; }
  tog(l, sub, p, redraw) { return `<label class="li" style="cursor:pointer"><span class="g"><span style="display:block">${l}</span><span class="mut s">${sub}</span></span><input type="checkbox" class="sw" data-p="${p}" data-t="bool" ${redraw ? "data-d" : ""} ${this.at(p) ? "checked" : ""}></label>`; }
  dur(p, lab) { const v = this.at(p), m = v >= 60 && v % 60 === 0; return `<input type="number" min="0" data-p="${p}" data-t="dur" aria-label="${lab}" value="${m ? v / 60 : v}"><select data-p="${p}" data-t="unit" aria-label="Einheit"><option value="1" ${m ? "" : "selected"}>Sek.</option><option value="60" ${m ? "selected" : ""}>Min.</option></select>`; }
  ents(title, help, p, icon, add, o) {
    const v = this.at(p), list = o.one ? (v ? [v] : []) : v || [];
    return `<div style="margin-bottom:20px"><h3>${title}</h3><div class="mut s" style="margin-bottom:8px">${help}</div>${list.map((e, i) => `<div class="ent">${ico(icon)}<span class="g">${esc(this.name(e))}<small>${esc(e)}</small></span><button class="ib" data-a="rment" data-x="${p}" data-i="${i}" ${o.one ? "data-one" : ""} aria-label="${esc(this.name(e))} entfernen">${ico("close", 18)}</button></div>`).join("")}${o.one && list.length ? "" : `<button class="btn" data-a="pick" data-x="${p}" data-o="${esc(JSON.stringify(o))}">${ico("plus", 18)}${add}</button>`}</div>`;
  }
  saveBar() { return `<button class="btn" data-a="discard">Verwerfen</button><button class="btn pri" data-a="save">Speichern</button>`; }

  rules(key, noun, icon, dc) {
    const c = this.target()[key], more = c.ignore_above != null;
    return `<div class="card">${this.ents(noun, "Beliebig viele Kontakte", `${key}.entities`, icon, noun === "Türen" ? "Tür" : "Fenster", { d: ["binary_sensor", "input_boolean"], c: dc })}
    <h3>Was soll wann passieren?</h3><div class="mut s">Zeit seit dem Öffnen, darunter die Aktion</div>${c.steps.map((s, i) => `<div class="step">${this.dur(`${key}.steps.${i}.after`, "Offen seit")}<button class="ib" data-a="rmstep" data-x="${key}" data-i="${i}" aria-label="Schritt entfernen">${ico("close", 18)}</button><div class="act">${this.selc(`${key}.steps.${i}.action`, ACT, true, "Aktion")}</div><div class="ext">${s.action === "temp" || s.action === "lower" ? `<label class="row s">Grad <input style="width:84px" type="number" step="0.5" data-p="${key}.steps.${i}.value" data-t="num" value="${s.value ?? ""}"></label>` : ""}<label class="row s"><input type="checkbox" class="sw" data-p="${key}.steps.${i}.notify" data-t="bool" ${s.notify ? "checked" : ""}>Nachricht senden</label></div></div>`).join("") || `<div class="mut s">Kontakte werden nur angezeigt, die Heizung läuft weiter.</div>`}
    <button class="btn" style="margin:8px 0 16px" data-a="addstep" data-x="${key}">${ico("plus", 18)}Schritt</button>
    <h3>Nach dem Schließen weiter heizen nach</h3><div style="display:grid;grid-template-columns:90px 110px;gap:6px;margin-bottom:12px">${this.dur(`${key}.close_delay`, "Weiter heizen nach")}</div>
    ${this.pickOne("Regel gilt", `${key}.match`, { any: "sobald eines offen ist", all: "erst wenn alle offen sind" })}
    <label class="li" style="cursor:pointer"><span class="g">Bei warmem Wetter ignorieren<br><span class="mut s">wenn es draußen mindestens so warm ist</span></span><input type="checkbox" class="sw" data-a="warmrule" data-x="${key}" ${more ? "checked" : ""}></label>${more ? this.num("Ab außen", `${key}.ignore_above`) : ""}</div>`;
  }

  setup() {
    const c = this.draft(), fresh = !this.room(), T = { d: ["sensor"], c: ["temperature"] };
    const strong = c.heaters.some((h) => h.role === "boost");
    return this.head(fresh ? "Neuer Raum" : `${c.name} einrichten`, fresh ? "home" : "room", this.saveBar()) + `<main><div class="grid c3 top">
    <div class="grid"><div class="card"><h2>Raum</h2>${this.inp("Name", "name", "text", 'maxlength="60" placeholder="zum Beispiel Wohnzimmer"')}<div class="row wrap" style="gap:4px;margin-top:12px">${ICONS.map((i) => `<button class="dot ${c.icon === "mdi:" + i ? "on" : ""}" data-a="icon" data-x="${i}" aria-label="Symbol ${i}">${ico(i, 20)}</button>`).join("")}</div>${this.areaOf(c) ? `<button class="btn" style="margin-top:14px" data-a="refill">${ico("home-search", 18)}Geräte aus Bereich ergänzen</button>` : ""}</div>
    <div class="card"><h2 style="margin-bottom:4px">Heizungen</h2><div class="mut s" style="margin-bottom:10px">Beliebig viele, auch verschiedene Marken gemischt</div>${c.heaters.map((h, i) => `<div style="border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:10px"><div class="ent">${ico(h.entity.startsWith("climate.") ? "radiator" : "heating-coil")}<span class="g">${esc(this.name(h.entity))}<small>${esc(h.entity)}</small></span><button class="ib" data-a="rmheater" data-i="${i}" aria-label="${esc(this.name(h.entity))} entfernen">${ico("close", 18)}</button></div>${this.selc(`heaters.${i}.role`, { main: "heizt immer mit", boost: "hilft nur bei großer Abweichung" }, true, "Rolle")}${h.entity.startsWith("climate.") ? this.tog("Fühler abgleichen", "gleicht aus, dass es am Heizkörper wärmer ist als im Raum", `heaters.${i}.compensate`) : ""}</div>`).join("")}
    <button class="btn" data-a="pick" data-x="heaters" data-o='{"d":["climate","switch","input_boolean"],"h":1}'>${ico("plus", 18)}Heizung</button>${strong ? `<div style="margin-top:14px">${this.num("Zusatzheizung ab einer Abweichung von", "boost_delta", 0.1)}</div>` : ""}</div>
    <div class="card"><h2>Temperaturen</h2><div class="grid" style="grid-template-columns:1fr 1fr;gap:12px">${Object.entries(LV).map(([k, n]) => this.num(n, `temps.${k}`)).join("")}</div></div></div>
    <div class="grid"><div class="card">${this.ents("Temperatur im Raum", "Bei mehreren Fühlern zählt der Mittelwert. Ohne Fühler gilt der im Thermostat.", "temp_sensors", "thermometer", "Fühler", T)}${this.ents("Luftfeuchtigkeit", "Für Anzeige und Schimmelwarnung", "humidity_sensors", "water-percent", "Fühler", { d: ["sensor"], c: ["humidity"] })}${this.ents("Temperatur außen", "Leer lassen, um den Fühler aus den Einstellungen zu nutzen", "outdoor_sensor", "home-thermometer", "Eigener Fühler", { d: ["sensor", "weather"], c: ["temperature"], one: 1 })}</div>
    <div class="card"><details><summary>Weitere Einstellungen</summary>${this.ents("Helligkeit", "Für „Bei Sonne absenken“ im Zeitplan", "lux_sensor", "white-balance-sunny", "Sensor", { d: ["sensor"], c: ["illuminance"], one: 1 })}
    ${c.persons ? this.ents("Personen für diesen Raum", "Ersetzt die Personen aus den Einstellungen", "persons", "account", "Person", { d: PERSON }) : ""}<button class="btn" data-a="ownpersons">${c.persons ? "Personen aus den Einstellungen nutzen" : "Eigene Personen für diesen Raum"}</button>
    ${this.tog("Drehen am Thermostat übernehmen", "gilt dann bis zum nächsten Block", "adopt_manual")}<div class="grid" style="grid-template-columns:1fr 1fr;gap:12px;margin-top:8px">${this.num("Schaltabstand", "hysteresis", 0.1)}${this.num("Mindestlaufzeit", "min_cycle", 30, "", "Sek.")}</div><div class="mut s" style="margin-top:6px">Gelten für Schaltaktoren, nicht für Thermostate.</div></details></div></div>
    <div class="grid">${this.rules("windows", "Fenster", "window-closed-variant", ["window", "opening"])}${this.rules("doors", "Türen", "door-closed", ["door", "opening", "garage_door"])}${fresh ? "" : `<button class="btn red" style="justify-self:start" data-a="delroom">${ico("delete", 18)}Raum löschen</button>`}</div></div></main>`;
  }

  settings() {
    const notify = { "": "Meldung in Home Assistant" };
    Object.keys(this._hass.services.notify || {}).filter((s) => !["send_message", "persistent_notification", "notify"].includes(s)).forEach((s) => (notify[`notify.${s}`] = s.replaceAll("_", " ")));
    Object.keys(this._hass.states).filter((e) => e.startsWith("notify.")).forEach((e) => (notify[e] = this.name(e)));
    this.target();
    if (this.gd.notify && !(this.gd.notify in notify)) notify[this.gd.notify] = this.gd.notify;
    return this.head("Einstellungen", "home", this.saveBar()) + `<main><div class="grid c3 top"><div class="card">${this.ents("Temperatur außen", "Fühler oder Wetterdienst, gilt für alle Räume", "outdoor_sensor", "home-thermometer", "Fühler", { d: ["sensor", "weather"], c: ["temperature"], one: 1 })}${this.ents("Personen", "Ist niemand davon zu Hause, senken Blöcke mit „Nur wenn jemand da ist“ auf Eco ab", "persons", "account", "Person", { d: PERSON })}</div>
    <div class="card"><h2>Temperaturen im ganzen Haus</h2><div class="grid" style="gap:12px">${this.num("Frostschutz", "frost_temp")}${this.num("Betriebsart Abwesend", "away_temp")}</div></div>
    <div class="card"><h2>Nachrichten</h2>${this.pickOne("Fenster- und Türmeldungen gehen an", "notify", notify)}</div>
    <div class="card"><h2>Karte fürs Dashboard</h2><p class="mut" style="margin:0">In deinem Dashboard auf Bearbeiten, dann „Karte hinzufügen“, oben „Nach Karte“ wählen und nach „Raumheizung“ suchen. Es gibt eine Karte mit allen Räumen und eine für einen einzelnen Raum.</p></div>
    <div class="card" style="border-style:dashed"><div class="row sp"><h2 style="margin:0">Kessel oder Wärmepumpe</h2><span class="chip">Kommt bald</span></div><p class="mut" style="margin-bottom:0">Schaltet den Wärmeerzeuger ein, sobald ein Raum Wärme braucht. Für eigene Automationen gibt es dafür schon jetzt den Sensor „Raumheizung Wärmebedarf“.</p></div></div></main>`;
  }

  /* ---------------------------------------------------------------- Zeitplan */
  prof() { const s = this.draft().schedule; return s.profiles.find((p) => p.id === this.pid) || (this.pid = s.active, s.profiles.find((p) => p.id === s.active)); }
  equal(day) { const d = this.prof().days; return DAYS.map((_, i) => i).filter((i) => same(d[i], d[day])); }
  /* Tage, die Änderungen am gewählten Tag mitmachen: anfangs alle gleichen, über die Tagesknöpfe änderbar */
  links() {
    const eq = this.equal(this.sel.day), key = `${this.view.room}|${this.prof().id}|${this.sel.day}`;
    if (this.link?.key !== key) this.link = { key, days: eq };
    return this.link.days.filter((i) => eq.includes(i));
  }
  mark() { this.undo.push(clone(this.draft().schedule)); if (this.undo.length > 50) this.undo.shift(); }
  /* Änderung am gewählten Tag, gilt auch für alle gleichen Tage */
  edit(fn) {
    const link = this.links(); this.mark();
    const days = this.prof().days, day = days[this.sel.day]; fn(day);
    link.forEach((i) => (days[i] = clone(day)));
    this.render();
  }
  blkInner(s) { const w = s.b - s.a; return w < 60 ? "" : `<b>${deg(s.t)}</b>${w >= 150 ? `<br>${LV[s.l]}` : ""}`; }
  trackHtml(c, d) {
    const list = spans(c, this.prof().days[d]);
    return list.map((s, i) => `<button class="blk ${s.l} ${d === this.sel.day && i === this.sel.i ? "on" : ""}" data-a="blk" data-day="${d}" data-i="${i}" style="left:${s.a / 14.4}%;width:calc(${(s.b - s.a) / 14.4}% - 2px);${s.b - s.a < 120 ? "padding-inline:4px" : ""}" title="${hm(s.a)} bis ${hm(s.b)}" aria-label="${DAYLONG[d]} ${hm(s.a)} bis ${hm(s.b)}, ${LV[s.l]} ${deg(s.t)}">${this.blkInner(s)}</button>`).join("") + list.slice(1).map((s, i) => `<span class="hd" data-h="${i + 1}" data-day="${d}" style="left:${s.a / 14.4}%"></span>`).join("");
  }
  schedule() {
    const c = this.draft(), s = c.schedule, p = this.prof(), days = p.days, D = this.sel.day;
    this.sel.i = Math.min(this.sel.i, days[D].length - 1);
    const list = spans(c, days[D]), I = this.sel.i, b = days[D][I], sp = list[I], link = this.links(), pi = s.profiles.indexOf(p), base = `schedule.profiles.${pi}.days.${D}.${I}`, au = `schedule.profiles.${pi}.auto`;
    const week = this.slim
      ? `<div class="row" style="gap:3px;justify-content:space-between;margin-bottom:12px">${DAYS.map((d, i) => `<button class="dot ${i === D ? "on" : ""}" data-a="day" data-i="${i}" aria-label="${DAYLONG[i]}">${d}</button>`).join("")}</div>${list.map((x, i) => `<div style="display:grid;grid-template-columns:46px 1fr;gap:6px;margin-bottom:4px"><span class="s mut">${hm(x.a)}</span><button class="vb ${x.l} ${i === I ? "on" : ""}" style="height:${44 + (x.b - x.a) / 14}px" data-a="blk" data-day="${D}" data-i="${i}"><span>${LV[x.l]}</span><b style="font-size:20px;font-weight:500">${deg(x.t)}</b></button></div>`).join("")}`
      : `<div class="day" style="margin:0"><span></span><div class="mut s" style="position:relative;height:26px">${[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => `<span style="position:absolute;left:${h / 0.24}%;transform:translateX(${h === 0 ? 0 : h === 24 ? -100 : -50}%)">${h}:00</span>`).join("")}</div></div>${DAYS.map((d, i) => `<div class="day"><b style="font-weight:500">${d}</b><div class="track" data-track="${i}">${this.trackHtml(c, i)}</div></div>`).join("")}<div class="mut s" style="margin:10px 0 0 36px">Block ziehen zum Verschieben, Kante ziehen für die Dauer. Welche Tage sich mit ändern, stellst du beim Block ein.</div>`;
    const autoFields = { none: "", calendar: () => `<div class="grid" style="gap:12px">${this.ents("Kalender", "Gilt an jedem Tag mit passendem Termin", `${au}.calendar`, "calendar", "Kalender", { d: ["calendar"], one: 1 })}${this.inp("Wort im Termin (leer = jeder Termin)", `${au}.keyword`)}</div>`, dates: () => `<div class="grid" style="grid-template-columns:1fr 1fr;gap:12px">${this.inp("Vom", `${au}.start`, "date")}${this.inp("Bis einschließlich", `${au}.end`, "date")}</div>`, outdoor: () => `<div class="grid" style="grid-template-columns:1fr 1fr;gap:12px">${this.num("Tagesmittel außen über", `${au}.above`)}${this.num("an so vielen Tagen", `${au}.days`, 1, "", "")}</div>` }[p.auto.type];
    const endFix = I === days[D].length - 1;
    const editor = `<div class="card"><h2>${DAYLONG[D]}, ${LV[b.level]}</h2><div class="grid" style="grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px">
      <label class="f"><span>Von</span><input type="time" step="300" data-c="from" value="${hm(sp.a)}" ${I ? "" : "disabled"}></label><label class="f"><span>Bis</span><input type="${endFix ? "text" : "time"}" step="300" data-c="to" value="${hm(sp.b)}" ${endFix ? "disabled" : ""}></label>
      <label class="f"><span>Stufe</span><select data-c="level">${Object.entries(LV).map(([k, n]) => `<option value="${k}" ${k === b.level ? "selected" : ""}>${n} (${deg(c.temps[k])})</option>`).join("")}</select></label><label class="f"><span>Abweichend (°C)</span><input type="number" step="0.5" min="5" max="30" data-c="temp" value="${b.temp ?? ""}" placeholder="${c.temps[b.level].toLocaleString("de-DE")}"></label></div>
      <div class="row wrap" style="margin-bottom:16px"><button class="btn" data-a="split" ${sp.b - sp.a < 10 ? "disabled" : ""}>${ico("plus", 18)}Block teilen</button><button class="btn red" data-a="rmblk" ${days[D].length < 2 ? "disabled" : ""}>Löschen</button></div>
      <h3>Ganzer Tag gilt auch für</h3><div class="row wrap" style="gap:3px;margin-bottom:14px">${DAYS.map((d, i) => `<button class="dot ${link.includes(i) ? "on" : ""}" style="width:36px;height:36px" data-a="link" data-i="${i}" aria-pressed="${link.includes(i)}" ${i === D ? "disabled" : ""}>${d}</button>`).join("")}</div>
      <h3>Bedingungen</h3>${this.tog("Rechtzeitig vorheizen", `um ${hm(sp.a)} schon warm`, `${base}.preheat`, 1)}${this.tog("Nur wenn jemand da ist", `sonst Eco mit ${deg(c.temps.eco)}`, `${base}.presence`, 1)}${this.tog("Bei Kälte wärmer", "nach Außentemperatur", `${base}.cold.on`, 1)}${b.cold.on ? `<div class="grid" style="grid-template-columns:1fr 1fr;gap:12px;margin-bottom:10px">${this.num("Außen unter", `${base}.cold.below`)}${this.num("Zuschlag", `${base}.cold.add`)}</div>` : ""}${this.tog("Bei Sonne absenken", c.lux_sensor ? "nach Helligkeit" : "braucht einen Helligkeitssensor (Einrichten)", `${base}.sun.on`, 1)}${b.sun.on ? `<div class="grid" style="grid-template-columns:1fr 1fr;gap:12px;margin-bottom:10px">${this.num("Heller als", `${base}.sun.above`, 500, "", "Lux")}${this.num("Absenkung", `${base}.sun.lower`)}</div>` : ""}
      ${c.heaters.length > 1 ? `<h3 style="margin-top:12px">Heizungen in diesem Block</h3><div class="row wrap" style="gap:6px">${c.heaters.map((h) => { const on = !b.heaters || b.heaters.includes(h.entity); return `<button class="chip ${on ? "ok" : ""}" style="min-height:36px" aria-pressed="${on}" data-a="blkheater" data-x="${esc(h.entity)}">${on ? ico("check", 15) : ""}${esc(this.name(h.entity))}</button>`; }).join("")}</div>` : ""}</div>`;
    const exs = s.exceptions.map((x, i) => `<div class="li"><div class="g">${esc(x.name || "Ausnahme")}<div class="mut s">${dmy(x.start)}${x.end !== x.start ? ` bis ${dmy(x.end)}` : ""}, ${x.type === "temp" ? `ganztägig ${deg(x.temp)}` : `wie ${DAYLONG[x.day]}`}</div></div><button class="ib" data-a="exc" data-i="${i}" aria-label="Bearbeiten">${ico("pencil", 18)}</button><button class="ib" data-a="rmexc" data-i="${i}" aria-label="Löschen">${ico("close", 18)}</button></div>`).join("");
    return this.head(`Zeitplan ${c.name}`, "room", this.saveBar()) + `<main><div class="row wrap sp" style="margin-bottom:16px"><div class="row wrap">${s.profiles.map((x) => `<button class="btn ${x === p ? "sel" : ""}" data-a="prof" data-x="${esc(x.id)}">${x.id === s.active ? ico("check", 16) : x.auto.on && x.auto.type !== "none" ? ico("autorenew", 16) : ""}${esc(x.name)}</button>`).join("")}<button class="btn" data-a="addprof">${ico("plus", 18)}Profil</button></div><div class="row wrap"><button class="btn" data-a="undo" ${this.undo.length ? "" : "disabled"}>${ico("undo", 18)}Rückgängig</button>${this.data.rooms.length > 1 ? `<button class="btn" data-a="copyroom">${ico("content-copy", 18)}Aus anderem Raum</button>` : ""}</div></div>
    <div class="sched"><div class="grid"><div class="card">${week}</div>${this.slim ? editor : ""}<div class="grid c2 top"><div class="card"><h2>Profil „${esc(p.name)}“</h2><div class="grid" style="gap:12px">${`<label class="f"><span>Name</span><input data-p="schedule.profiles.${pi}.name" data-t="text" data-d maxlength="60" value="${esc(p.name)}"></label>`}
    ${p.id === s.active ? `<div class="chip ok" style="justify-self:start">${ico("check", 16)}Gilt normalerweise</div>` : `<button class="btn" style="justify-self:start" data-a="active">Als normales Profil verwenden</button>${this.tog("Automatisch einschalten", "Vorrang hat das erste passende Profil", `${au}.on`, 1)}${p.auto.on ? this.pickOne("Wann?", `${au}.type`, { none: "Bitte wählen", calendar: "Termin im Kalender", dates: "Zeitraum", outdoor: "Außentemperatur" }, 1) + (autoFields ? autoFields() : "") : ""}<button class="btn red" style="justify-self:start" data-a="rmprof">Profil löschen</button>`}</div></div>
    <div class="card"><h2>Ausnahmen</h2><div class="mut s">Feiertage oder freie Tage, gelten in jedem Profil</div>${exs}<button class="btn" style="margin-top:10px" data-a="exc" data-i="-1">${ico("plus", 18)}Ausnahme</button></div></div></div>${this.slim ? "" : editor}</div></main>`;
  }

  dragStart(e) {
    const h = e.target.closest("[data-h]"), blk = !h && e.target.closest(".blk");
    if ((!h && !blk) || e.button) return;
    const el = h || blk, d = +el.dataset.day, track = el.closest(".track"), c = this.draft(), days = this.prof().days, orig = clone(days[d]), link = d === this.sel.day ? this.links() : this.equal(d);
    const i = h ? +h.dataset.h : +blk.dataset.i, x0 = e.clientX, width = track.clientWidth;
    let moved = false;
    const move = (ev) => {
      if (!moved && Math.abs(ev.clientX - x0) < 4) return;
      if (!moved) { this.mark(); moved = true; if (d !== this.sel.day || blk) this.sel = { day: d, i }; }
      const day = clone(orig), delta = Math.round((ev.clientX - x0) / width * 1440 / 5) * 5;
      const lim = (v, a, b) => Math.min(b, Math.max(a, v));
      const end = (k) => orig[k]?.start ?? 1440, prev = i ? orig[i - 1].start : 0;
      if (h) day[i].start = lim(orig[i].start + delta, prev + 5, end(i + 1) - 5);
      else if (i && i < orig.length - 1) {
        const s = lim(delta, prev + 5 - orig[i].start, end(i + 2) - 5 - end(i + 1));
        day[i].start += s; day[i + 1].start += s;
      } else if (i) day[i].start = lim(orig[i].start + delta, prev + 5, 1435);
      else if (orig[1]) day[1].start = lim(orig[1].start + delta, 5, end(2) - 5);
      link.forEach((k) => { days[k] = clone(day); this.root.querySelector(`[data-track="${k}"]`).innerHTML = this.trackHtml(c, k); });
    };
    const up = () => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      if (moved) { this.dragged = performance.now(); this.render(); }
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  }

  /* ---------------------------------------------------------------- Dialoge */
  open(html, dialog = {}) { this.dialog = dialog; this.dlg.innerHTML = html; if (!this.dlg.open) this.dlg.showModal(); }
  close() { this.dialog = null; this.dlg.close(); this.dlg.innerHTML = ""; }
  buttons(a, ok = "Übernehmen", extra = "") { return `<div class="row wrap" style="justify-content:flex-end;margin-top:18px">${extra}<button class="btn" data-a="close">Abbrechen</button><button class="btn pri" data-a="${a}">${ok}</button></div>`; }
  ask(title, text, ok, fn) { this.open(`<h2>${esc(title)}</h2><p>${esc(text)}</p>${this.buttons("yes", ok)}`, { fn }); }
  picker(path, o) {
    this.open(`<h2>Auswählen</h2><input id="q" type="search" placeholder="Suchen" aria-label="Suchen"><div id="list" style="margin-top:10px;min-height:240px"></div><div class="row sp" style="margin-top:12px"><label class="row s"><input type="checkbox" class="sw" id="all" data-c="all">Alle anzeigen</label><button class="btn" data-a="close">Schließen</button></div>`, { path, o });
    if (!o.c) this.dlg.querySelector("#all").closest("label").style.visibility = "hidden";
    this.fillPicker(); if (!this.slim) this.dlg.querySelector("#q").focus();
  }
  fillPicker() {
    const { path, o } = this.dialog, q = this.dlg.querySelector("#q").value.toLowerCase(), all = this.dlg.querySelector("#all").checked;
    const obj = this.view.page === "settings" ? this.gd : this.draft(), cur = this.at(path, obj), used = o.h ? cur.map((x) => x.entity) : [cur].flat();
    const list = Object.values(this._hass.states).filter((s) => {
      const dom = s.entity_id.split(".")[0], dc = s.attributes.device_class;
      if (!o.d.includes(dom) || used.includes(s.entity_id)) return false;
      if (dom === "climate" && this._hass.entities?.[s.entity_id]?.platform === "raumheizung") return false;
      if (o.c && !all && ["sensor", "binary_sensor"].includes(dom) && !o.c.includes(dc)) return false;
      return `${s.entity_id} ${s.attributes.friendly_name || ""}`.toLowerCase().includes(q);
    }).sort((a, b) => o.d.indexOf(a.entity_id.split(".")[0]) - o.d.indexOf(b.entity_id.split(".")[0]) || this.name(a.entity_id).localeCompare(this.name(b.entity_id), "de"));
    this.dlg.querySelector("#list").innerHTML = list.slice(0, 80).map((s) => `<button class="pick" data-a="choose" data-x="${esc(s.entity_id)}"><span class="g">${esc(this.name(s.entity_id))}<small>${esc(s.entity_id)}</small></span><span class="mut s">${esc(s.state)} ${esc(s.attributes.unit_of_measurement || "")}</span></button>`).join("") + (list.length > 80 ? `<div class="mut s">${list.length - 80} weitere, bitte suchen</div>` : "") || `<div class="mut">Nichts gefunden.${o.c ? " Mit „Alle anzeigen“ siehst du auch Geräte ohne passenden Typ." : ""}</div>`;
  }
  excDialog() {
    const x = this.dialog.obj;
    this.open(`<h2>Ausnahme</h2><div class="grid" style="gap:12px">${this.inp("Name", "name", "text", 'placeholder="zum Beispiel Heiligabend"')}<div class="grid" style="grid-template-columns:1fr 1fr;gap:12px">${this.inp("Vom", "start", "date")}${this.inp("Bis einschließlich", "end", "date")}</div>${this.pickOne("Was gilt?", "type", { day: "wie ein bestimmter Wochentag", temp: "feste Temperatur" }, 1)}${x.type === "day" ? this.pickOne("Wochentag", "day", Object.fromEntries(DAYLONG.map((d, i) => [i, d]))) : this.num("Temperatur", "temp")}</div>${this.buttons("okexc")}`, this.dialog);
  }

  /* ---------------------------------------------------------------- Eingaben */
  change(e) {
    const el = e.target, { p, t, c } = el.dataset;
    if (c === "all") return this.fillPicker();
    if (c) return this.blockField(c, el);
    if (!p) return;
    const o = this.target(), keys = p.split("."), last = keys.pop();
    const put = (v) => { keys.reduce((x, k) => x[k], o)[last] = v; };
    const inDay = !this.dialog && /^schedule\.profiles\.\d+\.days\./.test(p);
    const val = () => {
      if (t === "bool") return el.checked;
      if (t === "num") return el.value === "" ? null : +el.value;
      if (t === "dur" || t === "unit") {
        const box = el.parentElement, n = box.querySelector(`[data-p="${p}"][data-t="dur"]`), u = box.querySelector(`[data-p="${p}"][data-t="unit"]`);
        return Math.round((+n.value || 0) * +u.value);
      }
      return el.value;
    };
    if (inDay) return this.edit((day) => { const k = p.split(".").slice(5); k.slice(0, -1).reduce((x, y) => x[y], day[this.sel.i])[k.at(-1)] = val(); });
    if (p.startsWith("schedule.") && !this.dialog) this.mark();
    put(val());
    if (p.endsWith(".action")) { const s = this.at(keys.join("."), o); s.value = s.action === "temp" ? 16 : s.action === "lower" ? 2 : null; }
    if ("d" in el.dataset) this.dialog ? this.excDialog() : this.render();
  }
  blockField(c, el) {
    const i = this.sel.i;
    this.edit((day) => {
      const b = day[i], mins = () => { const [h, m] = el.value.split(":").map(Number); return Number.isFinite(h) ? h * 60 + m : null; };
      if (c === "level") { b.level = el.value; b.temp = null; }
      if (c === "temp") b.temp = el.value === "" ? null : Math.min(30, Math.max(5, +el.value));
      if (c === "from" || c === "to") {
        const k = c === "from" ? i : i + 1, v = mins(); if (v == null) return;
        const lo = day[k - 1].start + 5, hi = (day[k + 1]?.start ?? 1440) - 5;
        if (v < lo || v > hi) this.toast(`Möglich ist ${hm(lo)} bis ${hm(hi)}, sonst überdeckt der Block einen anderen`);
        day[k].start = Math.min(hi, Math.max(lo, v));
      }
    });
  }

  async click(e) {
    const el = e.target.closest("[data-a]");
    if (!el || el.disabled) return;
    const { a, x, i, r } = el.dataset, id = this.view.room, c = ["setup", "schedule"].includes(this.view.page) ? this.draft() : null, s = c?.schedule;
    if (a === "blk") { if (performance.now() - (this.dragged || -1e4) < 80) return; this.sel = { day: +el.dataset.day, i: +i }; return this.render(); }
    const on = {
      go: () => this.go(x, r || (x === "room" ? id : null)),
      menu: () => this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true })),
      mode: () => this.call("set_mode", { mode: x }),
      newroom: () => this.areaDialog(),
      emptyroom: () => { this.close(); this.create(); },
      import: () => this.importAreas(),
      refill: () => { const n = this.fill(c, this.areaOf(c).area_id); this.toast(n ? `${plural(n, "Gerät", "Geräte")} ergänzt, bitte prüfen und speichern` : "Nichts Neues im Bereich gefunden"); this.render(); },
      nudge: () => this.nudge(+x),
      ovr: () => { this.pend = null; this.call("override", { room_id: id, action: x, ...(el.dataset.t ? { temp: +el.dataset.t } : {}), ...(el.dataset.m ? { minutes: +el.dataset.m } : {}) }); },
      save: () => this.save(),
      discard: () => { if (this.view.page === "settings") { this.gd = null; return this.go("home"); } const known = this.room(id); delete this.drafts[id]; this.undo = []; this.go(known ? "room" : "home", known ? id : null); },
      close: () => this.close(),
      yes: () => { const f = this.dialog.fn; this.close(); f(); },
      icon: () => { c.icon = "mdi:" + x; this.render(); },
      pick: () => this.picker(x, JSON.parse(el.dataset.o)),
      choose: () => {
        const { path, o } = this.dialog, obj = this.view.page === "settings" ? this.gd : this.draft(), keys = path.split("."), last = keys.pop(), par = keys.reduce((v, k) => v[k], obj);
        if (o.one) par[last] = x; else (par[last] ||= []).push(o.h ? { entity: x, role: "main", compensate: true } : x);
        this.close(); this.render();
      },
      rment: () => { const keys = x.split("."), last = keys.pop(), par = keys.reduce((v, k) => v[k], this.target()); if ("one" in el.dataset) par[last] = null; else par[last].splice(+i, 1); this.render(); },
      rmheater: () => { c.heaters.splice(+i, 1); this.render(); },
      addstep: () => { const st = c[x].steps; st.push({ after: (st.at(-1)?.after || 0) + 300, action: "off", value: null, notify: false }); this.render(); },
      rmstep: () => { c[x].steps.splice(+i, 1); this.render(); },
      warmrule: () => { c[x].ignore_above = el.checked ? 18 : null; this.render(); },
      ownpersons: () => { c.persons = c.persons ? null : []; this.render(); this.root.querySelector("details").open = true; },
      delroom: () => this.ask("Raum löschen?", `„${c.name}“ wird mit Zeitplan gelöscht. Deine Heizungen und Sensoren bleiben erhalten.`, "Löschen", async () => { if (await this.call("delete_room", { room_id: id }, "Raum gelöscht")) { delete this.drafts[id]; this.go("home"); } }),
      day: () => { this.sel = { day: +i, i: 0 }; this.render(); },
      prof: () => { this.pid = x; this.render(); },
      addprof: () => { this.mark(); const n = clone(this.prof()); n.id = uid(); n.name = "Neues Profil"; n.auto = { type: "none", on: false, calendar: null, keyword: "", start: null, end: null, above: 18, days: 3 }; s.profiles.push(n); this.pid = n.id; this.render(); },
      rmprof: () => this.ask("Profil löschen?", `„${this.prof().name}“ wird entfernt.`, "Löschen", () => { this.mark(); s.profiles = s.profiles.filter((q) => q.id !== this.pid); this.pid = s.active; this.render(); }),
      active: () => { this.mark(); s.active = this.pid; this.render(); },
      undo: () => { c.schedule = this.undo.pop(); this.render(); },
      split: () => this.edit((d) => { const b = d[this.sel.i], end = d[this.sel.i + 1]?.start ?? 1440, n = clone(b); n.start = Math.round((b.start + end) / 10) * 5; d.splice(this.sel.i + 1, 0, n); this.sel.i++; }),
      rmblk: () => this.edit((d) => { d.splice(this.sel.i, 1); d[0].start = 0; this.sel.i = Math.max(0, this.sel.i - 1); }),
      link: () => {
        const ds = this.prof().days;
        if (this.links().includes(+i)) this.link.days = this.link.days.filter((k) => k !== +i);
        else {
          if (!same(ds[+i], ds[this.sel.day])) { this.mark(); ds[+i] = clone(ds[this.sel.day]); }
          this.link.days = [...this.links(), +i];
        }
        this.render();
      },
      blkheater: () => this.edit((d) => { const b = d[this.sel.i], all = c.heaters.map((h) => h.entity), cur = (b.heaters || all).filter((h) => all.includes(h)), next = cur.includes(x) ? cur.filter((h) => h !== x) : [...cur, x]; b.heaters = next.length === all.length ? null : next; }),
      exc: () => { this.dialog = { i: +i, obj: +i < 0 ? { id: uid(), name: "", start: iso(new Date()), end: iso(new Date()), type: "day", day: 6, temp: 18 } : clone(s.exceptions[+i]) }; this.excDialog(); },
      okexc: () => { const { obj, i: k } = this.dialog; if (!obj.start) return this.toast("Bitte ein Datum wählen"); if (!obj.end || obj.end < obj.start) obj.end = obj.start; obj.day = +obj.day; this.mark(); if (k < 0) s.exceptions.push(obj); else s.exceptions[k] = obj; s.exceptions.sort((m, n) => m.start.localeCompare(n.start)); this.close(); this.render(); },
      rmexc: () => { this.mark(); s.exceptions.splice(+i, 1); this.render(); },
      copyroom: () => this.open(`<h2>Zeitplan übernehmen aus</h2><p class="mut">Ersetzt alle Profile und Ausnahmen in „${esc(c.name)}“. Die Temperaturen der Stufen bleiben.</p>${this.data.rooms.filter((q) => q.config.id !== id).map((q) => `<button class="pick" data-a="copyfrom" data-x="${esc(q.config.id)}">${ico(q.config.icon)}${esc(q.config.name)}</button>`).join("")}<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-a="close">Abbrechen</button></div>`),
      copyfrom: () => { this.mark(); c.schedule = clone(this.room(x).config.schedule); c.schedule.profiles.forEach((p) => p.days.flat().forEach((b) => (b.heaters = null))); this.pid = c.schedule.active; this.close(); this.render(); },
      vacation: () => { const v = clone(this.data.global.vacation), old = !v.end || new Date(v.end) < new Date(); if (old) { v.start = `${iso(new Date())}T${hm(nowMin())}`; v.end = null; } this.dialog = { obj: v }; this.open(`<h2>Urlaub</h2><div class="grid" style="gap:12px">${this.inp("Beginn", "start", "datetime-local")}${this.inp("Rückkehr", "end", "datetime-local")}${this.num("Temperatur im Urlaub", "temp")}</div><p class="mut s">Ab dem Zeitpunkt der Rückkehr gilt wieder der Zeitplan. Trage sie etwas früher ein, damit es bei der Ankunft warm ist.</p>${this.buttons("okvac", "Speichern", old ? "" : `<button class="btn red" data-a="novac">Urlaub beenden</button>`)}`, this.dialog); },
      okvac: async () => { const v = this.dialog.obj; if (!v.start || !v.end) return this.toast("Bitte Beginn und Rückkehr angeben"); if (await this.call("save_global", { global: { ...this.data.global, vacation: v } }, "Urlaub gespeichert")) this.close(); },
      novac: async () => { if (await this.call("save_global", { global: { ...this.data.global, vacation: { ...this.data.global.vacation, start: null, end: null } } }, "Urlaub beendet")) this.close(); },
    }[a];
    on?.();
  }

  newRoom() {
    return {
      id: "neu" + uid(), area_id: null, name: "", icon: "mdi:sofa", heaters: [], boost_delta: 1, temp_sensors: [], humidity_sensors: [], outdoor_sensor: null, lux_sensor: null, persons: null,
      windows: { entities: [], steps: [{ after: 30, action: "frost", value: null, notify: false }], close_delay: 120, match: "any", ignore_above: null },
      doors: { entities: [], steps: [{ after: 600, action: "eco", value: null, notify: false }], close_delay: 60, match: "any", ignore_above: null },
      temps: { night: 17, eco: 18.5, comfort: 21, warm: 22.5 }, hysteresis: 0.3, min_cycle: 300, adopt_manual: false,
    };
  }
  create(room = this.newRoom()) {
    this.drafts[room.id] = room;
    this.go("setup", room.id);
  }
  nudge(d) {
    const r = this.room(), base = this.pend ?? (r.status.off ? r.config.temps.comfort : Math.round(r.status.target * 2) / 2), id = r.config.id;
    this.pend = Math.min(30, Math.max(5, base + d)); this.render();
    clearTimeout(this.pt);
    this.pt = setTimeout(async () => { await this.call("override", { room_id: id, action: "temp", temp: this.pend }); setTimeout(() => { this.pend = null; this.live(); }, 700); }, 600);
  }
  async save() {
    if (this.view.page === "settings") {
      const cur = this.data.global;
      if (await this.call("save_global", { global: { ...this.gd, mode: cur.mode, vacation: cur.vacation } }, "Gespeichert")) { this.gd = null; this.go("home"); }
      return;
    }
    const id = this.view.room, d = this.draft(), page = this.view.page, fresh = !this.room(id);
    const r = await this.call("save_room", { room: d }, "Gespeichert");
    if (!r) return;
    delete this.drafts[id]; this.undo = []; this.hist = {};
    this.go(page === "setup" && fresh ? "schedule" : "room", r.id, fresh);
  }
}
customElements.get("raumheizung-panel") || customElements.define("raumheizung-panel", RaumheizungPanel);
