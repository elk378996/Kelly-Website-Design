"""RTSP cameras. go2rtc turns the stream into WebRTC for the tablet."""

from __future__ import annotations

from typing import Any

from homeassistant.components.camera import (
    Camera,
    CameraEntityCapabilities,
    CameraEntityFeature,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.typing import ConfigType, DiscoveryInfoType

from .const import DOMAIN, control_ids, rtsp_url


async def async_setup_platform(
    hass: HomeAssistant,
    config: ConfigType,
    async_add_entities: AddEntitiesCallback,
    discovery_info: DiscoveryInfoType | None = None,
) -> None:
    """Create a small stream and a large stream for each camera."""
    entities: list[BrinkleyCamera] = []
    for cam in hass.data[DOMAIN]:
        entities.append(BrinkleyCamera(cam, sub=True))
        entities.append(BrinkleyCamera(cam, sub=False))
    async_add_entities(entities)


class BrinkleyCamera(Camera):
    """One Tapo RTSP stream."""

    _attr_supported_features = CameraEntityFeature.STREAM
    _attr_has_entity_name = False

    def __init__(self, cam: dict[str, Any], sub: bool) -> None:
        """Set up the stream. The password stays off the entity state."""
        super().__init__()
        self._cam = cam
        self._sub = sub
        slug = cam["slug"]
        ids = control_ids(slug, cam)
        self.entity_id = ids["sub"] if sub else ids["main"]
        self._attr_unique_id = f"{slug}_{'sub' if sub else 'main'}"
        self._attr_name = cam["name"]
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, slug)},
            name=cam["name"],
            manufacturer="TP-Link",
            model="Tapo",
        )
        path = cam["sub"] if sub else cam["main"]
        self._stream = rtsp_url(cam["username"], cam["password"], cam["host"], path)
        self._ids = ids
        self._attr_camera_entity_capabilities = CameraEntityCapabilities(
            two_way_audio=(not sub) and bool(cam["talk"])
        )

    async def stream_source(self) -> str:
        """RTSP address go2rtc will pull. The wall uses the small stream."""
        return self._stream

    async def async_camera_image(
        self, width: int | None = None, height: int | None = None
    ) -> bytes | None:
        """Skip extra snapshots. Live view uses the WebRTC stream."""
        return None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Tell the wall which controls this camera has."""
        return {
            "brinkley_role": "sub" if self._sub else "main",
            "brinkley_name": self._cam["name"],
            "brinkley_main": self._ids["main"],
            "brinkley_talk": self._cam["talk"],
            "brinkley_privacy": self._ids["privacy"],
            "brinkley_siren": self._ids["siren"],
            "brinkley_siren_stop": self._ids["siren_stop"],
            "brinkley_left": self._ids["left"],
            "brinkley_right": self._ids["right"],
            "brinkley_up": self._ids["up"],
            "brinkley_down": self._ids["down"],
        }
