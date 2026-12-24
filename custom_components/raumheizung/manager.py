"""Verwaltet Einstellungen, Räume und alles, was mehrere Räume gemeinsam nutzen."""

from __future__ import annotations

from datetime import date, datetime, timedelta
import logging
from typing import Any

from homeassistant.components import persistent_notification
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import DOMAIN, MODES, SIGNAL_UPDATE, STORAGE_KEY, STORAGE_VERSION
from .model import ModelError, normalize_global, normalize_room
from .room import RoomController, number

_LOGGER = logging.getLogger(__name__)


class Manager:
    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.glob: dict = normalize_global(None)
        self.rooms: dict[str, RoomController] = {}
        self._outdoor_days: dict[str, list[float]] = {}  # Tag -> [Summe, Anzahl]
        self._events: dict[str, list[tuple[date, date, str]]] = {}
        self._unsub: list[CALLBACK_TYPE] = []

    # ------------------------------------------------------------ Laden und Speichern

    async def async_load(self) -> None:
        data = await self.store.async_load() or {}
        self.glob = normalize_global(data.get("global"))
        self._outdoor_days = data.get("outdoor_days", {})
        runtime = data.get("runtime", {})
        for raw in data.get("rooms", []):
            try:
                config = normalize_room(raw)
            except ModelError as err:
                _LOGGER.error("Raum %s wird übersprungen: %s", raw.get("name"), err)
                continue
            self.rooms[config["id"]] = RoomController(
                self.hass, self, config, runtime.get(config["id"], {})
            )

    async def async_start(self) -> None:
        await self._refresh_calendars()
        for room in self.rooms.values():
            room.start()
            room.refresh()
        self._unsub += [
            async_track_time_interval(self.hass, self._sample, timedelta(minutes=5)),
            async_track_time_interval(self.hass, self._refresh_calendars, timedelta(minutes=15)),
        ]

    async def async_stop(self) -> None:
        for unsub in self._unsub:
            unsub()
        for room in self.rooms.values():
            room.shutdown()
        await self.store.async_save(self._data())

    def _data(self) -> dict:
        return {
            "global": self.glob,
            "rooms": [r.config for r in self.rooms.values()],
            "runtime": {r.id: r.runtime() for r in self.rooms.values()},
            "outdoor_days": self._outdoor_days,
        }

    @callback
    def save_later(self) -> None:
        self.store.async_delay_save(self._data, 5)

    async def async_save_room(self, raw: dict) -> str:
        config = normalize_room(raw)
        room = self.rooms.get(config["id"])
        if room and room.config["name"] == config["name"]:
            room.reconfigure(config)
            await self.store.async_save(self._data())
            await self._refresh_calendars()
            return config["id"]
        runtime = room.runtime() if room else {}
        if room:
            room.shutdown()
        self.rooms[config["id"]] = RoomController(self.hass, self, config, runtime)
        # Neue oder umbenannte Räume brauchen neue Entitäten. Beim Entladen wird gespeichert.
        await self.hass.config_entries.async_reload(self.entry.entry_id)
        return config["id"]

    async def async_delete_room(self, room_id: str) -> None:
        room = self.rooms.pop(room_id)
        room.shutdown()
        registry = dr.async_get(self.hass)
        for device in dr.async_entries_for_config_entry(registry, self.entry.entry_id):
            if (DOMAIN, room_id) in device.identifiers:
                registry.async_remove_device(device.id)
        await self.hass.config_entries.async_reload(self.entry.entry_id)

    async def async_save_global(self, raw: dict) -> None:
        self.glob = normalize_global(raw)
        for room in self.rooms.values():
            room.reconfigure(room.config)
        await self.store.async_save(self._data())
        self.updated(None)

    @callback
    def set_mode(self, mode: str) -> None:
        if mode not in MODES:
            raise ModelError("Unbekannte Betriebsart")
        self.glob = {**self.glob, "mode": mode}
        self.save_later()
        for room in self.rooms.values():
            room.refresh()
        self.updated(None)

    # ------------------------------------------------------------ Gemeinsames

    @callback
    def updated(self, room_id: str | None) -> None:
        async_dispatcher_send(self.hass, SIGNAL_UPDATE, room_id)

    @callback
    def climate_entity(self, room_id: str) -> str | None:
        return er.async_get(self.hass).async_get_entity_id("climate", DOMAIN, room_id)

    @property
    def heat_demand(self) -> bool:
        return any(r.heating for r in self.rooms.values())

    @callback
    def _sample(self, _now: datetime) -> None:
        """Tagesmittel der Außentemperatur für den Profilwechsel."""
        entity = self.glob["outdoor_sensor"]
        value = number(self.hass.states.get(entity)) if entity else None
        if value is None:
            return
        day = self._outdoor_days.setdefault(dt_util.now().date().isoformat(), [0.0, 0])
        day[0] += value
        day[1] += 1
        for old in sorted(self._outdoor_days)[:-15]:
            del self._outdoor_days[old]
        self.save_later()

    @callback
    def profile_matches(self, profile: dict, day: date) -> bool:
        auto = profile["auto"]
        if auto["type"] == "calendar":
            word = auto["keyword"].casefold()
            return any(
                first <= day <= last and word in summary.casefold()
                for first, last, summary in self._events.get(auto["calendar"] or "", [])
            )
        if auto["type"] == "outdoor":
            today = dt_util.now().date()
            for back in range(1, auto["days"] + 1):
                total = self._outdoor_days.get((today - timedelta(days=back)).isoformat())
                if not total or total[0] / total[1] <= auto["above"]:
                    return False
            return True
        return False

    async def _refresh_calendars(self, _now: datetime | None = None) -> None:
        wanted = {
            p["auto"]["calendar"]
            for r in self.rooms.values()
            for p in r.config["schedule"]["profiles"]
            if p["auto"]["on"] and p["auto"]["type"] == "calendar" and p["auto"]["calendar"]
        }
        start = dt_util.start_of_local_day()
        changed = False
        for entity in wanted:
            if self.hass.states.get(entity) is None:
                continue
            try:
                answer = await self.hass.services.async_call(
                    "calendar",
                    "get_events",
                    {
                        "entity_id": entity,
                        "start_date_time": start.isoformat(),
                        "end_date_time": (start + timedelta(days=3)).isoformat(),
                    },
                    blocking=True,
                    return_response=True,
                )
            except Exception as err:  # noqa: BLE001 - Kalender offline: alten Stand behalten
                _LOGGER.warning("Kalender %s nicht lesbar: %s", entity, err)
                continue
            events = [
                span for e in answer.get(entity, {}).get("events", []) if (span := self._event_days(e))
            ]
            changed = changed or events != self._events.get(entity)
            self._events[entity] = events
        if changed:
            for room in self.rooms.values():
                room.refresh()

    @staticmethod
    def _event_days(event: dict) -> tuple[date, date, str] | None:
        """Erster und letzter Tag eines Termins. Das Ende selbst zählt nicht mehr."""
        summary = event.get("summary") or ""
        start, end = str(event["start"]), str(event["end"])
        if len(start) == 10:
            first, last = date.fromisoformat(start), date.fromisoformat(end) - timedelta(days=1)
        else:
            began, ended = dt_util.parse_datetime(start), dt_util.parse_datetime(end)
            if began is None or ended is None:
                return None
            first = dt_util.as_local(began).date()
            last = (dt_util.as_local(ended) - timedelta(seconds=1)).date()
        return first, max(first, last), summary

    @callback
    def notify(self, message: str, tag: str) -> None:
        target = self.glob["notify"]
        if not target:
            persistent_notification.async_create(self.hass, message, "Raumheizung", f"{DOMAIN}_{tag}")
            return
        name = target.split(".", 1)[1]
        if self.hass.states.get(target):
            service, data = "send_message", {"entity_id": target, "message": message}
        elif self.hass.services.has_service("notify", name):
            service, data = name, {"title": "Raumheizung", "message": message}
        else:
            _LOGGER.warning("Empfänger %s gibt es nicht", target)
            persistent_notification.async_create(self.hass, message, "Raumheizung", f"{DOMAIN}_{tag}")
            return
        self.hass.async_create_task(self.hass.services.async_call("notify", service, data))

    def snapshot(self) -> dict:
        return {
            "global": self.glob,
            "rooms": [{"config": r.config, "status": r.status()} for r in self.rooms.values()],
            "outdoor": number(self.hass.states.get(self.glob["outdoor_sensor"]))
            if self.glob["outdoor_sensor"]
            else None,
        }
