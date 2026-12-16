"""Privacy switch. Shown only for cameras whose list entry asks for it."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from homeassistant.components.switch import SwitchEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.typing import ConfigType, DiscoveryInfoType

from .client import call, privacy_on
from .const import DOMAIN, control_ids

SCAN_INTERVAL = timedelta(seconds=60)


async def async_setup_platform(
    hass: HomeAssistant,
    config: ConfigType,
    async_add_entities: AddEntitiesCallback,
    discovery_info: DiscoveryInfoType | None = None,
) -> None:
    """Add a privacy switch for each camera that has one."""
    async_add_entities(
        [PrivacySwitch(cam) for cam in hass.data[DOMAIN] if cam["privacy"]],
        update_before_add=False,
    )


class PrivacySwitch(SwitchEntity):
    """Lens privacy. On means the picture is covered."""

    _attr_has_entity_name = True
    _attr_name = "Privacy"
    _attr_icon = "mdi:eye-off"

    def __init__(self, cam: dict[str, Any]) -> None:
        """Store the camera. The password is not an attribute."""
        self._cam = cam
        slug = cam["slug"]
        self.entity_id = control_ids(slug, cam)["privacy"]
        self._attr_unique_id = f"{slug}_privacy"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, slug)},
            name=cam["name"],
            manufacturer="TP-Link",
            model="Tapo",
        )
        self._on: bool | None = None
        self._ok = True

    @property
    def is_on(self) -> bool | None:
        """True when privacy is covering the lens."""
        return self._on

    @property
    def available(self) -> bool:
        """False when the camera did not answer the last check."""
        return self._ok

    async def async_update(self) -> None:
        """Read privacy from the camera."""
        try:
            self._on = await self.hass.async_add_executor_job(
                privacy_on,
                self._cam["host"],
                self._cam["username"],
                self._cam["password"],
            )
            self._ok = True
        except Exception:
            self._ok = False

    async def async_turn_on(self, **kwargs: Any) -> None:
        """Cover the lens."""
        await self.hass.async_add_executor_job(
            call,
            self._cam["host"],
            self._cam["username"],
            self._cam["password"],
            "setPrivacyMode",
            True,
        )
        self._on = True
        self._ok = True
        self.async_write_ha_state()

    async def async_turn_off(self, **kwargs: Any) -> None:
        """Uncover the lens."""
        await self.hass.async_add_executor_job(
            call,
            self._cam["host"],
            self._cam["username"],
            self._cam["password"],
            "setPrivacyMode",
            False,
        )
        self._on = False
        self._ok = True
        self.async_write_ha_state()
