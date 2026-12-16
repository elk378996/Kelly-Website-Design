"""Siren and pan-tilt. Only the controls marked on that camera are created."""

from __future__ import annotations

from typing import Any

from homeassistant.components.button import ButtonEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.typing import ConfigType, DiscoveryInfoType

from .client import nudge, siren
from .const import DOMAIN, control_ids

_PTZ = (
    ("left", "Left", "mdi:arrow-left", -15, 0, 270),
    ("right", "Right", "mdi:arrow-right", 15, 0, 90),
    ("up", "Up", "mdi:arrow-up", 0, 15, 0),
    ("down", "Down", "mdi:arrow-down", 0, -15, 180),
)


async def async_setup_platform(
    hass: HomeAssistant,
    config: ConfigType,
    async_add_entities: AddEntitiesCallback,
    discovery_info: DiscoveryInfoType | None = None,
) -> None:
    """Add siren and pan-tilt buttons from the camera list."""
    entities: list[ButtonEntity] = []
    for cam in hass.data[DOMAIN]:
        if cam["siren"]:
            entities.append(SirenButton(cam, on=True))
            entities.append(SirenButton(cam, on=False))
        if cam["ptz"]:
            entities.extend(PanButton(cam, spec) for spec in _PTZ)
    async_add_entities(entities)


class SirenButton(ButtonEntity):
    """Start or stop the siren."""

    _attr_has_entity_name = True

    def __init__(self, cam: dict[str, Any], on: bool) -> None:
        """Store which way this button runs."""
        self._cam = cam
        self._on = on
        slug = cam["slug"]
        ids = control_ids(slug, cam)
        self.entity_id = ids["siren"] if on else ids["siren_stop"]
        self._attr_unique_id = f"{slug}_{'siren' if on else 'stop_siren'}"
        self._attr_name = "Siren" if on else "Stop siren"
        self._attr_icon = "mdi:alarm-light" if on else "mdi:alarm-light-off"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, slug)},
            name=cam["name"],
            manufacturer="TP-Link",
            model="Tapo",
        )

    async def async_press(self) -> None:
        """Send the siren command."""
        await self.hass.async_add_executor_job(
            siren,
            self._cam["host"],
            self._cam["username"],
            self._cam["password"],
            self._on,
        )


class PanButton(ButtonEntity):
    """One nudge of a pan-tilt camera."""

    _attr_has_entity_name = True

    def __init__(self, cam: dict[str, Any], spec: tuple) -> None:
        """Store the direction."""
        key, name, icon, x, y, step = spec
        self._cam = cam
        self._x = x
        self._y = y
        self._step = step
        slug = cam["slug"]
        self.entity_id = control_ids(slug, cam)[key]
        self._attr_unique_id = f"{slug}_{key}"
        self._attr_name = name
        self._attr_icon = icon
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, slug)},
            name=cam["name"],
            manufacturer="TP-Link",
            model="Tapo",
        )

    async def async_press(self) -> None:
        """Nudge the camera."""
        await self.hass.async_add_executor_job(
            nudge,
            self._cam["host"],
            self._cam["username"],
            self._cam["password"],
            self._x,
            self._y,
            self._step,
        )
