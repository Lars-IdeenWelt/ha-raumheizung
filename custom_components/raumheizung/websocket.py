"""Schnittstelle zwischen Oberfläche und Integration."""

from __future__ import annotations

from collections.abc import Callable
from functools import wraps
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect

from .const import DOMAIN, MODES, SIGNAL_UPDATE
from .manager import Manager
from .model import ModelError


@callback
def async_register(hass: HomeAssistant) -> None:
    for command in (
        ws_subscribe, ws_save_room, ws_delete_room, ws_save_global, ws_set_mode, ws_override,
    ):
        websocket_api.async_register_command(hass, command)


def checked(func: Callable) -> Callable:
    """Fehler als lesbare Meldung an die Oberfläche geben."""

    @wraps(func)
    async def wrapper(hass: HomeAssistant, connection: Any, msg: dict) -> None:
        manager: Manager | None = hass.data.get(DOMAIN)
        if manager is None:
            connection.send_error(msg["id"], "not_ready", "Raumheizung startet gerade")
            return
        if "room_id" in msg and msg["room_id"] not in manager.rooms:
            connection.send_error(msg["id"], "not_found", "Diesen Raum gibt es nicht mehr")
            return
        try:
            result = await func(manager, msg)
        except (ModelError, AttributeError, TypeError) as err:
            connection.send_error(msg["id"], "invalid", str(err))
            return
        connection.send_result(msg["id"], result)

    return wrapper


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/subscribe"})
@callback
def ws_subscribe(hass: HomeAssistant, connection: Any, msg: dict) -> None:
    pending = False

    @callback
    def send() -> None:
        nonlocal pending
        pending = False
        if manager := hass.data.get(DOMAIN):
            connection.send_message(websocket_api.event_message(msg["id"], manager.snapshot()))

    @callback
    def changed(_room_id: str | None) -> None:
        nonlocal pending
        if not pending:  # mehrere Räume zu einer Nachricht zusammenfassen
            pending = True
            hass.loop.call_soon(send)

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(hass, SIGNAL_UPDATE, changed)
    connection.send_result(msg["id"])
    send()


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/save_room", vol.Required("room"): dict}
)
@websocket_api.require_admin
@websocket_api.async_response
@checked
async def ws_save_room(manager: Manager, msg: dict) -> dict:
    return {"id": await manager.async_save_room(msg["room"])}


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/delete_room", vol.Required("room_id"): str}
)
@websocket_api.require_admin
@websocket_api.async_response
@checked
async def ws_delete_room(manager: Manager, msg: dict) -> None:
    await manager.async_delete_room(msg["room_id"])


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/save_global", vol.Required("global"): dict}
)
@websocket_api.require_admin
@websocket_api.async_response
@checked
async def ws_save_global(manager: Manager, msg: dict) -> None:
    await manager.async_save_global(msg["global"])


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/set_mode", vol.Required("mode"): vol.In(MODES)}
)
@websocket_api.async_response
@checked
async def ws_set_mode(manager: Manager, msg: dict) -> None:
    manager.set_mode(msg["mode"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/override",
        vol.Required("room_id"): str,
        vol.Required("action"): vol.In(("temp", "off", "clear")),
        vol.Optional("temp"): vol.All(vol.Coerce(float), vol.Range(5, 30)),
        vol.Optional("minutes"): vol.All(int, vol.Range(1, 10080)),
    }
)
@websocket_api.async_response
@checked
async def ws_override(manager: Manager, msg: dict) -> None:
    room = manager.rooms[msg["room_id"]]
    if msg["action"] == "clear":
        room.clear_override()
    elif msg["action"] == "off":
        room.set_override(off=True, permanent=True)
    elif "temp" not in msg:
        raise ModelError("Temperatur fehlt")
    else:
        room.set_override(temp=msg["temp"], minutes=msg.get("minutes"))
