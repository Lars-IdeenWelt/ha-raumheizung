/* Dashboard-Karten der Integration Raumheizung */
import { MODES, esc, ico, deg1, bar, badge, contacts, watch, firstData, snapshot, go } from "./common.js?v=0.3.1";

const CSS = `
:host{--n:#3b6fb6;--e:#1f8a70;--k:#e8833a;--w:#c8372d;--mut:var(--secondary-text-color,#666);--card:var(--card-background-color,#fff);--pri:var(--primary-color,#0288c4);display:block;height:100%}
*{box-sizing:border-box;min-width:0}ha-card{container-type:inline-size;padding:16px;height:100%;color:var(--primary-text-color);font-size:15px;line-height:1.45}
.row{display:flex;align-items:center;gap:10px}.sp{justify-content:space-between}.wrap{flex-wrap:wrap}.mut{color:var(--mut)}.s{font-size:13px}
button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;text-align:inherit}button:focus-visible{outline:2px solid var(--pri);outline-offset:2px;border-radius:8px}
.open{display:block;width:100%}.name{font-size:17px;font-weight:500;overflow-wrap:anywhere}.big{font-size:38px;line-height:1}
.chip{display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:14px;background:color-mix(in srgb,var(--mut) 13%,var(--card));font-size:13px}.open .chip{white-space:nowrap;flex:none}
.hot{background:color-mix(in srgb,var(--k) 24%,var(--card))}.cool{background:color-mix(in srgb,var(--n) 20%,var(--card))}.ok{background:color-mix(in srgb,var(--e) 17%,var(--card))}.warn{background:color-mix(in srgb,#d9a400 24%,var(--card))}
.line{border-top:1px solid var(--divider-color,#ddd);margin-top:14px;padding-top:12px}.rn{overflow-wrap:anywhere}.rb{width:44px;height:44px;border-radius:50%;border:1px solid var(--divider-color,#ddd);display:grid;place-items:center;flex:none}
.bar{height:12px;position:relative}.bar i{position:absolute;top:0;bottom:0;border-radius:3px}.now{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--primary-text-color)}
.night{background:var(--n)}.eco{background:var(--e)}.comfort{background:var(--k)}.warm{background:var(--w)}.fix{background:#6b5b95}
.mode{display:inline-flex;align-items:center;gap:7px;min-height:44px;padding:0 14px;border-radius:22px;border:1px solid var(--divider-color,#ddd);font-size:14px;font-weight:500}.sel{border-color:var(--pri);background:color-mix(in srgb,var(--pri) 16%,var(--card))}
@container (max-width:400px){.mode{padding:0 12px}.mode ha-icon{display:none}}
@container (max-width:300px){.line>.sp,.open>.sp{flex-wrap:wrap}.line>.sp>.row:first-child{flex-basis:100%!important}.mode{padding:0 9px;font-size:13px}}`;

class Base extends HTMLElement {
  constructor() {
    super();
    this.pend = {}; this.wait = {};
    this.attachShadow({ mode: "open" }).innerHTML = `<style>${CSS}</style><ha-card></ha-card>`;
    this.box = this.shadowRoot.querySelector("ha-card");
    this.box.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (b) this.act(b.dataset); });
  }
  setConfig(c) { this.config = c; this.draw(); }
  set hass(h) {
    const fresh = this._hass?.connection !== h.connection;
    this._hass = h;
    if (fresh) { this.off?.(); this.off = null; this.join(); }
  }
  connectedCallback() { this.join(); this.timer = setInterval(() => this.draw(), 60000); }
  disconnectedCallback() { this.off?.(); this.off = null; clearInterval(this.timer); }
  join() { if (this._hass && this.isConnected && !this.off) this.off = watch(this._hass, (d) => { this.data = d; this.lost = !d; this.draw(); }); }
  draw() {
    if (!this.config) return;
    const key = this.shadowRoot.activeElement && JSON.stringify(this.shadowRoot.activeElement.dataset);
    const html = this.data ? this.html() : `<span class="mut">${this.lost ? "Raumheizung ist nicht erreichbar" : "Lädt …"}</span>`;
    if (html === this.last) return;
    this.box.innerHTML = this.last = html;
    if (key) [...this.box.querySelectorAll("button")].find((b) => JSON.stringify(b.dataset) === key)?.focus({ preventScroll: true });
  }
  send(type, data) {
    return this._hass.connection.sendMessagePromise({ type: `raumheizung/${type}`, ...data }).catch((e) =>
      this.dispatchEvent(new CustomEvent("hass-notification", { bubbles: true, composed: true, detail: { message: e.message || "Das hat nicht geklappt" } })));
  }
  /* Soll in 0,5-Schritten; mehrere schnelle Klicks werden zusammengefasst */
  want(r) { return this.pend[r.config.id] ?? r.status.target; }
  nudge(r, d) {
    const id = r.config.id, base = this.pend[id] ?? (r.status.off ? r.config.temps.comfort : Math.round(r.status.target * 2) / 2);
    this.pend[id] = Math.min(30, Math.max(5, base + d)); this.draw();
    clearTimeout(this.wait[id]);
    this.wait[id] = setTimeout(async () => {
      await this.send("override", { room_id: id, action: "temp", temp: this.pend[id] });
      this.wait[id] = setTimeout(() => { delete this.pend[id]; this.draw(); }, 700);
    }, 600);
  }
  stepper(r) {
    const n = esc(r.config.name), id = esc(r.config.id), off = r.status.off && this.pend[r.config.id] == null;
    return `<span class="row" style="gap:6px;flex:none"><button class="rb" data-a="nudge" data-r="${id}" data-x="-0.5" aria-label="${n} 0,5 Grad kälter">${ico("minus", 20)}</button><span style="text-align:center;width:50px"><span class="mut s" style="display:block">Soll</span><b style="font-weight:500">${off ? "Aus" : deg1(this.want(r))}</b></span><button class="rb" data-a="nudge" data-r="${id}" data-x="0.5" aria-label="${n} 0,5 Grad wärmer">${ico("plus", 20)}</button></span>`;
  }
  act({ a, x, r: id }) {
    if (a === "mode") return this.send("set_mode", { mode: x });
    const r = this.data?.rooms.find((q) => q.config.id === id); if (!r) return;
    if (a === "open") go(`/raumheizung/room/${id}`);
    if (a === "clear") this.send("override", { room_id: id, action: "clear" });
    if (a === "nudge") this.nudge(r, +x);
  }
  getCardSize() { return 4; }
}

class RoomCard extends Base {
  static getStubConfig() { return { room: snapshot()?.rooms[0]?.config.id || "" }; }
  static async getConfigElement() { return document.createElement("raumheizung-room-card-editor"); }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }
  room() { return this.data?.rooms.find((r) => r.config.id === this.config.room); }
  html() {
    const r = this.room();
    if (!r) return `<span class="mut">${this.config.room ? "Diesen Raum gibt es nicht mehr." : "Bitte in den Karteneinstellungen einen Raum wählen."}</span>`;
    const s = r.status, b = badge(s), con = contacts(r), id = esc(r.config.id);
    return `<button class="open" data-a="open" data-r="${id}"><span class="row sp"><span class="row name">${ico(r.config.icon)}${esc(r.config.name)}</span><span class="chip ${b[0]}">${ico(b[1], 16)}${esc(b[2])}</span></span></button>
    <div class="row sp" style="margin:14px 0"><button data-a="open" data-r="${id}" aria-label="${esc(r.config.name)} öffnen"><span class="big">${deg1(s.temp)}</span><span class="mut s" style="display:block;margin-top:4px">${s.humidity == null ? "Raum" : `${Math.round(s.humidity)} % Feuchte`}</span></button>
    ${this.stepper(r)}</div>
    ${bar(r)}<div class="row sp wrap mut s" style="margin-top:10px;gap:4px 10px"><span>${esc(s.reason)}</span><span>${con}</span></div>
    ${s.manual ? `<button class="chip" style="margin-top:10px;min-height:36px" data-a="clear" data-r="${id}">${ico("calendar-clock", 16)}Zurück zum Zeitplan</button>` : ""}
    ${[...(s.mold ? ["Schimmelgefahr, bitte lüften"] : []), ...s.warnings].map((w) => `<div class="chip warn" style="margin-top:10px">${ico("alert", 16)}${esc(w)}</div>`).join("")}`;
  }
}

/* Karteneditor: nur die Raumauswahl */
class RoomCardEditor extends HTMLElement {
  setConfig(c) { this.config = c; this.draw(); }
  set hass(h) { if (!this._hass) { this._hass = h; firstData(h).then((d) => { this.rooms = d?.rooms || []; this.draw(); }); } }
  draw() {
    if (!this.rooms || !this.config) return;
    this.innerHTML = `<label style="display:block">Raum<select style="display:block;width:100%;height:44px;margin-top:6px;font:inherit;color:inherit;background:var(--card-background-color)"><option value="">Bitte wählen</option>${this.rooms.map((r) => `<option value="${esc(r.config.id)}" ${r.config.id === this.config.room ? "selected" : ""}>${esc(r.config.name)}</option>`).join("")}</select></label>`;
    this.querySelector("select").onchange = (e) => this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: { ...this.config, room: e.target.value } } }));
  }
}

/* Eine Karte für alles: Betriebsart und alle Räume. Neue Räume erscheinen von selbst. */
class HeatingCard extends Base {
  static getStubConfig() { return {}; }
  static getConfigElement() { return document.createElement("raumheizung-card-editor"); }
  getGridOptions() { return { columns: 12, min_columns: 9, rows: "auto" }; }
  getCardSize() { return 3 + (this.data?.rooms.length || 3); }
  html() {
    const { rooms: all, global: g, outdoor } = this.data, hide = this.config.hide || [], rooms = all.filter((r) => !hide.includes(r.config.id));
    const open = rooms.reduce((n, r) => n + r.status.windows_open.length, 0), heat = rooms.filter((r) => r.status.heating).length;
    const facts = [outdoor == null ? "" : `Außen ${deg1(outdoor)}`, `${heat} von ${rooms.length} heizen`, open ? `${open} Fenster offen` : ""].filter(Boolean).join(", ");
    return `<div class="row sp wrap" style="gap:4px 12px"><span class="name">${esc(this.config.title || "Raumheizung")}</span><span class="mut s">${facts}</span></div>
    ${this.config.modes === false ? "" : `<div class="row wrap" style="gap:6px;margin-top:12px">${Object.entries(MODES).map(([k, m]) => `<button class="mode ${g.mode === k ? "sel" : ""}" aria-pressed="${g.mode === k}" data-a="mode" data-x="${k}">${ico(m[1], 18)}${m[0]}</button>`).join("")}</div>`}
    ${rooms.map((r) => {
      const s = r.status, b = badge(s), id = esc(r.config.id), warn = [...(s.mold ? ["Schimmelgefahr, bitte lüften"] : []), ...s.warnings];
      return `<div class="line"><div class="row sp"><button class="row" style="flex:1" data-a="open" data-r="${id}">${ico(r.config.icon, 24)}<span><span class="rn">${esc(r.config.name)}</span><span style="display:block"><b style="font-size:19px;font-weight:500">${deg1(s.temp)}</b>${s.humidity == null ? "" : `<span class="mut s"> ${Math.round(s.humidity)} %</span>`}</span></span></button>${this.stepper(r)}</div>
      <div class="row wrap" style="gap:6px;margin:8px 0"><span class="chip ${b[0]}">${ico(b[1], 15)}${esc(b[2])}</span>${s.doors_open.length && s.source !== "door" ? `<span class="chip">${ico("door-open", 15)}Tür offen</span>` : ""}${s.manual ? `<button class="chip" data-a="clear" data-r="${id}" aria-label="${esc(r.config.name)} zurück zum Zeitplan">${ico("hand-back-right", 15)}Von Hand${ico("close", 15)}</button>` : ""}${warn.map((w) => `<span class="chip warn">${ico("alert", 15)}${esc(w)}</span>`).join("")}</div>${bar(r)}</div>`;
    }).join("") || `<p class="mut">Noch keine Räume. Unter „Raumheizung“ im Menü kannst du sie übernehmen.</p>`}`;
  }
}

class HeatingCardEditor extends HTMLElement {
  setConfig(c) { this.config = c; this.draw(); }
  set hass(h) { if (!this._hass) { this._hass = h; firstData(h).then((d) => { this.rooms = d?.rooms || []; this.draw(); }); } }
  draw() {
    if (!this.rooms || !this.config) return;
    const hide = this.config.hide || [], line = (attr, text, on) => `<label style="display:flex;align-items:center;gap:10px;min-height:44px"><input type="checkbox" ${attr} ${on ? "checked" : ""} style="width:20px;height:20px">${text}</label>`;
    this.innerHTML = `<label style="display:block;margin-bottom:12px">Titel<input id="title" value="${esc(this.config.title || "")}" placeholder="Raumheizung" style="display:block;box-sizing:border-box;width:100%;height:44px;margin-top:6px;padding:0 10px;font:inherit;color:inherit;background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px"></label>${line('id="modes"', "Betriebsart anzeigen", this.config.modes !== false)}<div style="margin-top:10px;font-weight:500">Räume</div>${this.rooms.map((r) => line(`data-room="${esc(r.config.id)}"`, esc(r.config.name), !hide.includes(r.config.id))).join("")}`;
    this.onchange = (e) => {
      e.stopPropagation();
      const c = { ...this.config }, title = this.querySelector("#title").value.trim(), off = [...this.querySelectorAll("[data-room]:not(:checked)")].map((x) => x.dataset.room);
      delete c.title; delete c.modes; delete c.hide;
      if (title) c.title = title;
      if (!this.querySelector("#modes").checked) c.modes = false;
      if (off.length) c.hide = off;
      this.config = c;
      this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: c } }));
    };
  }
}

const define = (n, c) => customElements.get(n) || customElements.define(n, c);
define("raumheizung-room-card", RoomCard);
define("raumheizung-room-card-editor", RoomCardEditor);
define("raumheizung-card", HeatingCard);
define("raumheizung-card-editor", HeatingCardEditor);
window.customCards = window.customCards || [];
for (const c of [
  { type: "raumheizung-card", name: "Raumheizung", description: "Alle Räume mit Temperatur, Zeitplan und Betriebsart", preview: true },
  { type: "raumheizung-room-card", name: "Raumheizung Einzelraum", description: "Ein einzelner Raum mit Temperatur, Zeitplan und Kontakten", preview: true },
]) if (!window.customCards.some((x) => x.type === c.type)) window.customCards.push(c);
