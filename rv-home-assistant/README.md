# Brinkley tablet

Home Assistant for one Brinkley fifth wheel. A Beelink mini PC in a cabinet runs Home Assistant OS. A wall-mounted Android tablet is the only screen.

Slides, awnings, and leveling jacks are not on the tablet. The automations do not switch them, close a breaker, or reset the shore-power monitor.

The pictures below are a mockup with sample numbers, so you can see the layout before anything is paired. Live numbers replace them after the install guide is done.

![Home page on the tablet](docs/images/brinkley-home.png)

![Victron page: inverter switch, shore limit, Remote Console](docs/images/brinkley-victron.png)

The camera wall and the full-screen camera page are HTML mockups: [eight live tiles](mockup/cameras.html), [one camera, with Back, talk, siren, privacy, and pan-tilt](mockup/camera-live.html).

![Leak sensors, with one sensor wet](docs/images/brinkley-sensors-leak.png)

## What is in here

| Path | What it is |
| --- | --- |
| `configuration.yaml` | Loads the packages, the dark theme, and the Brinkley dashboard |
| `packages/` | One file per system. Read-only roll-ups the tablet uses |
| `optional/victron_modbus.yaml` | Cerbo Modbus, off until you copy it into `packages/` |
| `dashboards/brinkley.yaml` | The tablet UI |
| `custom_templates/rv_source.jinja` | How a tile decides which live sensor to show |
| `esphome/` | Phase 2 CAN listener and a commented device template |
| `docs/INSTALL.md` | The click-by-click setup |
| `docs/NETWORK.md` | One T-Mobile gateway, then the roof antenna |
| `docs/hacs-list.yaml` | Marketplace / HACS install order |
| `docs/PHASE2-CAN.md` | Optional CAN bridge |
| `docs/ADDING-DEVICES.md` | Mopeka, Starlink, Peplink, TPMS, more sensors |
| `secrets.yaml.example` | Shape of the secrets file. No real secrets |

Copy `secrets.yaml.example` to `secrets.yaml` on the Beelink before the first start, and replace the placeholders. `cameras.yaml` reads the camera account from that file with `!secret`. `victron_host` is used only if you turn Modbus on. Do not commit `secrets.yaml`.

## Status of each piece

Nothing below was run against this coach. The YAML was checked with Home Assistant 2026.12.2 (`check_config`), including the optional Modbus file with a placeholder Cerbo address. Pairing happens in the coach.

| Piece | How it connects | Status |
| --- | --- | --- |
| Victron Cerbo | Built-in **Victron GX** over MQTT on the coach LAN. Readings and the controls Venus exposes: inverter switch, shore current limit, ESS, relays. | Ready to add. Needs MQTT on, and Remote Console on LAN for the embedded Cerbo screen. Not tested on this coach. |
| Victron Modbus | Optional YAML, unit id 100, registers from Victron's published list rev 3.71. Read only. | Written, not enabled, not tested. It does not change the inverter switch or the shore current limit. Those need MQTT, or the Remote Console page. |
| Victron VRM | Marketplace integration `jayjojayson/hass-victron-vrm-api`, only if the Cerbo cannot be reached locally. | Documented. Needs a token and internet. Not installed by the YAML. |
| Tapo plugs and bulbs | Built-in **TP-Link Smart Home**. | Ready. Depends on the model being on the supported list and on Third-Party Compatibility in the Tapo app. |
| Tapo cameras | One list in `cameras.yaml`. RTSP from the Tapo camera account, played live through built-in go2rtc. The wall uses the small stream. A tap uses the large stream. | Ready to fill in. Needs each camera's address and the camera account. Not tested on this coach's models. |
| Tapo H500 hub | Same TP-Link integration, plus Matter for some sensors. | **Limited.** The hub often authenticates and still returns no child list. Matter on the H500 does not include the T300 leak sensor. Battery cameras that only exist on the hub may have no live view. Details are in the install guide. |
| Tapo T300 leak pucks | Moisture sensors once a supported hub lists them. | Dashboard tiles and the phone/tablet alert are done and the alert is **on**. If the H500 will not list them, pair the pucks to an H100 or H200. Until a sensor exists, the page does not pretend they are dry. |
| OneControl / Brinkley Connect | Bluetooth, Marketplace integration `phurth/ha-onecontrol`. | Phase 1. Needs on-site pairing and the panel PIN. Cover control stays off. Not tested on this panel. |
| OneControl CAN | ESPHome package `andrewcfitz/esphome-onecontrol` v1.2. | Phase 2 template only. Every device line is commented out. Addresses must be discovered on this coach. |
| Hughes Power Watchdog | Bluetooth, `john-k-mcdowell/My-Hughes-Power-Watchdog`. | Ready to add. Close the phone app so it can connect. Not tested on this unit. Volts, amps, watts, line status, and error text are on the Power page. |
| Tablet UI | Mushroom, Power Flow Card Plus, mini-graph-card, auto-entities, card-mod, kiosk-mode. | YAML is in the repo. Cards have to be installed from the Marketplace before the page renders. |
| Automations | Leak is on. Low battery, shore lost, Watchdog fault, tank full, fresh low, and freeze start **off**. | They notify. They do not switch loads. |

## Dashboard pages

The tablet opens `http://homeassistant.local:8123/brinkley-rv/home?kiosk`.

| Page | What it shows |
| --- | --- |
| Home | Battery percent shown large, volts, amps, watts, time to go, Cerbo shore volts/amps/watts/Hz, Watchdog line volts, solar, loads, tanks, lights |
| Power | Flow diagram, solar watts and yield, AC and DC loads, Cerbo shore input, Watchdog at the pedestal |
| Victron | Inverter switch with a confirm step, shore current limit, ESS when the Cerbo has it, relays, the Cerbo Remote Console, and VRM |
| Lights | Coach lights and Tapo plugs. One button turns lights off and leaves the pump and plugs alone |
| Cameras | Live wall of every camera in `cameras.yaml`. Tap one for the large picture, Back to the wall |
| Water | Tanks, pump, heaters, thermostat if the panel has one |
| Sensors | Leak tiles, temperatures, humidity, alert switches |

## Cards to install

Install order is `docs/hacs-list.yaml`. Short version: Mushroom, Power Flow Card Plus, card-mod, auto-entities, mini-graph-card, kiosk-mode, then OneControl, then Hughes Power Watchdog.

## Check the YAML

From a machine with Docker, in this folder:

```bash
docker run --rm -v "$PWD":/config ghcr.io/home-assistant/home-assistant:stable \
  python -m homeassistant --script check_config -c /config
```

The optional Modbus file is not part of that check until it is copied into `packages/`. A second check with it enabled needs a `secrets.yaml` that contains `victron_host`. Home Assistant 2026 reads every YAML file under `packages/`, including subfolders, which is why the optional file lives outside that folder.
