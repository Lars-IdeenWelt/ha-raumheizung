"""Datenmodell: Standardwerte und Prüfung der gespeicherten Einstellungen.

Alles, was von der Oberfläche oder aus dem Speicher kommt, läuft durch
normalize_room / normalize_global. Danach sind alle Felder vorhanden und gültig.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any
from uuid import uuid4

from .const import ACTIONS, LEVELS, MODES

DAY_MIN = 24 * 60


class ModelError(ValueError):
    """Ungültige Eingabe, Text ist für den Benutzer bestimmt."""


def new_id() -> str:
    return uuid4().hex[:10]


def _num(value: Any, default: float, low: float, high: float, name: str) -> float:
    if value is None or value == "":
        return default
    try:
        num = float(value)
    except (TypeError, ValueError) as err:
        raise ModelError(f"{name}: „{value}“ ist keine Zahl") from err
    if not low <= num <= high:  # fängt auch NaN ab
        raise ModelError(f"{name}: muss zwischen {low:g} und {high:g} liegen")
    return num


def _choice(value: Any, options: tuple, default: str) -> str:
    return value if value in options else default


def _entity(value: Any, domains: tuple[str, ...], name: str) -> str | None:
    if not value:
        return None
    if not isinstance(value, str) or value.split(".")[0] not in domains or "." not in value:
        raise ModelError(f"{name}: „{value}“ passt hier nicht")
    return value


def _entities(values: Any, domains: tuple[str, ...], name: str) -> list[str]:
    found = [_entity(v, domains, name) for v in values or []]
    return list(dict.fromkeys(v for v in found if v))


def _date(value: Any, name: str) -> str | None:
    if not value:
        return None
    try:
        return date.fromisoformat(str(value)).isoformat()
    except ValueError as err:
        raise ModelError(f"{name}: ungültiges Datum") from err


def _local_dt(value: Any, name: str) -> str | None:
    """Ortszeit ohne Zeitzone, z. B. 2027-02-13T08:00."""
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value)).replace(tzinfo=None).isoformat(timespec="minutes")
    except ValueError as err:
        raise ModelError(f"{name}: ungültiger Zeitpunkt") from err


# ---------------------------------------------------------------- Zeitplan


def make_block(start: int, level: str, **extra: Any) -> dict:
    return normalize_block({"start": start, "level": level, **extra})


def normalize_block(raw: dict) -> dict:
    cold = raw.get("cold") or {}
    sun = raw.get("sun") or {}
    heaters = raw.get("heaters")
    temp = raw.get("temp")
    return {
        "start": int(_num(raw.get("start"), 0, 0, DAY_MIN - 1, "Startzeit")),
        "level": _choice(raw.get("level"), LEVELS, "eco"),
        # None = Temperatur der Stufe
        "temp": None if temp in (None, "") else _num(temp, 20, 5, 30, "Temperatur"),
        "preheat": bool(raw.get("preheat", False)),
        "presence": bool(raw.get("presence", False)),
        "cold": {
            "on": bool(cold.get("on", False)),
            "below": _num(cold.get("below"), -5, -40, 25, "Außentemperatur"),
            "add": _num(cold.get("add"), 0.5, 0, 5, "Zuschlag bei Kälte"),
        },
        "sun": {
            "on": bool(sun.get("on", False)),
            "above": _num(sun.get("above"), 20000, 0, 200000, "Helligkeit"),
            "lower": _num(sun.get("lower"), 1, 0, 5, "Absenkung bei Sonne"),
        },
        # None = alle Heizungen
        "heaters": None if heaters is None else [str(h) for h in heaters],
    }


def normalize_day(raw: Any) -> list[dict]:
    """Blöcke eines Tages: sortiert, ohne doppelte Startzeit, ab 0:00 lückenlos."""
    by_start = {b["start"]: b for b in map(normalize_block, raw or [])}
    blocks = [by_start[s] for s in sorted(by_start)]
    if not blocks:
        blocks = [make_block(0, "eco")]
    blocks[0]["start"] = 0
    return blocks


def default_days() -> list[list[dict]]:
    week = [(0, "night"), (360, "comfort"), (510, "eco"), (930, "comfort"), (1350, "night")]
    end = [(0, "night"), (480, "comfort"), (1380, "night")]

    def day(items: list) -> list[dict]:
        return [make_block(s, lv, preheat=lv == "comfort") for s, lv in items]

    return [day(week) for _ in range(5)] + [day(end) for _ in range(2)]


def normalize_profile(raw: dict) -> dict:
    auto = raw.get("auto") or {}
    days = raw.get("days")
    if days is None:
        days = default_days()
    if not isinstance(days, list) or len(days) != 7:
        raise ModelError("Ein Profil braucht genau 7 Tage")
    return {
        "id": str(raw.get("id") or new_id()),
        "name": str(raw.get("name") or "Profil").strip()[:60] or "Profil",
        "days": [normalize_day(d) for d in days],
        "auto": {
            "type": _choice(auto.get("type"), ("none", "calendar", "dates", "outdoor"), "none"),
            "on": bool(auto.get("on", False)),
            "calendar": _entity(auto.get("calendar"), ("calendar",), "Kalender"),
            "keyword": str(auto.get("keyword") or "")[:60],
            "start": _date(auto.get("start"), "Beginn"),
            "end": _date(auto.get("end"), "Ende"),
            "above": _num(auto.get("above"), 18, -20, 40, "Außentemperatur"),
            "days": int(_num(auto.get("days"), 3, 1, 14, "Anzahl Tage")),
        },
    }


def normalize_exception(raw: dict) -> dict:
    start = _date(raw.get("start"), "Ausnahme, Beginn")
    if not start:
        raise ModelError("Eine Ausnahme braucht ein Datum")
    end = _date(raw.get("end"), "Ausnahme, Ende") or start
    if end < start:
        raise ModelError("Ausnahme: Das Ende liegt vor dem Beginn")
    return {
        "id": str(raw.get("id") or new_id()),
        "name": str(raw.get("name") or "").strip()[:60],
        "start": start,
        "end": end,
        "type": _choice(raw.get("type"), ("day", "temp"), "day"),
        "day": int(_num(raw.get("day"), 6, 0, 6, "Wochentag")),
        "temp": _num(raw.get("temp"), 18, 5, 30, "Temperatur"),
    }


# ---------------------------------------------------------------- Fenster und Türen


def normalize_contacts(raw: dict | None, default_steps: list[dict], close_delay: int) -> dict:
    raw = raw or {}
    steps = raw.get("steps")
    out = []
    for step in default_steps if steps is None else steps:
        action = _choice(step.get("action"), ACTIONS, "none")
        value = step.get("value")
        out.append(
            {
                "after": int(_num(step.get("after"), 0, 0, 86400, "Wartezeit")),
                "action": action,
                "value": (
                    _num(value, 2, 0.5, 15, "Absenkung")
                    if action == "lower"
                    else _num(value, 16, 5, 30, "Temperatur")
                    if action == "temp"
                    else None
                ),
                "notify": bool(step.get("notify", False)),
            }
        )
    ignore = raw.get("ignore_above")
    return {
        "entities": _entities(raw.get("entities"), ("binary_sensor", "input_boolean"), "Kontakt"),
        "steps": sorted(out, key=lambda s: s["after"]),
        "close_delay": int(_num(raw.get("close_delay"), close_delay, 0, 7200, "Weiter nach")),
        # any = sobald einer offen ist, all = erst wenn alle offen sind
        "match": _choice(raw.get("match"), ("any", "all"), "any"),
        # Regel ignorieren, wenn es draußen mindestens so warm ist
        "ignore_above": None
        if ignore in (None, "")
        else _num(ignore, 20, -20, 40, "Außentemperatur"),
    }


WINDOW_STEPS = [{"after": 30, "action": "frost"}]
DOOR_STEPS = [{"after": 600, "action": "eco"}]


# ---------------------------------------------------------------- Raum


def normalize_room(raw: dict) -> dict:
    name = str(raw.get("name") or "").strip()[:60]
    if not name:
        raise ModelError("Der Raum braucht einen Namen")
    heaters = []
    for item in raw.get("heaters") or []:
        entity = _entity(
            item.get("entity"), ("climate", "switch", "input_boolean"), "Heizung"
        )
        if entity and entity not in [h["entity"] for h in heaters]:
            heaters.append(
                {
                    "entity": entity,
                    "role": _choice(item.get("role"), ("main", "boost"), "main"),
                    # Eigenen Fühler des Thermostats mit dem Raumfühler abgleichen
                    "compensate": bool(item.get("compensate", True)),
                }
            )
    temps = raw.get("temps") or {}
    schedule = raw.get("schedule") or {}
    profiles = [normalize_profile(p) for p in schedule.get("profiles") or []]
    if not profiles:
        profiles = [normalize_profile({"name": "Normale Woche"})]
    if len({p["id"] for p in profiles}) != len(profiles):
        raise ModelError("Zwei Profile haben dieselbe Kennung")
    active = schedule.get("active")
    if active not in [p["id"] for p in profiles]:
        active = profiles[0]["id"]
    persons = raw.get("persons")
    room = {
        "id": str(raw.get("id") or new_id()),
        "name": name,
        "icon": str(raw.get("icon") or "mdi:sofa")[:60],
        # Bereich in Home Assistant, aus dem der Raum übernommen wurde
        "area_id": str(raw["area_id"]) if raw.get("area_id") else None,
        "heaters": heaters,
        "boost_delta": _num(raw.get("boost_delta"), 1, 0.2, 5, "Abweichung"),
        "temp_sensors": _entities(raw.get("temp_sensors"), ("sensor",), "Temperaturfühler"),
        "humidity_sensors": _entities(raw.get("humidity_sensors"), ("sensor",), "Feuchtefühler"),
        "outdoor_sensor": _entity(
            raw.get("outdoor_sensor"), ("sensor", "weather"), "Außentemperatur"
        ),
        "lux_sensor": _entity(raw.get("lux_sensor"), ("sensor",), "Helligkeit"),
        # None = Personen aus den allgemeinen Einstellungen
        "persons": None
        if persons is None
        else _entities(persons, ("person", "device_tracker", "input_boolean", "binary_sensor"), "Person"),
        "windows": normalize_contacts(raw.get("windows"), WINDOW_STEPS, 120),
        "doors": normalize_contacts(raw.get("doors"), DOOR_STEPS, 60),
        "temps": {
            "night": _num(temps.get("night"), 17, 5, 30, "Nacht"),
            "eco": _num(temps.get("eco"), 18.5, 5, 30, "Eco"),
            "comfort": _num(temps.get("comfort"), 21, 5, 30, "Komfort"),
            "warm": _num(temps.get("warm"), 22.5, 5, 30, "Warm"),
        },
        "hysteresis": _num(raw.get("hysteresis"), 0.3, 0.1, 2, "Schaltabstand"),
        "min_cycle": int(_num(raw.get("min_cycle"), 300, 0, 3600, "Mindestlaufzeit")),
        "adopt_manual": bool(raw.get("adopt_manual", False)),
        "schedule": {
            "active": active,
            "profiles": profiles,
            "exceptions": sorted(
                (normalize_exception(e) for e in schedule.get("exceptions") or []),
                key=lambda e: e["start"],
            ),
        },
    }
    return room


def normalize_global(raw: dict | None) -> dict:
    raw = raw or {}
    vacation = raw.get("vacation") or {}
    start = _local_dt(vacation.get("start"), "Urlaub, Beginn")
    end = _local_dt(vacation.get("end"), "Urlaub, Ende")
    if start and end and end <= start:
        raise ModelError("Urlaub: Das Ende liegt vor dem Beginn")
    notify = raw.get("notify")
    if notify and (not isinstance(notify, str) or not notify.startswith("notify.")):
        raise ModelError("Benachrichtigung: ungültiger Empfänger")
    return {
        "mode": _choice(raw.get("mode"), MODES, "schedule"),
        "outdoor_sensor": _entity(
            raw.get("outdoor_sensor"), ("sensor", "weather"), "Außentemperatur"
        ),
        "persons": _entities(
            raw.get("persons"), ("person", "device_tracker", "input_boolean", "binary_sensor"), "Person"
        ),
        "frost_temp": _num(raw.get("frost_temp"), 7, 5, 15, "Frostschutz"),
        "away_temp": _num(raw.get("away_temp"), 17, 5, 30, "Abwesend"),
        "vacation": {
            "start": start,
            "end": end,
            "temp": _num(vacation.get("temp"), 16, 5, 30, "Urlaub"),
        },
        "notify": notify or None,
    }
