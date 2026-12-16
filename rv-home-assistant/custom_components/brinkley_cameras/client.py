"""Camera-account calls. The RTSP password never goes into a log line."""

from __future__ import annotations

import logging
import threading

_LOGGER = logging.getLogger(__name__)
_CLIENTS: dict[str, object] = {}
_LOCKS: dict[str, threading.Lock] = {}


def _lock(host: str) -> threading.Lock:
    lock = _LOCKS.get(host)
    if lock is None:
        lock = threading.Lock()
        _LOCKS[host] = lock
    return lock


def _connect(host: str, username: str, password: str):
    from pytapo import Tapo

    return Tapo(host, username, password)


def call(host: str, username: str, password: str, method: str, *args):
    """Run one pytapo method. One retry with a fresh login."""
    lock = _lock(host)
    with lock:
        last_error: Exception | None = None
        for attempt in (1, 2):
            try:
                client = _CLIENTS.get(host)
                if client is None or attempt == 2:
                    client = _connect(host, username, password)
                    _CLIENTS[host] = client
                return getattr(client, method)(*args)
            except Exception as err:
                last_error = err
                _CLIENTS.pop(host, None)
        _LOGGER.warning("Camera %s did not accept %s", host, method)
        raise last_error if last_error else RuntimeError(method)


def privacy_on(host: str, username: str, password: str) -> bool:
    """True when the lens cover is closed."""
    result = call(host, username, password, "getPrivacyMode")
    if isinstance(result, dict):
        return result.get("enabled") == "on"
    return False


def nudge(host: str, username: str, password: str, x: int, y: int, step: int) -> None:
    """Move a pan-tilt camera a short step. Some models want a different command."""
    try:
        call(host, username, password, "moveMotor", x, y)
    except Exception:
        call(host, username, password, "moveMotorStep", step)


def siren(host: str, username: str, password: str, on: bool) -> None:
    """Sound or silence the camera siren."""
    if on:
        try:
            call(host, username, password, "startManualAlarm")
        except Exception:
            call(host, username, password, "setSirenStatus", True)
        return
    try:
        call(host, username, password, "stopManualAlarm")
    except Exception:
        call(host, username, password, "setSirenStatus", False)
