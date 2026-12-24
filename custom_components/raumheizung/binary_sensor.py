"""Schimmelgefahr pro Raum und Wärmebedarf im ganzen Haus."""

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .entity import GlobalEntity, RoomEntity


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, add: AddEntitiesCallback) -> None:
    manager = hass.data[DOMAIN]
    add([HeatDemand(manager, "heat_demand"), *(MoldRisk(r, "mold") for r in manager.rooms.values())])


class MoldRisk(RoomEntity, BinarySensorEntity):
    _attr_name = "Schimmelgefahr"
    _attr_device_class = BinarySensorDeviceClass.PROBLEM

    @property
    def available(self) -> bool:
        return self.room.mold_risk is not None

    @property
    def is_on(self) -> bool | None:
        return self.room.mold_risk

    @property
    def extra_state_attributes(self) -> dict:
        value = self.room.wall_humidity
        return {"feuchte_an_der_wand": None if value is None else round(value)}


class HeatDemand(GlobalEntity, BinarySensorEntity):
    """An, sobald ein Raum heizt. Grundlage für die spätere Kesselsteuerung."""

    _attr_name = "Wärmebedarf"
    _attr_device_class = BinarySensorDeviceClass.HEAT

    @property
    def is_on(self) -> bool:
        return self.manager.heat_demand
