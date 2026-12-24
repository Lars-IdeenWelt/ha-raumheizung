"""Reine Logik ohne Home Assistant: Welche Temperatur gilt wann und warum?

Vorrang: Frostschutz, Fenster/Tür, Handbedienung, Urlaub/Betriebsart,
Ausnahme, Zeitplan.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta, tzinfo
import math

from .const import LEVEL_NAMES

MAX_PREHEAT = timedelta(hours=4)


@dataclass
class Context:
    """Alles, was die Entscheidung von außen braucht."""

    now: datetime  # UTC
    tz: tzinfo
    room_temp: float | None = None
    outdoor: float | None = None
    lux: float | None = None
    someone_home: bool | None = None  # None = keine Personen eingerichtet
    window_open: float | None = None  # Sekunden seit dem Öffnen, None = zu
    door_open: float | None = None
    override: dict | None = None  # {"temp": float|None, "off": bool, "until": datetime|None}
    heat_rate: float = 1.0  # Grad pro Stunde
    # (Profil, Tag) -> gilt der automatische Wechsel?
    profile_match: Callable[[dict, date], bool] = lambda profile, day: False


@dataclass
class Decision:
    temp: float
    source: str  # frost, window, door, manual, vacation, mode, exception, schedule, preheat
    reason: str
    off: bool = False
    level: str | None = None
    heaters: list[str] | None = None
    until: datetime | None = None
    recheck: datetime | None = None
    notes: list[str] = field(default_factory=list)


@dataclass
class Span:
    """Ein Zeitplanblock an einem konkreten Tag."""

    start: datetime  # UTC
    end: datetime
    block: dict | None
    temp: float
    source: str
    label: str
    level: str | None = None


def to_utc(day: date, minute: int, tz: tzinfo) -> datetime:
    """Ortszeit in UTC. minute 1440 ist Mitternacht des Folgetags."""
    if minute >= 1440:
        day, minute = day + timedelta(days=1), minute - 1440
    return datetime.combine(day, time(minute // 60, minute % 60), tz).astimezone(UTC)


def local_to_utc(value: str, tz: tzinfo) -> datetime:
    return datetime.fromisoformat(value).replace(tzinfo=tz).astimezone(UTC)


def active_profile(room: dict, day: date, ctx: Context) -> dict:
    schedule = room["schedule"]
    for profile in schedule["profiles"]:
        auto = profile["auto"]
        if not auto["on"] or auto["type"] == "none":
            continue
        if auto["type"] == "dates":
            if auto["start"] and auto["end"] and auto["start"] <= day.isoformat() <= auto["end"]:
                return profile
        elif ctx.profile_match(profile, day):
            return profile
    return next(p for p in schedule["profiles"] if p["id"] == schedule["active"])


def day_spans(room: dict, day: date, ctx: Context) -> list[Span]:
    """Alle Abschnitte eines Tages inklusive Ausnahmen."""
    weekday, source, label = day.weekday(), "schedule", ""
    for exc in room["schedule"]["exceptions"]:
        if exc["start"] <= day.isoformat() <= exc["end"]:
            label = exc["name"] or "Ausnahme"
            if exc["type"] == "temp":
                return [
                    Span(to_utc(day, 0, ctx.tz), to_utc(day, 1440, ctx.tz), None, exc["temp"], "exception", label)
                ]
            weekday, source = exc["day"], "exception"
            break
    blocks = active_profile(room, day, ctx)["days"][weekday]
    edges = [to_utc(day, minute, ctx.tz) for minute in (*(b["start"] for b in blocks), 1440)]
    # Zeitumstellung im Frühjahr: Startzeiten in der übersprungenen Stunde
    # dürfen nicht hinter dem folgenden Block liegen
    for i in range(len(edges) - 2, -1, -1):
        edges[i] = min(edges[i], edges[i + 1])
    spans = []
    for i, block in enumerate(blocks):
        temp = block["temp"] if block["temp"] is not None else room["temps"][block["level"]]
        spans.append(
            Span(
                edges[i],
                edges[i + 1],
                block,
                temp,
                source,
                label,
                block["level"],
            )
        )
    return [s for s in spans if s.end > s.start]


def span_at(room: dict, when: datetime, ctx: Context) -> Span:
    spans = day_spans(room, when.astimezone(ctx.tz).date(), ctx)
    return next((s for s in spans if s.start <= when < s.end), spans[-1])


def adjusted(room: dict, span: Span, ctx: Context, notes: list[str]) -> float:
    """Temperatur eines Blocks nach Anwesenheit, Kälte und Sonne."""
    block, temp = span.block, span.temp
    if block is None:
        return temp
    if block["presence"] and ctx.someone_home is False:
        eco = room["temps"]["eco"]
        if eco < temp:
            notes.append("niemand zu Hause")
            return eco
    if block["cold"]["on"] and ctx.outdoor is not None and ctx.outdoor < block["cold"]["below"]:
        temp += block["cold"]["add"]
        notes.append(f"{fmt(block['cold']['add'])}° mehr wegen Kälte")
    if block["sun"]["on"] and ctx.lux is not None and ctx.lux > block["sun"]["above"]:
        temp -= block["sun"]["lower"]
        notes.append(f"{fmt(block['sun']['lower'])}° weniger wegen Sonne")
    return temp


def fmt(value: float) -> str:
    return f"{value:.1f}".rstrip("0").rstrip(".").replace(".", ",")


def contact_step(rule: dict, open_for: float | None, ctx: Context) -> tuple[dict | None, float | None]:
    """(geltender Schritt, Sekunden bis zum nächsten Schritt)."""
    if open_for is None:
        return None, None
    if rule["ignore_above"] is not None and ctx.outdoor is not None and ctx.outdoor >= rule["ignore_above"]:
        return None, None
    current, upcoming = None, None
    for step in rule["steps"]:
        if step["after"] <= open_for:
            current = step
        else:
            upcoming = step["after"] - open_for
            break
    return current, upcoming


def _schedule(room: dict, ctx: Context) -> Decision:
    span = span_at(room, ctx.now, ctx)
    notes: list[str] = []
    temp = adjusted(room, span, ctx, notes)
    nxt = span_at(room, span.end, ctx)
    if (
        nxt.block
        and nxt.block["preheat"]
        and ctx.room_temp is not None
        and not (nxt.block["presence"] and ctx.someone_home is False)
    ):
        ahead: list[str] = []
        next_temp = adjusted(room, nxt, ctx, ahead)
        missing = next_temp - ctx.room_temp
        if next_temp > temp and missing > 0:
            lead = min(timedelta(hours=missing / max(ctx.heat_rate, 0.1)), MAX_PREHEAT)
            if ctx.now >= span.end - lead:
                clock = span.end.astimezone(ctx.tz).strftime("%H:%M")
                return Decision(
                    next_temp, "preheat", f"Heizt vor für {clock} Uhr",
                    level=nxt.level, heaters=nxt.block["heaters"], until=span.end, notes=ahead,
                )
    title = LEVEL_NAMES.get(span.level, "") if span.level else ""
    if span.source == "exception":
        reason = f"Ausnahme „{span.label}“" + (f": {title}" if title else "")
    else:
        reason = f"Zeitplan: {title}"
    return Decision(
        temp, span.source, reason, level=span.level,
        heaters=span.block["heaters"] if span.block else None, until=span.end, notes=notes,
    )


def base_decision(room: dict, glob: dict, ctx: Context) -> Decision:
    """Entscheidung ohne Fenster, Türen und Frostschutz."""
    ovr = ctx.override
    if ovr and (ovr["until"] is None or ctx.now < ovr["until"]):
        if ovr["off"]:
            return Decision(glob["frost_temp"], "manual", "Von Hand ausgeschaltet", off=True, until=ovr["until"])
        return Decision(ovr["temp"], "manual", "Von Hand eingestellt", until=ovr["until"])
    vac = glob["vacation"]
    if vac["start"] and vac["end"] and glob["mode"] != "off":
        start, end = local_to_utc(vac["start"], ctx.tz), local_to_utc(vac["end"], ctx.tz)
        if start <= ctx.now < end:
            return Decision(vac["temp"], "vacation", "Urlaub", until=end)
    if glob["mode"] == "off":
        return Decision(glob["frost_temp"], "mode", "Heizung ist ausgeschaltet", off=True)
    if glob["mode"] == "away":
        return Decision(glob["away_temp"], "mode", "Betriebsart Abwesend")
    if glob["mode"] == "eco":
        return Decision(room["temps"]["eco"], "mode", "Betriebsart Eco", level="eco")
    return _schedule(room, ctx)


def decide(room: dict, glob: dict, ctx: Context) -> Decision:
    result = base_decision(room, glob, ctx)
    frost = glob["frost_temp"]
    waits = [result.until] if result.until else []

    for key, open_for, text in (
        ("windows", ctx.window_open, "Fenster offen"),
        ("doors", ctx.door_open, "Tür offen"),
    ):
        step, wait = contact_step(room[key], open_for, ctx)
        if wait is not None:
            waits.append(ctx.now + timedelta(seconds=wait))
        if step is None or step["action"] == "none" or result.off:
            continue
        action = step["action"]
        temp = {
            "eco": room["temps"]["eco"],
            "frost": frost,
            "off": frost,
            "temp": step["value"],
            "lower": result.temp - (step["value"] or 0),
        }[action]
        # Ein offenes Fenster darf nie dazu führen, dass mehr geheizt wird
        if action == "off" or temp < result.temp:
            result = Decision(
                min(temp, result.temp), key[:-1], text, off=action == "off",
                heaters=result.heaters, until=result.until,
            )

    # Frostschutz geht allem vor
    if result.temp < frost:
        result.temp = frost
    if ctx.room_temp is not None and ctx.room_temp < frost and (result.off or result.heaters is not None):
        result = Decision(frost, "frost", "Frostschutz", until=result.until)
    result.temp = round(result.temp, 2)
    result.recheck = min(waits) if waits else None
    return result


# ---------------------------------------------------------------- Schimmel


def wall_humidity(temp: float, humidity: float, outdoor: float) -> float:
    """Geschätzte Luftfeuchte an der kältesten Wandstelle in Prozent.

    Rechnet mit Temperaturfaktor 0,7 (Mindestwert nach DIN 4108-2).
    """
    wall = outdoor + 0.7 * (temp - outdoor) if outdoor < temp else temp

    def saturation(t: float) -> float:
        return 6.112 * math.exp(17.62 * t / (243.12 + t))

    return min(100.0, humidity * saturation(temp) / saturation(wall))
