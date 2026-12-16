"""Cameras from cameras.yaml, streamed by Home Assistant's go2rtc."""

from __future__ import annotations

import logging
from typing import Any

import probatio

from homeassistant.const import CONF_HOST, CONF_NAME, CONF_PASSWORD, CONF_USERNAME
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv, discovery
from homeassistant.helpers.typing import ConfigType

from .const import DOMAIN, slugify, stream_path

_LOGGER = logging.getLogger(__name__)

CONFIG_SCHEMA = probatio.Schema(
    {
        DOMAIN: probatio.Schema(
            {
                probatio.Required(CONF_USERNAME): cv.string,
                probatio.Required(CONF_PASSWORD): cv.string,
                probatio.Required("cameras"): probatio.All(
                    cv.ensure_list,
                    [
                        probatio.Schema(
                            {
                                probatio.Required(CONF_NAME): cv.string,
                                probatio.Required(CONF_HOST): cv.string,
                                probatio.Optional("talk", default=False): cv.boolean,
                                probatio.Optional("siren", default=False): cv.boolean,
                                probatio.Optional("privacy", default=False): cv.boolean,
                                probatio.Optional("ptz", default=False): cv.boolean,
                                probatio.Optional("main", default="stream1"): cv.string,
                                probatio.Optional("sub", default="stream2"): cv.string,
                            }
                        )
                    ],
                ),
            }
        )
    },
    extra=probatio.ALLOW_EXTRA,
)


def _prepare(conf: dict[str, Any]) -> list[dict[str, Any]]:
    """Normalize the list. Reject two cameras that would share an entity id."""
    prepared: list[dict[str, Any]] = []
    seen: set[str] = set()
    for raw in conf["cameras"]:
        name = str(raw[CONF_NAME]).strip()
        host = str(raw[CONF_HOST]).strip()
        slug = slugify(name)
        if not name or not host or " " in host or "@" in host:
            raise ValueError(f"Check the name and address for {raw.get(CONF_NAME)!r}")
        if slug in seen:
            raise ValueError(f"Two cameras would both be called {slug}")
        seen.add(slug)
        prepared.append(
            {
                "name": name,
                "host": host,
                "slug": slug,
                "username": conf[CONF_USERNAME],
                "password": conf[CONF_PASSWORD],
                "talk": bool(raw["talk"]),
                "siren": bool(raw["siren"]),
                "privacy": bool(raw["privacy"]),
                "ptz": bool(raw["ptz"]),
                "main": stream_path(str(raw["main"]), "stream1"),
                "sub": stream_path(str(raw["sub"]), "stream2"),
            }
        )
    return prepared


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Load the camera list."""
    conf = config[DOMAIN]
    try:
        cameras = _prepare(conf)
    except ValueError as err:
        _LOGGER.error("cameras.yaml: %s", err)
        return False

    if cameras and not str(conf[CONF_USERNAME]).strip():
        _LOGGER.error("cameras.yaml needs the Camera Account username and password")
        return False
    if cameras and not str(conf[CONF_PASSWORD]).strip():
        _LOGGER.error("cameras.yaml needs the Camera Account password")
        return False

    hass.data[DOMAIN] = cameras
    for platform in ("camera", "switch", "button"):
        hass.async_create_task(
            discovery.async_load_platform(hass, platform, DOMAIN, {}, config)
        )
    return True
