"""Integration in einem echten Home-Assistant-Kern."""
from datetime import timedelta

import pytest
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry, async_capture_events, async_fire_time_changed, async_mock_service)

from custom_components.raumheizung.const import DOMAIN
from homeassistant.components.climate import ClimateEntity, ClimateEntityFeature, HVACMode


@pytest.fixture
def frozen(freezer):
    freezer.move_to("2026-12-23 17:24:00+00:00")
    return freezer


@pytest.fixture
async def ha(frozen, hass, freezer, hass_ws_client):
    await hass.config.async_set_time_zone("Europe/Berlin")
    from homeassistant.setup import async_setup_component
    for d in ("http", "websocket_api"):
        assert await async_setup_component(hass, d, {})
    entry = MockConfigEntry(domain=DOMAIN, title="Raumheizung", data={})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    ws = await hass_ws_client(hass)

    class H:
        async def cmd(self, type_, **kw):
            await ws.send_json_auto_id({"type": f"{DOMAIN}/{type_}", **kw})
            r = await ws.receive_json()
            await hass.async_block_till_done()
            return r

        async def pass_time(self, **kw):
            freezer.tick(timedelta(**kw))
            async_fire_time_changed(hass)
            await hass.async_block_till_done()

        def trv(self, name, temp=17.0, inner=20.0, mode="heat", modes=("heat", "off"), **kw):
            hass.states.async_set(f"climate.{name}", mode, {"hvac_modes": list(modes), "min_temp": 5, "max_temp": 30,
                "target_temp_step": 0.5, "temperature": temp, "current_temperature": inner, **kw})

    h = H()
    h.entry = entry
    h.set_temp = async_mock_service(hass, "climate", "set_temperature")
    h.set_mode = async_mock_service(hass, "climate", "set_hvac_mode")
    h.on = async_mock_service(hass, "switch", "turn_on")
    h.off = async_mock_service(hass, "switch", "turn_off")
    yield h
    await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()


ROOM = {
    "name": "Wohnzimmer",
    "heaters": [{"entity": "climate.links"}, {"entity": "climate.rechts"}, {"entity": "switch.boden"}],
    "temp_sensors": ["sensor.t"], "humidity_sensors": ["sensor.h"],
    "windows": {"entities": ["binary_sensor.f1", "binary_sensor.f2"]},
    "doors": {"entities": ["binary_sensor.t1"]}, "min_cycle": 0,
}


async def setup_room(hass, ha, **kw):
    ha.trv("links", inner=23.0)
    ha.trv("rechts", inner=20.0)
    for e, s in {"switch.boden": "off", "sensor.t": "20", "sensor.h": "50", "sensor.out": "3", "binary_sensor.f1": "off",
                 "binary_sensor.f2": "off", "binary_sensor.t1": "off"}.items():
        hass.states.async_set(e, s)
    r = await ha.cmd("save_room", room={**ROOM, **kw})
    assert r["success"], r
    await ha.pass_time(seconds=1)
    return r["result"]["id"]


def last(calls):
    return {c.data["entity_id"]: c.data.get("temperature", c.data.get("hvac_mode")) for c in calls}


async def test_all_heaters_with_compensation(hass, ha):
    await setup_room(hass, ha)
    # links misst 3 Grad zu warm und bekommt deshalb 24 statt 21
    assert last(ha.set_temp) == {"climate.links": 24, "climate.rechts": 21}
    assert last(ha.on).keys() == {"switch.boden"}
    s = hass.states.get("climate.heizung_wohnzimmer")
    assert s.state == "auto" and s.attributes["temperature"] == 21 and s.attributes["current_humidity"] == 50
    assert hass.states.get("sensor.heizung_wohnzimmer_status").state == "Zeitplan: Komfort"


async def test_window_delay_pause_and_resume(hass, ha):
    await setup_room(hass, ha)
    ha.set_temp.clear()
    hass.states.async_set("binary_sensor.f2", "on")
    await hass.async_block_till_done()
    await ha.pass_time(seconds=20)
    assert hass.states.get("climate.heizung_wohnzimmer").attributes["temperature"] == 21
    await ha.pass_time(seconds=11)
    assert hass.states.get("climate.heizung_wohnzimmer").attributes["temperature"] == 7
    assert last(ha.set_temp) == {"climate.links": 10, "climate.rechts": 7}
    hass.states.async_set("binary_sensor.f2", "off")
    await ha.pass_time(seconds=0)
    await ha.pass_time(seconds=60)
    assert hass.states.get("climate.heizung_wohnzimmer").attributes["temperature"] == 7
    await ha.pass_time(seconds=61)
    await ha.pass_time(seconds=1)
    assert hass.states.get("climate.heizung_wohnzimmer").attributes["temperature"] == 21


async def test_window_off_and_notify(hass, ha):
    notes = async_mock_service(hass, "notify", "handy")
    assert (await ha.cmd("save_global", **{"global": {"notify": "notify.handy"}}))["success"]
    await setup_room(hass, ha, windows={"entities": ["binary_sensor.f1"], "steps": [
        {"after": 0, "action": "off"}, {"after": 300, "action": "off", "notify": True}]})
    hass.states.async_set("binary_sensor.f1", "on")
    await ha.pass_time(seconds=1)
    assert last(ha.set_mode) == {"climate.links": "off", "climate.rechts": "off"}
    for _ in range(8):
        await ha.pass_time(seconds=61)
    assert [n.data["message"] for n in notes] == ["Wohnzimmer: Fenster seit 5 Minuten offen"]


async def test_no_spam_when_device_does_not_answer(hass, ha):
    await setup_room(hass, ha)
    ha.set_temp.clear()
    for i in range(8):
        hass.states.async_set("sensor.t", str(20 + i / 100))
        await ha.pass_time(seconds=20)
    assert ha.set_temp == []


async def test_boost_heater(hass, ha):
    await setup_room(hass, ha, heaters=[{"entity": "switch.boden"}, {"entity": "climate.links", "role": "boost"}])
    assert "climate.links" in last(ha.set_temp)  # 1 Grad Abweichung
    hass.states.async_set("sensor.t", "20.8")
    await ha.pass_time(seconds=1)
    assert last(ha.set_mode) == {"climate.links": "off"}


async def test_override_until_next_block_and_persist(hass, ha):
    rid = await setup_room(hass, ha)
    assert (await ha.cmd("override", room_id=rid, action="temp", temp=23.0))["success"]
    await ha.pass_time(seconds=1)
    s = hass.states.get("climate.heizung_wohnzimmer")
    assert s.state == "heat" and s.attributes["temperature"] == 23
    assert await hass.config_entries.async_reload(ha.entry.entry_id)
    await hass.async_block_till_done()
    assert hass.states.get("climate.heizung_wohnzimmer").attributes["temperature"] == 23
    await ha.pass_time(hours=4, minutes=10)  # 22:34 Uhr
    await ha.pass_time(seconds=1)
    s = hass.states.get("climate.heizung_wohnzimmer")
    assert s.state == "auto" and s.attributes["temperature"] == 17


async def test_climate_services_and_mode(hass, ha):
    await setup_room(hass, ha)
    entity = hass.data["climate"].get_entity("climate.heizung_wohnzimmer") if "climate" in hass.data else None
    if entity:
        await entity.async_set_hvac_mode("off")
        await ha.pass_time(seconds=1)
        assert hass.states.get(entity.entity_id).state == "off"
        await entity.async_set_preset_mode("eco")
        await ha.pass_time(seconds=1)
        assert hass.states.get(entity.entity_id).attributes["preset_mode"] == "eco"
        await entity.async_set_hvac_mode("auto")
    await ha.cmd("set_mode", mode="away")
    await ha.pass_time(seconds=1)
    assert hass.states.get("climate.heizung_wohnzimmer").attributes["temperature"] == 17
    assert hass.states.get("select.raumheizung_betriebsart").state == "Abwesend"


async def test_sensor_fails(hass, ha):
    rid = await setup_room(hass, ha)
    hass.states.async_set("sensor.t", "unavailable")
    await ha.pass_time(seconds=1)
    st = hass.data[DOMAIN].rooms[rid].status()
    assert st["temp"] == 21.5 and "Raumfühler" in st["warnings"][0]


async def test_adopt_manual(hass, ha):
    rid = await setup_room(hass, ha, adopt_manual=True)
    ha.trv("rechts", temp=21.0)
    await ha.pass_time(seconds=90)
    ha.trv("rechts", temp=24.0)
    await ha.pass_time(seconds=1)
    assert hass.data[DOMAIN].rooms[rid].override["temp"] == 24


async def test_delete_rename_and_errors(hass, ha):
    rid = await setup_room(hass, ha)
    cfg = hass.data[DOMAIN].rooms[rid].config
    assert (await ha.cmd("save_room", room={**cfg, "name": "Stube"}))["success"]
    assert hass.states.get("climate.heizung_wohnzimmer").attributes["friendly_name"] == "Heizung Stube"
    r = await ha.cmd("save_room", room={"name": ""})
    assert r["error"]["message"] == "Der Raum braucht einen Namen"
    assert (await ha.cmd("delete_room", room_id=rid))["success"]
    assert hass.states.get("climate.heizung_wohnzimmer") is None
    assert not (await ha.cmd("override", room_id=rid, action="off"))["success"]


async def test_calendar_profile(hass, ha, freezer):
    from homeassistant.core import SupportsResponse
    async def events(call):
        return {"calendar.k": {"events": [{"start": "2026-12-23", "end": "2026-12-24", "summary": "Homeoffice"}]}}
    hass.services.async_register("calendar", "get_events", events, supports_response=SupportsResponse.ONLY)
    hass.states.async_set("calendar.k", "on")
    days = [[{"start": 0, "level": "warm"}]] * 7
    await setup_room(hass, ha, schedule={"active": "n", "profiles": [{"id": "n", "name": "N"}, {"id": "h", "name": "H", "days": days,
        "auto": {"type": "calendar", "on": True, "calendar": "calendar.k", "keyword": "homeoffice"}}]})
    assert hass.states.get("climate.heizung_wohnzimmer").attributes["temperature"] == 22.5
    await ha.pass_time(hours=6)  # 0:24 am 24.12.
    await ha.pass_time(seconds=1)
    assert hass.states.get("climate.heizung_wohnzimmer").attributes["temperature"] == 17


async def test_learns_heat_rate(hass, ha):
    rid = await setup_room(hass, ha)
    room = hass.data[DOMAIN].rooms[rid]
    hass.states.async_set("switch.boden", "on")
    await ha.pass_time(seconds=1)
    for i in range(1, 31):
        hass.states.async_set("sensor.t", str(20 + i / 30))
        await ha.pass_time(minutes=1)
    assert 1.2 < room.heat_rate < 1.4  # 2 Grad/h gemessen, 30 % Gewicht


async def test_room_joins_area(hass, ha):
    from homeassistant.helpers import area_registry as ar, device_registry as dr
    area = ar.async_get(hass).async_create("Stube")
    rid = await setup_room(hass, ha, area_id=area.id)
    devices = dr.async_entries_for_config_entry(dr.async_get(hass), ha.entry.entry_id)
    assert [d.area_id for d in devices if (DOMAIN, rid) in d.identifiers] == [area.id]
