"""Gemeinsame Basis der Entitäten."""

from homeassistant.core import callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity import Entity

from .const import DOMAIN, SIGNAL_UPDATE
from .manager import Manager
from .room import RoomController


class BaseEntity(Entity):
    _attr_should_poll = False
    _attr_has_entity_name = True
    room: RoomController | None = None

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_UPDATE, self._updated))

    @callback
    def _updated(self, room_id: str | None) -> None:
        if self.room is None or room_id in (None, self.room.id):
            self.async_write_ha_state()


class RoomEntity(BaseEntity):
    def __init__(self, room: RoomController, key: str = "") -> None:
        self.room = room
        self._attr_unique_id = f"{room.id}_{key}" if key else room.id
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, room.id)},
            name=f"Heizung {room.config['name']}",
            manufacturer="Raumheizung",
            model="Raum",
        )


class GlobalEntity(BaseEntity):
    def __init__(self, manager: Manager, key: str) -> None:
        self.manager = manager
        self._attr_unique_id = f"{DOMAIN}_{key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, "global")}, name="Raumheizung", manufacturer="Raumheizung"
        )
