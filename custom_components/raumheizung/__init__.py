"""Raumheizung: mehrere Heizungen pro Raum mit Zeitplan, Fenster- und Türkontakten."""

from __future__ import annotations

from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.start import async_at_started
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType

from . import websocket
from .const import DOMAIN, PANEL_URL, STATIC_URL, STORAGE_KEY, STORAGE_VERSION, VERSION
from .manager import Manager

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
CARDS_URL = f"{STATIC_URL}/cards.js?v={VERSION}"
PLATFORMS = [Platform.BINARY_SENSOR, Platform.CLIMATE, Platform.SELECT, Platform.SENSOR]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    websocket.async_register(hass)
    await hass.http.async_register_static_paths(
        [StaticPathConfig(STATIC_URL, str(Path(__file__).parent / "frontend"), False)]
    )
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    manager = Manager(hass, entry)
    await manager.async_load()
    hass.data[DOMAIN] = manager
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    # Erst regeln, wenn alle Geräte und Sensoren geladen sind
    async def started(_hass: HomeAssistant) -> None:
        await manager.async_start()

    entry.async_on_unload(async_at_started(hass, started))

    # Dashboard-Karten auf jeder Seite bereitstellen
    frontend.add_extra_js_url(hass, CARDS_URL)
    if PANEL_URL not in hass.data.get(frontend.DATA_PANELS, {}):
        await panel_custom.async_register_panel(
            hass,
            frontend_url_path=PANEL_URL,
            webcomponent_name="raumheizung-panel",
            sidebar_title="Raumheizung",
            sidebar_icon="mdi:home-thermometer",
            module_url=f"{STATIC_URL}/panel.js?v={VERSION}",
        )
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        return False
    manager: Manager = hass.data.pop(DOMAIN)
    await manager.async_stop()
    if entry.disabled_by:
        frontend.async_remove_panel(hass, PANEL_URL)
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    frontend.async_remove_panel(hass, PANEL_URL)
    frontend.remove_extra_js_url(hass, CARDS_URL)
    await Store(hass, STORAGE_VERSION, STORAGE_KEY).async_remove()
