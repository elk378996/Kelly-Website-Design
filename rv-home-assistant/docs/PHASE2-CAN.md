# Phase 2 — optional CAN bridge

Phase 1 is Bluetooth, from the Beelink, using OneControl. Do that first. It already covers lights, tanks, the pump, water heaters, and climate when those devices are on the panel's Bluetooth gateway.

Phase 2 is a small board tapped onto the coach's OneControl CAN wires. People build it when Bluetooth cannot reach, or when a device never appears in the app or in Home Assistant. It is optional. The tablet works without it.

Two public write-ups are the prior art for Brinkley coaches:

- [andrewcfitz/esphome-onecontrol](https://github.com/andrewcfitz/esphome-onecontrol) — the ESPHome package this template uses, pinned to `v1.2`.
- [FortWorthMadScientist/Brinkley_HomeAssistant](https://github.com/FortWorthMadScientist/Brinkley_HomeAssistant) — one owner's CAN notes, including addresses from that specific coach.
- [andrewcfitz/brinkley-z3515-homeassistant](https://github.com/andrewcfitz/brinkley-z3515-homeassistant) — another owner's notes. The CAN piece there was still in progress when this project was written.

Those addresses are evidence from those coaches. They are not the addresses on yours.

## Safety

The CAN bus is the same bus the slides, awnings, levelers, and brakes sit on. This template does not send anything until you uncomment a device. Every device line ships commented out, with `dev_addr: "0x00"`. `0x00` is a placeholder, not a node.

A relay ON frame and a motor FORWARD frame are the same shape. The package sends a command only to an address you typed in. If you type a slide's address into a light entry, the slide can move. There is no second check on the wire.

Rules for this coach:

- Flash `esphome/brinkley-discover.yaml` first. It only listens.
- Copy addresses from your own `oc.discover` log. Do not copy them from the FortWorth repo, from a forum, or from this file's comments.
- Uncomment one light. Confirm that exact light changes, and nothing else does. Then do the next.
- Pump and water heater get a turn only while you are standing at the coach.
- Do not add slides, awnings, jacks, or levelers. Do not copy the awning timer blocks from the other Brinkley repository onto this tablet. This dashboard has nowhere for them, and it should stay that way.
- Leave the Waveshare 120 ohm jumper **off** if you are tapping the middle of a bus that already has its two end resistors. A third resistor makes the bus worse.
- Never land a GPIO pin on CAN-H or CAN-L. The transceiver does that.

## Hardware

The package's recommended board is the Waveshare ESP32-S3-RS485-CAN. It takes coach 12 V on the screw terminals (7–36 V), and its board file already sets CAN TX to GPIO15 and CAN RX to GPIO16.

A different ESP32 plus a separate CAN transceiver also works, which is what the FortWorth coach used (GPIO5 and GPIO4 on that build). If you do that, you are not using the Waveshare board file, and you have to follow that board's pin notes instead of mixing the two pin maps.

CAN-H goes to CAN-H. CAN-L goes to CAN-L. Reversing them means the log stays at zero frames while Wi-Fi still looks fine.

Where the pair is in a Brinkley depends on the floorplan. The other builds tapped the Lippert backbone that the OneControl modules already use. Find that twisted pair. Do not unplug factory modules to "see what happens." The proof that you found the bus is a rising frame count in the log, not a guess at a connector.

The FortWorth coach was observed at 250 kbit/s. Treat that as a note from that coach. The v1.2 package sets the speed. Do not add a second speed in this YAML.

## Install ESPHome, then flash the listener

1. On the Beelink: **Settings → Add-ons → Add-on store → ESPHome Device Builder**. Install, start on boot, start it.
2. Copy `esphome/secrets.yaml.example` to `esphome/secrets.yaml` on the Beelink (the Samba share, inside `config/esphome`). Put the coach Wi-Fi name and password in it. For the encryption key, let the ESPHome wizard generate one and paste that in, or it will show a key when you create a device.
3. In ESPHome, create a device named `brinkley-can-discover`. Replace the generated YAML with `esphome/brinkley-discover.yaml`.
4. Validate. Then install over USB the first time. Use a data cable. A charge-only cable never shows a serial port.
5. After it is on Wi-Fi, open **Logs**. You want lines like:

```text
[oc.discover] node 0x21  LATCHING_RELAY(3)  WATER_PUMP(5)  instance 0
[oc.discover] node 0xEC  TANK_SENSOR(10)  FRESH_TANK(67)  instance 0
```

A full coach prints a few dozen nodes, including motors. Write down the motors so you know which addresses not to use. A node with no function name is skipped by discovery; toggling it from the Brinkley Connect app and watching which address changes is how those get found.

If the log never prints `oc.discover`, Wi-Fi can still be fine. Check CAN-H, CAN-L, polarity, power to the transceiver, and that the coach panel is awake.

## Turn on one real device

Edit `esphome/brinkley-onecontrol.yaml`. Uncomment a single block. Replace `0x00` with the address from your log, in quotes, like `"0x21"`. Match the file to the function name:

| Log says | Fixture behaves | File |
| --- | --- | --- |
| `DIMMABLE_LIGHT` | Dims smoothly | `devices/dimmable_light.yaml` |
| `DIMMABLE_LIGHT` | Strobes or flickers when dimmed | `devices/dimmable_light_switched.yaml` |
| `LATCHING_RELAY` | On and off, and it is a light | `devices/relay_light.yaml` |
| `LATCHING_RELAY` | Pump, water heater, tank heater | `devices/relay_switch.yaml` |
| Tank | Level only, nothing is transmitted | `devices/tank.yaml` |

The wrong light file does not dim badly. It usually does nothing, because a dimmer command and a relay command are different frames and each side ignores the other.

Flash again. The first command should be a light you can see, not the pump. Turn it on from the tablet's Lights page, watch the lamp, turn it off. If a different lamp moves, you have the wrong address. Comment the block back out before you try another.

Tank percentages from these probes come in coarse steps, often about 33 points. The tablet's Water page says that so it does not look like a stuck gauge.

`battery.yaml` in the upstream package polls addresses from the coach it was written on. Leave it commented unless you have read that file and your log shows a reason to use it. House battery voltage is already on the Power page from the Cerbo.

## Climate

The ESPHome package has no thermostat device file. If the Bluetooth integration did not create a climate entity, CAN phase 2 as shipped here will not create one either. A Coleman or similar thermostat that is not on the Lippert bus will not appear.

## After it works

The tablet already picks up lights, tanks, the pump, and heaters by their names. You should not have to edit the dashboard. If a tank lands on the wrong tile, use **Sensors → If a number looks wrong**.
