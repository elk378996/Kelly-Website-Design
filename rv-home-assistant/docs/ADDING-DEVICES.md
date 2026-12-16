# Adding something later

The tablet pages fill in from names and device types. You usually add the device in **Settings → Devices & services**, restart if asked, and look at the page that matches it. You do not edit the dashboard for a new light, plug, camera, or leak puck.

If a new sensor shows up on the wrong tile, open **Sensors → If a number looks wrong** and paste the entity id into that one box.

## Mopeka propane

Home Assistant has a built-in **Mopeka** integration. It uses Bluetooth. Supported heads include Pro Plus, Pro Check, Pro-200, and Lippert BottleCheck.

The tank is often on the tongue, far from the cabinet. If the Beelink never sees it, the antenna extension may be enough. If it is not, a Bluetooth proxy near the tanks is the next step, same idea as the shore-power monitor.

When you add the device, set the medium to **Propane**. The reading is a percentage. The Water page has a Propane gauge that appears when a sensor whose name contains propane (or LPG) reports a percent. BottleCheck follows the same integration.

## Temperature and leak sensors that are not Tapo

Tapo T310 and T315 (temperature and humidity) can come through the H500's Matter bridge even when the T300 leak pucks cannot. **Add integration → Matter**, and use the code under the hub's **Bind to Matter** screen. They show on the Sensors page because that page lists every temperature and humidity sensor except the mini PC's own.

Other brands (Aqara, YoLink, Govee, a simple ESPHome probe) show up the same way once their own integration is added. A leak sensor from another brand counts too, as long as Home Assistant marks it moisture or the name contains "leak". The red banner and the phone alert then include it. You do not add a new automation.

YoLink needs its own hub. That is separate from the H500.

## Starlink

The built-in **Starlink** integration talks to the dish on the local network. It does not use a cloud login.

If the dish is in bypass mode behind the Peplink, the router has to have a route to the dish or the integration cannot see it. Home Assistant's Starlink page says this directly. That route is a router setting.

Useful sensors once it is in: connected, ping, signal quality, obstruction, snow-melt heat, and power. This project does not put a Stow or Restart button on the tablet. Those exist on the integration. Leave them off the kiosk so a stray tap does not stow the dish.

## Peplink

There is no built-in Peplink integration. The maintained Marketplace one is [chicagoandy/ha-peplink-router](https://github.com/chicagoandy/ha-peplink-router). It talks to the router on the coach LAN: which WAN is up, cellular signal, data allowance, and clients.

It can also reboot the router and, on newer firmware with a Care plan, reboot or stow a WAN named Starlink. Do not put those buttons on the tablet. Read-only sensors are the useful part. If you add a page later, keep it to WAN up/down and signal.

## TPMS

There is no single Home Assistant integration for every tire monitor. Lippert's tire display is often its own screen and is not the OneControl panel this project pairs.

What works depends on the brand:

- A Bluetooth sensor that Home Assistant or an ESPHome Bluetooth proxy can hear can be added with a TPMS-specific custom integration or with ESPHome's BLE client, once you know the brand and the sensor name it advertises.
- A monitor that only speaks a closed radio to its own display will not appear here. The brand display stays the tool for those.

When you know the brand, add that integration and then decide if a tire page is worth a dashboard edit. This repo does not ship tire cards, because a wrong pressure formula is worse than no card.

## Another Tapo camera

Open `cameras.yaml`, copy one camera block, set the name and the address, and set talk, siren, privacy, and ptz to match that camera. Restart Home Assistant. The Cameras page picks it up. There is no second list.

The camera needs its own address and a Camera Account, as in the install guide. A camera that only exists on the H500, or a battery camera with no RTSP stream, will not appear.

## Another leak puck

Pair it in the Tapo app to a hub Home Assistant can actually list (H100 or H200 if the H500 still will not enumerate children). It shows up as a moisture sensor. The Sensors page tile and the leak alert both pick it up. Wet is red. Dry is green.

## Bluetooth range in general

One radio in a cabinet will not hear everything on a fifth wheel. Priority for the built-in adapter, or the USB adapter on the Beelink, is the OneControl panel, because a PIN panel has to pair there. The Watchdog and a Mopeka head can move to an ESPHome Bluetooth proxy placed near them. Push-to-pair OneControl can use a proxy. PIN OneControl cannot use a proxy for the first pairing.

Build a proxy only after the basic tablet is working. ESPHome Device Builder is already the tool Phase 2 uses. A proxy is a separate small board, not the CAN board, unless you deliberately combine them later.
