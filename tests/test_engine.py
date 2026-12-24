"""Zeitplan-Logik ohne Home Assistant."""
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import pytest

from custom_components.raumheizung.engine import Context, decide, wall_humidity, day_spans
from custom_components.raumheizung.model import ModelError, normalize_global, normalize_room

TZ = ZoneInfo("Europe/Berlin")


def room(**kw):
    return normalize_room({"name": "Test", "heaters": [{"entity": "climate.a"}, {"entity": "climate.b"}], **kw})


def ctx(y=2026, mo=12, d=23, h=18, m=24, **kw):  # Mittwoch
    return Context(now=datetime(y, mo, d, h, m, tzinfo=TZ).astimezone(UTC), tz=TZ, **kw)


def sched(blocks, **kw):
    return {"profiles": [{"id": "n", "name": "N", "days": [blocks] * 7}], **kw}


G = normalize_global(None)


def test_default_schedule_and_until():
    d = decide(room(), G, ctx())
    assert (d.temp, d.source) == (21, "schedule")
    assert d.until.astimezone(TZ).strftime("%H:%M") == "22:30"


def test_last_block_ends_at_midnight():
    d = decide(room(), G, ctx(h=23, m=59))
    assert d.temp == 17 and d.until.astimezone(TZ).day == 24


def test_preheat_uses_learned_rate():
    r = room()
    assert decide(r, G, ctx(h=5, m=0, room_temp=19, heat_rate=1)).source == "preheat"
    assert decide(r, G, ctx(h=5, m=0, room_temp=19, heat_rate=4)).temp == 17
    # Bis zu 4 Stunden, auch über Mitternacht
    early = room(schedule=sched([{"start": 0, "level": "comfort", "preheat": True}, {"start": 600, "level": "night"}]))
    assert decide(early, G, ctx(h=23, m=0, room_temp=18)).source == "preheat"


def test_presence():
    r = room(schedule=sched([{"start": 0, "level": "comfort", "presence": True}]))
    assert decide(r, G, ctx(someone_home=False)).temp == 18.5
    assert decide(r, G, ctx(someone_home=True)).temp == 21
    assert decide(r, G, ctx(someone_home=None)).temp == 21


def test_cold_and_sun():
    r = room(schedule=sched([{"start": 0, "level": "comfort", "cold": {"on": True, "below": -5, "add": 0.5}, "sun": {"on": True, "above": 100, "lower": 1}}]))
    assert decide(r, G, ctx(outdoor=-6)).temp == 21.5
    assert decide(r, G, ctx(outdoor=-5)).temp == 21
    assert decide(r, G, ctx(lux=200)).temp == 20


def test_contact_steps():
    r = room(windows={"entities": ["binary_sensor.w"], "steps": [
        {"after": 600, "action": "off"}, {"after": 30, "action": "lower", "value": 3}]})
    d = decide(r, G, ctx(window_open=10))
    assert d.temp == 21 and (d.recheck - ctx().now).total_seconds() == 20
    d = decide(r, G, ctx(window_open=30))
    assert (d.temp, d.source, d.off) == (18, "window", False)
    assert decide(r, G, ctx(window_open=600)).off


def test_window_never_heats_more_and_ignored_when_warm():
    r = room(windows={"steps": [{"after": 0, "action": "temp", "value": 25}]})
    assert decide(r, G, ctx(window_open=5)).temp == 21
    r = room(windows={"ignore_above": 18, "steps": [{"after": 0, "action": "off"}]})
    assert not decide(r, G, ctx(window_open=5, outdoor=20)).off
    assert decide(r, G, ctx(window_open=5, outdoor=5)).off


def test_window_and_door_lowest_wins():
    r = room(windows={"steps": [{"after": 0, "action": "frost"}]}, doors={"steps": [{"after": 0, "action": "eco"}]})
    d = decide(r, G, ctx(window_open=1, door_open=1))
    assert (d.temp, d.source) == (7, "window")


def test_frost_beats_everything():
    r = room(windows={"steps": [{"after": 0, "action": "off"}]})
    d = decide(r, G, ctx(window_open=99, room_temp=5))
    assert (d.temp, d.off, d.source) == (7, False, "frost")
    d = decide(r, normalize_global({"mode": "off"}), ctx(room_temp=5))
    assert (d.off, d.source) == (False, "frost")


def test_priority_manual_vacation_exception():
    now = ctx().now
    r = room(schedule={"exceptions": [{"start": "2026-12-23", "type": "temp", "temp": 19.5, "name": "Fest"}]})
    assert decide(r, G, ctx()).temp == 19.5
    vac = normalize_global({"vacation": {"start": "2026-12-20T08:00", "end": "2026-12-27T14:00", "temp": 16}})
    assert decide(r, vac, ctx()).source == "vacation"
    assert decide(r, vac, ctx(override={"temp": 23, "off": False, "until": None})).temp == 23
    assert decide(r, vac, ctx(override={"temp": 23, "off": False, "until": now})).source == "vacation"


def test_exception_like_sunday():
    r = room(schedule={"exceptions": [{"start": "2026-12-23", "type": "day", "day": 6}]})
    d = decide(r, G, ctx(h=12))  # mittwochs wäre es Eco
    assert (d.temp, d.source) == (21, "exception")


def test_profile_by_dates():
    s = {"active": "n", "profiles": [
        {"id": "n", "name": "N"},
        {"id": "f", "name": "F", "days": [[{"start": 0, "level": "warm"}]] * 7,
         "auto": {"type": "dates", "on": True, "start": "2026-12-21", "end": "2027-01-06"}}]}
    assert decide(room(schedule=s), G, ctx()).temp == 22.5
    assert decide(room(schedule=s), G, ctx(y=2027, mo=1, d=7)).temp == 21


@pytest.mark.parametrize("day,hours", [((2027, 3, 28), 23), ((2026, 10, 25), 25), ((2026, 12, 23), 24)])
def test_dst_day_is_gapless(day, hours):
    c = ctx(*day, h=12)
    blocks = [{"start": s, "level": "eco"} for s in (0, 120, 150, 180, 600)]
    spans = day_spans(room(schedule=sched(blocks)), c.now.astimezone(TZ).date(), c)
    assert sum((s.end - s.start).total_seconds() for s in spans) == hours * 3600
    assert all(a.end == b.start for a, b in zip(spans, spans[1:]))


def test_mold():
    assert wall_humidity(20, 50, -5) == pytest.approx(80, abs=2)
    assert wall_humidity(21, 40, 10) < 60


@pytest.mark.parametrize("bad", [{"name": ""}, {"name": "x", "temps": {"eco": 99}}, {"name": "x", "temps": {"eco": "nan"}},
    {"name": "x", "heaters": [{"entity": "light.a"}]}, {"name": "x", "schedule": {"exceptions": [{"start": "2026-12-24", "end": "2026-12-01"}]}}])
def test_invalid(bad):
    with pytest.raises(ModelError):
        normalize_room(bad)


def test_normalize_is_stable():
    r = room()
    assert normalize_room(r) == r
    assert normalize_global(G) == G


def test_versions_match():
    """Falsche Versionen führen dazu, dass der Browser alte Dateien mischt."""
    import json, re
    from pathlib import Path
    from custom_components.raumheizung import const
    base = Path(const.__file__).parent
    assert json.loads((base / "manifest.json").read_text())["version"] == const.VERSION
    for name in ("panel.js", "cards.js"):
        assert re.findall(r"common\.js\?v=([\d.]+)", (base / "frontend" / name).read_text()) == [const.VERSION]
