"""Jeder Raum als Thermostat."""

from typing import Any

from homeassistant.components.climate import (
    ClimateEntity,
    ClimateEntityFeature,
    HVACAction,
    HVACMode,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import ATTR_TEMPERATURE, UnitOfTemperature
from homeassistant.core import HomeAssistant
from homeassistant.helpers import area_registry as ar, device_registry as dr
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .entity import RoomEntity

PRESETS = {"eco": "eco", "comfort": "comfort", "boost": "warm"}


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, add: AddEntitiesCallback) -> None:
    add(RoomClimate(room) for room in hass.data[DOMAIN].rooms.values())


class RoomClimate(RoomEntity, ClimateEntity):
    _attr_name = None
    _attr_temperature_unit = UnitOfTemperature.CELSIUS
    _attr_target_temperature_step = 0.5
    _attr_min_temp = 5
    _attr_max_temp = 30
    _attr_hvac_modes = [HVACMode.AUTO, HVACMode.HEAT, HVACMode.OFF]
    _attr_preset_modes = ["none", *PRESETS]
    _attr_supported_features = (
        ClimateEntityFeature.TARGET_TEMPERATURE
        | ClimateEntityFeature.PRESET_MODE
        | ClimateEntityFeature.TURN_ON
        | ClimateEntityFeature.TURN_OFF
    )

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        # Unser Gerät in denselben Bereich legen, eine eigene Zuordnung aber nicht ändern
        area, device = self.room.config["area_id"], self.device_entry
        if area and device and device.area_id is None and ar.async_get(self.hass).async_get_area(area):
            dr.async_get(self.hass).async_update_device(device.id, area_id=area)

    @property
    def current_temperature(self) -> float | None:
        return self.room.room_temp

    @property
    def current_humidity(self) -> float | None:
        return self.room.humidity

    @property
    def target_temperature(self) -> float | None:
        return self.room.decision.temp if self.room.decision else None

    @property
    def hvac_mode(self) -> HVACMode:
        if ovr := self.room.override:
            return HVACMode.OFF if ovr["off"] else HVACMode.HEAT
        if self.room.manager.glob["mode"] == "off":
            return HVACMode.OFF
        return HVACMode.AUTO

    @property
    def hvac_action(self) -> HVACAction:
        if self.room.heating:
            return HVACAction.HEATING
        if self.room.decision and self.room.decision.off:
            return HVACAction.OFF
        return HVACAction.IDLE

    @property
    def preset_mode(self) -> str:
        ovr = self.room.override
        if ovr and not ovr["off"]:
            for preset, level in PRESETS.items():
                if ovr["temp"] == self.room.config["temps"][level]:
                    return preset
        return "none"

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        d = self.room.decision
        return {"grund": d.reason if d else None, "quelle": d.source if d else None}

    async def async_set_temperature(self, **kwargs: Any) -> None:
        mode = kwargs.get("hvac_mode")
        if (temp := kwargs.get(ATTR_TEMPERATURE)) is not None and mode != HVACMode.OFF:
            self.room.set_override(temp=temp, permanent=mode == HVACMode.HEAT)
        elif mode:
            await self.async_set_hvac_mode(mode)

    async def async_set_hvac_mode(self, hvac_mode: HVACMode) -> None:
        if hvac_mode == HVACMode.AUTO:
            self.room.clear_override()
        elif hvac_mode == HVACMode.OFF:
            self.room.set_override(off=True, permanent=True)
        else:
            d = self.room.decision
            temp = d.temp if d and not d.off else self.room.config["temps"]["comfort"]
            self.room.set_override(temp=temp, permanent=True)

    async def async_turn_on(self) -> None:
        await self.async_set_hvac_mode(HVACMode.AUTO)

    async def async_turn_off(self) -> None:
        await self.async_set_hvac_mode(HVACMode.OFF)

    async def async_set_preset_mode(self, preset_mode: str) -> None:
        if preset_mode in PRESETS:
            self.room.set_override(temp=self.room.config["temps"][PRESETS[preset_mode]])
        else:
            self.room.clear_override()
