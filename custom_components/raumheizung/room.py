"""Regelt einen Raum: Sensoren lesen, entscheiden, Heizungen stellen."""

from __future__ import annotations

from datetime import datetime, timedelta
import logging
from typing import TYPE_CHECKING, Any

from homeassistant.const import STATE_ON, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, State, callback
from homeassistant.helpers.debounce import Debouncer
from homeassistant.helpers.event import (
    async_call_later,
    async_track_state_change_event,
)
from homeassistant.util import dt as dt_util

from . import engine
from .engine import Context, Decision

if TYPE_CHECKING:
    from .manager import Manager

_LOGGER = logging.getLogger(__name__)
BAD = (None, STATE_UNAVAILABLE, STATE_UNKNOWN)
RESEND = timedelta(minutes=5)


def number(state: State | None) -> float | None:
    """Zahlenwert eines Sensors (oder die Temperatur einer Wetter-Entität)."""
    if state is None or state.state in BAD:
        return None
    raw = state.attributes.get("temperature") if state.domain == "weather" else state.state
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return None
    return value if -100 < value < 1_000_000 else None


class ContactGroup:
    """Fenster oder Türen eines Raums mit gemeinsamer Öffnungszeit."""

    def __init__(self) -> None:
        self.since: datetime | None = None
        self.closed: datetime | None = None
        self.notified: set[int] = set()

    def update(self, hass: HomeAssistant, rule: dict, now: datetime) -> float | None:
        """Sekunden seit dem Öffnen, None = zu."""
        states = [s for e in rule["entities"] if (s := hass.states.get(e)) and s.state not in BAD]
        opened = [s for s in states if s.state == STATE_ON]
        if rule["match"] == "all":
            is_open = bool(states) and len(opened) == len(rule["entities"])
        else:
            is_open = bool(opened)
        if is_open:
            if self.since is None:
                changed = [s.last_changed for s in opened]
                self.since = max(changed) if rule["match"] == "all" else min(changed)
                self.notified.clear()
            self.closed = None
            return max(0.0, (now - self.since).total_seconds())
        if self.since is None:
            return None
        if self.closed is None:
            self.closed = now
        open_for = (self.closed - self.since).total_seconds()
        first = next((s["after"] for s in rule["steps"] if s["action"] != "none"), None)
        waiting = (now - self.closed).total_seconds() < rule["close_delay"]
        if first is not None and open_for >= first and waiting:
            return open_for  # Nachlauf: Regel gilt noch kurz weiter
        self.since = self.closed = None
        return None


class RoomController:
    """Zustand und Regelung eines Raums."""

    def __init__(self, hass: HomeAssistant, manager: Manager, config: dict, runtime: dict) -> None:
        self.hass = hass
        self.manager = manager
        self.config = config
        self.id: str = config["id"]
        self.heat_rate: float = runtime.get("heat_rate", 1.0)
        self.override: dict | None = None
        if ovr := runtime.get("override"):
            until = dt_util.parse_datetime(ovr["until"]) if ovr["until"] else None
            self.override = {**ovr, "until": until}
        self.windows = ContactGroup()
        self.doors = ContactGroup()
        self.decision: Decision | None = None
        self.room_temp: float | None = None
        self.humidity: float | None = None
        self.outdoor: float | None = None
        self.wall_humidity: float | None = None
        self.heating = False
        self.active_profile: str | None = None
        self.warnings: list[str] = []
        self._boosting = False
        self._sent: dict[str, dict[str, Any]] = {}
        self._session: tuple[datetime, float] | None = None
        self._unsub: list[CALLBACK_TYPE] = []
        self._timer: CALLBACK_TYPE | None = None
        self._debouncer = Debouncer(
            hass, _LOGGER, cooldown=0.5, immediate=True, function=self._async_update
        )

    # ------------------------------------------------------------ Lebenszyklus

    @callback
    def start(self) -> None:
        cfg = self.config
        watched = {
            *(h["entity"] for h in cfg["heaters"]),
            *cfg["temp_sensors"],
            *cfg["humidity_sensors"],
            *cfg["windows"]["entities"],
            *cfg["doors"]["entities"],
            *self.persons,
            *(e for e in (cfg["outdoor_sensor"] or self.manager.glob["outdoor_sensor"], cfg["lux_sensor"]) if e),
        }
        if watched:
            self._unsub.append(
                async_track_state_change_event(self.hass, list(watched), self._state_changed)
            )

    @callback
    def stop(self) -> None:
        for unsub in self._unsub:
            unsub()
        self._unsub.clear()
        self._cancel_timer()

    @callback
    def shutdown(self) -> None:
        self.stop()
        self._debouncer.async_shutdown()

    @callback
    def reconfigure(self, config: dict) -> None:
        self.stop()
        self.config = config
        self._sent.clear()
        self.start()
        self.refresh()

    @callback
    def _cancel_timer(self) -> None:
        if self._timer:
            self._timer()
            self._timer = None

    @callback
    def refresh(self) -> None:
        self._debouncer.async_schedule_call()

    @property
    def persons(self) -> list[str]:
        own = self.config["persons"]
        return self.manager.glob["persons"] if own is None else own

    def runtime(self) -> dict:
        ovr = self.override
        return {
            "heat_rate": round(self.heat_rate, 3),
            "override": {**ovr, "until": ovr["until"].isoformat() if ovr["until"] else None}
            if ovr
            else None,
        }

    # ------------------------------------------------------------ Eingaben

    @callback
    def _state_changed(self, event: Event) -> None:
        self._maybe_adopt(event)
        self.refresh()

    @callback
    def _maybe_adopt(self, event: Event) -> None:
        """Am Thermostat gedreht? Dann als Handbedienung übernehmen."""
        old, new = event.data["old_state"], event.data["new_state"]
        if not (self.config["adopt_manual"] and old and new and new.domain == "climate"):
            return
        if old.state in BAD or new.state in BAD or self.decision is None:
            return
        if self.decision.off or self.decision.source in ("window", "door", "frost"):
            return
        before, after = old.attributes.get("temperature"), new.attributes.get("temperature")
        sent = self._sent.get(new.entity_id)
        if before is None or after is None or before == after or not sent:
            return
        quiet = dt_util.utcnow() - sent["at"] > timedelta(seconds=60)
        if quiet and sent.get("temp") is not None and abs(after - sent["temp"]) >= 0.5:
            self.set_override(temp=float(after))

    @callback
    def set_override(
        self, *, temp: float | None = None, off: bool = False,
        minutes: int | None = None, permanent: bool = False,
    ) -> None:
        now = dt_util.utcnow()
        if permanent:
            until = None
        elif minutes:
            until = now + timedelta(minutes=minutes)
        else:  # bis zum nächsten Block
            ctx = self._context(now)
            until = engine.span_at(self.config, now, ctx).end
            if self.decision and self.decision.source == "preheat":
                until = engine.span_at(self.config, until, ctx).end
        if temp is not None:
            temp = min(30.0, max(5.0, temp))
        self.override = {"temp": temp, "off": off, "until": until}
        self.manager.save_later()
        self.refresh()

    @callback
    def clear_override(self) -> None:
        self.override = None
        self.manager.save_later()
        self.refresh()

    def _mean(self, entities: list[str]) -> float | None:
        values = [v for e in entities if (v := number(self.hass.states.get(e))) is not None]
        return sum(values) / len(values) if values else None

    def _read(self) -> None:
        cfg, states = self.config, self.hass.states
        self.warnings = []
        self.room_temp = self._mean(cfg["temp_sensors"])
        if self.room_temp is None:
            own = [
                float(t)
                for h in cfg["heaters"]
                if (s := states.get(h["entity"]))
                and s.domain == "climate"
                and s.state not in BAD
                and (t := s.attributes.get("current_temperature")) is not None
            ]
            self.room_temp = sum(own) / len(own) if own else None
            if cfg["temp_sensors"] and self.room_temp is not None:
                self.warnings.append("Raumfühler antwortet nicht, nutze den Fühler im Thermostat")
        if self.room_temp is None and cfg["heaters"]:
            self.warnings.append("Keine Raumtemperatur vorhanden")
        self.humidity = self._mean(cfg["humidity_sensors"])
        outdoor = cfg["outdoor_sensor"] or self.manager.glob["outdoor_sensor"]
        self.outdoor = number(states.get(outdoor)) if outdoor else None
        self.wall_humidity = (
            engine.wall_humidity(self.room_temp, self.humidity, self.outdoor)
            if None not in (self.room_temp, self.humidity, self.outdoor)
            else None
        )
        for entity in (
            *(h["entity"] for h in cfg["heaters"]),
            *cfg["windows"]["entities"],
            *cfg["doors"]["entities"],
        ):
            state = states.get(entity)
            if state is None or state.state == STATE_UNAVAILABLE:
                name = state.name if state else entity
                self.warnings.append(f"{name} ist nicht erreichbar")

    def _someone_home(self) -> bool | None:
        states = [s for p in self.persons if (s := self.hass.states.get(p))]
        if not states:
            return None
        # Unbekannt zählt als zu Hause, damit niemand im Kalten sitzt
        return any(s.state in ("home", STATE_ON, *BAD) for s in states)

    def _context(self, now: datetime) -> Context:
        lux = self.config["lux_sensor"]
        return Context(
            now=now,
            tz=dt_util.get_default_time_zone(),
            room_temp=self.room_temp,
            outdoor=self.outdoor,
            lux=number(self.hass.states.get(lux)) if lux else None,
            someone_home=self._someone_home(),
            override=self.override,
            heat_rate=self.heat_rate,
            profile_match=self.manager.profile_matches,
        )

    # ------------------------------------------------------------ Regelung

    async def _async_update(self) -> None:
        now = dt_util.utcnow()
        self._read()
        if self.override and self.override["until"] and self.override["until"] <= now:
            self.override = None
            self.manager.save_later()
        ctx = self._context(now)
        ctx.window_open = self.windows.update(self.hass, self.config["windows"], now)
        ctx.door_open = self.doors.update(self.hass, self.config["doors"], now)
        self.decision = decision = engine.decide(self.config, self.manager.glob, ctx)
        self.active_profile = engine.active_profile(self.config, now.astimezone(ctx.tz).date(), ctx)["id"]
        self._notify(ctx)
        await self._apply(decision, now)
        self._learn(now)
        self._schedule_next(decision, now)
        self.manager.updated(self.id)

    @callback
    def _schedule_next(self, decision: Decision, now: datetime) -> None:
        self._cancel_timer()
        waits = [60.0]
        if decision.recheck:
            waits.append((decision.recheck - now).total_seconds())
        for group, rule in ((self.windows, "windows"), (self.doors, "doors")):
            if group.closed:
                passed = (now - group.closed).total_seconds()
                waits.append(self.config[rule]["close_delay"] - passed)

        @callback
        def fire(_now: datetime) -> None:
            self._timer = None
            self.refresh()

        self._timer = async_call_later(self.hass, max(0.2, min(waits) + 0.05), fire)

    async def _apply(self, decision: Decision, now: datetime) -> None:
        heaters = self.config["heaters"]
        chosen = decision.heaters
        if chosen is not None and not any(h["entity"] in chosen for h in heaters):
            # Alle abgewählten Geräte existieren nicht mehr: lieber alle nutzen
            chosen = None if chosen else chosen
        missing = decision.temp - self.room_temp if self.room_temp is not None else None
        if missing is not None:
            # Zusatzheizung: an ab der Abweichung, aus kurz vor dem Ziel
            if missing >= self.config["boost_delta"]:
                self._boosting = True
            elif missing <= self.config["hysteresis"]:
                self._boosting = False
        has_main = any(h["role"] == "main" for h in heaters)
        for heater in heaters:
            enabled = not decision.off and (chosen is None or heater["entity"] in chosen)
            if heater["role"] == "boost" and has_main and decision.source != "frost":
                enabled = enabled and self._boosting
            state = self.hass.states.get(heater["entity"])
            if state is None or state.state in BAD:
                continue
            try:
                if state.domain == "climate":
                    await self._apply_climate(heater, state, decision, enabled, now)
                else:
                    await self._apply_switch(state, decision, enabled, now)
            except Exception as err:  # noqa: BLE001 - ein Gerät darf die anderen nicht blockieren
                _LOGGER.warning("%s ließ sich nicht stellen: %s", heater["entity"], err)
                self.warnings.append(f"{state.name} ließ sich nicht stellen")
        self.heating = any(self._is_heating(h["entity"], decision) for h in heaters)

    async def _apply_climate(
        self, heater: dict, state: State, decision: Decision, enabled: bool, now: datetime
    ) -> None:
        attrs, entity = state.attributes, state.entity_id
        modes = attrs.get("hvac_modes") or []
        low, high = float(attrs.get("min_temp", 5)), float(attrs.get("max_temp", 30))
        step = float(attrs.get("target_temp_step") or 0.5)
        sent = self._sent.get(entity, {})
        if not enabled and "off" in modes:
            if state.state != "off" and not self._just_sent(sent, "off", now):
                self._sent[entity] = {"mode": "off", "temp": None, "at": now, "goal": None}
                await self._call("climate", "set_hvac_mode", entity, hvac_mode="off")
            return

        goal = decision.temp if enabled else low
        want = goal
        inner = attrs.get("current_temperature")
        if enabled and heater["compensate"] and self.config["temp_sensors"] and None not in (inner, self.room_temp):
            # Der Fühler am Heizkörper misst anders als der im Raum
            want = goal + max(-5.0, min(8.0, float(inner) - self.room_temp))
        want = round(round(want / step) * step, 2)
        want = max(low, min(high, want))

        mode = next((m for m in ("heat", "auto", "heat_cool") if m in modes), None)
        if mode and state.state != mode and not self._just_sent(sent, mode, now):
            self._sent[entity] = {"mode": mode, "temp": None, "at": now, "goal": None}
            await self._call("climate", "set_hvac_mode", entity, hvac_mode=mode)
            sent = self._sent[entity]

        current = attrs.get("temperature")
        if current is not None and abs(float(current) - want) < min(step, 0.5) / 2 + 0.01:
            self._sent[entity] = {**sent, "mode": mode, "temp": want, "goal": goal, "at": sent.get("at", now)}
            return
        # Nur der Abgleich hat sich geändert oder das Gerät ist träge: Batterie schonen
        if sent.get("goal") == goal and now - sent["at"] < RESEND:
            return
        self._sent[entity] = {"mode": mode, "temp": want, "goal": goal, "at": now}
        await self._call("climate", "set_temperature", entity, temperature=want)

    @staticmethod
    def _just_sent(sent: dict, mode: str, now: datetime) -> bool:
        return sent.get("mode") == mode and now - sent["at"] < timedelta(seconds=30)

    async def _apply_switch(self, state: State, decision: Decision, enabled: bool, now: datetime) -> None:
        is_on = state.state == STATE_ON
        if not enabled or self.room_temp is None:
            want, urgent = False, True
        else:
            urgent = decision.source in ("window", "door", "frost")
            if self.room_temp <= decision.temp - self.config["hysteresis"]:
                want = True
            elif self.room_temp >= decision.temp:
                want = False
            else:
                want = is_on
        if want == is_on:
            return
        if not urgent and (now - state.last_changed).total_seconds() < self.config["min_cycle"]:
            return
        await self._call(state.domain, "turn_on" if want else "turn_off", state.entity_id)

    async def _call(self, domain: str, service: str, entity: str, **data: Any) -> None:
        await self.hass.services.async_call(domain, service, {"entity_id": entity, **data}, blocking=True)

    def _is_heating(self, entity: str, decision: Decision) -> bool:
        state = self.hass.states.get(entity)
        if state is None or state.state in BAD or state.state == "off":
            return False
        if state.domain != "climate":
            return state.state == STATE_ON
        if action := state.attributes.get("hvac_action"):
            return action in ("heating", "preheating")
        # Viele Thermostate melden nicht, ob das Ventil offen ist
        inner, target = state.attributes.get("current_temperature"), state.attributes.get("temperature")
        return None not in (inner, target) and float(inner) < float(target)

    @callback
    def _learn(self, now: datetime) -> None:
        """Lernt aus längeren Aufheizphasen, wie viel Grad pro Stunde der Raum schafft."""
        if self.room_temp is None or self.decision is None:
            return
        missing = self.decision.temp - self.room_temp
        undisturbed = self.heating and self.windows.since is None and self.doors.since is None
        if self._session is None:
            if undisturbed and missing >= 0.5:
                self._session = (now, self.room_temp)
            return
        if undisturbed and missing > 0.1:
            return
        began, first = self._session
        self._session = None
        hours, rise = (now - began).total_seconds() / 3600, self.room_temp - first
        if undisturbed is False and self.windows.since is not None:
            return
        if hours >= 0.33 and rise >= 0.4:
            rate = min(6.0, max(0.2, rise / hours))
            self.heat_rate += 0.3 * (rate - self.heat_rate)
            self.manager.save_later()

    @callback
    def _notify(self, ctx: Context) -> None:
        for group, key, open_for, noun in (
            (self.windows, "windows", ctx.window_open, "Fenster"),
            (self.doors, "doors", ctx.door_open, "Tür"),
        ):
            if open_for is None or group.closed:
                continue
            rule = self.config[key]
            if rule["ignore_above"] is not None and ctx.outdoor is not None and ctx.outdoor >= rule["ignore_above"]:
                continue
            for index, step in enumerate(rule["steps"]):
                if step["notify"] and open_for >= step["after"] and index not in group.notified:
                    group.notified.add(index)
                    minutes = round(open_for / 60)
                    since = f"seit {minutes} Minuten" if minutes else "gerade"
                    self.manager.notify(f"{self.config['name']}: {noun} {since} offen", f"{self.id}_{key}")

    # ------------------------------------------------------------ Anzeige

    @property
    def mold_risk(self) -> bool | None:
        return None if self.wall_humidity is None else self.wall_humidity >= 80

    def status(self) -> dict:
        d, states = self.decision, self.hass.states

        def is_open(entity: str) -> bool:
            state = states.get(entity)
            return state is not None and state.state == STATE_ON

        tz = dt_util.get_default_time_zone()
        nxt = None
        if d:
            now = dt_util.utcnow()
            ctx = self._context(now)
            span = engine.span_at(self.config, now, ctx)
            after = engine.span_at(self.config, span.end, ctx)
            nxt = {"at": after.start.astimezone(tz).isoformat(), "temp": after.temp, "level": after.level}
        return {
            "entity_id": self.manager.climate_entity(self.id),
            "temp": None if self.room_temp is None else round(self.room_temp, 2),
            "humidity": None if self.humidity is None else round(self.humidity, 1),
            "outdoor": self.outdoor,
            "target": d.temp if d else None,
            "off": d.off if d else False,
            "source": d.source if d else None,
            "reason": d.reason if d else "Startet",
            "notes": d.notes if d else [],
            "until": d.until.astimezone(tz).isoformat() if d and d.until else None,
            "next": nxt,
            "heating": self.heating,
            "heaters_on": {h["entity"]: self._is_heating(h["entity"], d) for h in self.config["heaters"]} if d else {},
            "windows_open": [e for e in self.config["windows"]["entities"] if is_open(e)],
            "doors_open": [e for e in self.config["doors"]["entities"] if is_open(e)],
            "profile": self.active_profile,
            "manual": self.override is not None,
            "heat_rate": round(self.heat_rate, 2),
            "wall_humidity": None if self.wall_humidity is None else round(self.wall_humidity),
            "mold": self.mold_risk,
            "warnings": self.warnings,
        }
