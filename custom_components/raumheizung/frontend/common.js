/* Gemeinsame Teile von Panel und Dashboard-Karten */
export const LV = { night: "Nacht", eco: "Eco", comfort: "Komfort", warm: "Warm" };
export const MODES = { schedule: ["Zeitplan", "calendar-clock"], eco: ["Eco", "leaf"], away: ["Abwesend", "home-export-outline"], off: ["Aus", "power"] };
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const ico = (n, s = 22) => `<ha-icon icon="${esc(n.includes(":") ? n : "mdi:" + n)}" style="--mdc-icon-size:${s}px"></ha-icon>`;
export const deg = (v) => (v == null ? "–" : (Math.round(v * 10) / 10).toLocaleString("de-DE") + "°");
export const deg1 = (v) => (v == null ? "–" : v.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "°");
export const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const clone = (v) => JSON.parse(JSON.stringify(v));
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const dmy = (s) => (s ? s.slice(0, 10).split("-").reverse().join(".") : "");
export const clock = (s) => new Date(s).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
export const uid = () => Math.random().toString(16).slice(2, 12);
export const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;


  /* Plan eines Datums mit Ausnahmen, wie im Backend */
export function plan(cfg, date, profileId) {
    let wd = (date.getDay() + 6) % 7;
    const ex = cfg.schedule.exceptions.find((x) => x.start <= iso(date) && iso(date) <= x.end);
    if (ex?.type === "temp") return [{ a: 0, b: 1440, t: ex.temp, l: "fix" }];
    if (ex) wd = ex.day;
    const p = cfg.schedule.profiles.find((x) => x.id === profileId) || cfg.schedule.profiles[0];
    return spans(cfg, p.days[wd]);
  }
export function spans(cfg, day) { return day.map((b, i) => ({ a: b.start, b: day[i + 1]?.start ?? 1440, t: b.temp ?? cfg.temps[b.level], l: b.level })); }
export function bar(r) {
    return `<div class="bar" role="img" aria-label="Zeitplan heute">${plan(r.config, new Date(), r.status.profile).map((s) => `<i class="${s.l}" style="left:${s.a / 14.4}%;width:calc(${(s.b - s.a) / 14.4}% - 2px)" title="${hm(s.a)} bis ${hm(s.b)}: ${deg(s.t)}"></i>`).join("")}<span class="now" style="left:${nowMin() / 14.4}%"></span></div>`;
  }
export function badge(s) {
    if (s.source === "window" || s.source === "door") return ["cool", s.source === "window" ? "window-open-variant" : "door-open", s.reason];
    if (s.heating) return ["hot", "fire", s.source === "preheat" ? "Heizt vor" : "Heizt"];
    if (s.off) return ["", "power", "Aus"];
    if (s.temp == null) return ["warn", "alert", "Keine Temperatur"];
    if (s.temp >= s.target - 0.3) return ["ok", "check", "Warm genug"];
    return ["", "timer-sand", "Wartet"];
  }
export function contacts(r) {
    const part = (all, open, one, many) => !all.length ? "" : open.length ? `${open.length} von ${plural(all.length, one, many)} offen` : `${plural(all.length, one, many)} zu`;
    return [part(r.config.windows.entities, r.status.windows_open, "Fenster", "Fenster"), part(r.config.doors.entities, r.status.doors_open, "Tür", "Türen")].filter(Boolean).join(", ");
  }


/* Ein Abo für alle Karten einer Seite. Liefert eine Funktion zum Abmelden. */
const hub = { subs: new Set(), data: null, conn: null, unsub: null };
export function watch(hass, cb) {
  if (hub.conn !== hass.connection) Object.assign(hub, { conn: hass.connection, data: null, unsub: null });
  hub.subs.add(cb);
  if (hub.data) cb(hub.data);
  if (!hub.unsub) {
    const mine = (hub.unsub = hass.connection.subscribeMessage((d) => { hub.data = d; hub.subs.forEach((f) => f(d)); }, { type: "raumheizung/subscribe" }));
    mine.catch(() => { if (hub.unsub === mine) hub.unsub = null; hub.subs.forEach((f) => f(null)); });
  }
  return () => {
    hub.subs.delete(cb);
    if (!hub.subs.size && hub.unsub) { hub.unsub.then((f) => f()).catch(() => {}); hub.unsub = null; hub.data = null; }
  };
}
export const snapshot = () => hub.data;
export const firstData = (hass) => new Promise((ok) => { let off; const done = (d) => { ok(d); setTimeout(() => off?.()); }; off = watch(hass, done); });
export function go(path, replace) {
  history[replace ? "replaceState" : "pushState"](null, "", path);
  dispatchEvent(new CustomEvent("location-changed", { detail: { replace: !!replace } }));
}
