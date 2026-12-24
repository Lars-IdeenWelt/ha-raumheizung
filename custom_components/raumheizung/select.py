"""Betriebsart für das ganze Haus, auch für Automationen."""

from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .entity import GlobalEntity

NAMES = {"schedule": "Zeitplan", "eco": "Eco", "away": "Abwesend", "off": "Aus"}


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, add: AddEntitiesCallback) -> None:
    add([ModeSelect(hass.data[DOMAIN], "mode")])


class ModeSelect(GlobalEntity, SelectEntity):
    _attr_name = "Betriebsart"
    _attr_icon = "mdi:home-thermometer"
    _attr_options = list(NAMES.values())

    @property
    def current_option(self) -> str:
        return NAMES[self.manager.glob["mode"]]

    async def async_select_option(self, option: str) -> None:
        self.manager.set_mode(next(k for k, v in NAMES.items() if v == option))
