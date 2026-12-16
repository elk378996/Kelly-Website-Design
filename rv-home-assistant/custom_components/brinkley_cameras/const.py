"""Shared names for the Brinkley camera list."""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import quote

DOMAIN = "brinkley_cameras"

_SLUG = re.compile(r"[^a-z0-9]+")
_STREAM = re.compile(r"^stream[1-9]$")


def slugify(name: str) -> str:
    """Turn a camera name into an entity id piece."""
    slug = _SLUG.sub("_", name.strip().lower()).strip("_")
    return slug or "camera"


def stream_path(value: str, default: str) -> str:
    """Accept Tapo's stream1, stream2, and the dual-lens stream6 and stream7."""
    path = (value or default).strip()
    if path not in {"stream1", "stream2", "stream6", "stream7"} and not _STREAM.match(path):
        raise ValueError(path)
    return path


def rtsp_url(username: str, password: str, host: str, path: str) -> str:
    """Build the camera-account RTSP URL without logging it."""
    user = quote(username, safe="")
    secret = quote(password, safe="")
    return f"rtsp://{user}:{secret}@{host}:554/{path}"


def control_ids(slug: str, cam: dict[str, Any]) -> dict[str, str]:
    """Entity ids the tablet uses. Empty means that control is not on this camera."""
    return {
        "main": f"camera.{slug}",
        "sub": f"camera.{slug}_sub",
        "privacy": f"switch.{slug}_privacy" if cam["privacy"] else "",
        "siren": f"button.{slug}_siren" if cam["siren"] else "",
        "siren_stop": f"button.{slug}_stop_siren" if cam["siren"] else "",
        "left": f"button.{slug}_left" if cam["ptz"] else "",
        "right": f"button.{slug}_right" if cam["ptz"] else "",
        "up": f"button.{slug}_up" if cam["ptz"] else "",
        "down": f"button.{slug}_down" if cam["ptz"] else "",
    }
