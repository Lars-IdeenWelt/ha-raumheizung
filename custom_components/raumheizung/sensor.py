"""Klartext, warum ein Raum gerade heizt oder nicht."""

from homeassistant.components.sensor import SensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .entity import RoomEntity


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, add: AddEntitiesCallback) -> None:
    add(RoomStatus(room, "status") for room in hass.data[DOMAIN].rooms.values())


class RoomStatus(RoomEntity, SensorEntity):
    _attr_name = "Status"
    _attr_icon = "mdi:information-outline"

    @property
    def native_value(self) -> str | None:
        d = self.room.decision
        return ", ".join([d.reason, *d.notes])[:255] if d else None

    @property
    def extra_state_attributes(self) -> dict:
        return {"warnungen": self.room.warnings, "aufheizrate": round(self.room.heat_rate, 2)}
