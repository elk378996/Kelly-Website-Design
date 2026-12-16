# Put the Brinkley tablet online

This is the click-by-click guide. You do it once, with a laptop, sitting in the coach. After that, the wall tablet is the only thing you touch.

The mini PC stays in the cabinet. You do not need to open its menus day to day.

Nothing here moves a slide, an awning, or a leveling jack. Those stay on the factory panel.

## Words that show up once

- **Beelink** is the small computer in the cabinet. Home Assistant runs on it.
- **Home Assistant** is the program that talks to the coach and draws the tablet screens.
- **Cerbo** is the Victron box. It already knows the battery, solar, and inverter.
- **Brinkley Connect** is the phone app for the coach panel. The panel itself is a Lippert OneControl Bluetooth box.
- **H500** is the Tapo hub. Cameras and the water-leak pucks talk to it.
- **Marketplace** is where extra Home Assistant pieces are downloaded. Older write-ups call it HACS. Same place.

## On the table before you start

- The Beelink, its power brick, and an Ethernet cable to the coach router.
- A monitor and a keyboard, only for the first boot. HDMI is on the Beelink.
- A USB stick, 8 GB or larger. Everything on it will be erased.
- A second USB stick, or the same one later, if you would rather not juggle. One stick is enough if you do the steps in order.
- A laptop on the same Wi-Fi as the coach, for downloading files and copying them over.
- The tablet, plugged in, on the coach Wi-Fi.
- The Cerbo on the same network as the Beelink. A network cable is better than Wi-Fi for both the Cerbo and the Beelink.
- A USB Bluetooth adapter with a short extension cable. The Beelink's own Bluetooth is inside a cabinet and often cannot reach the panel and the shore-power monitor. Plug the adapter in, and leave the antenna outside the metal box.
- The 6-digit PIN sticker from the coach panel, and the login for the Tapo app.
- A card and a pen. The Home Assistant password goes on that card, and the card stays in the cabinet.

## 1. Download two files on the laptop

1. Home Assistant for a normal PC, not a Raspberry Pi and not a virtual machine. On [the Home Assistant OS release page](https://github.com/home-assistant/operating-system/releases) download the file whose name starts with `haos_generic-x86-64` and ends with `.img.xz`. Do not download the `.qcow2`, `.vmdk`, or `ova` file.
2. Ubuntu Desktop, from [ubuntu.com/download/desktop](https://ubuntu.com/download/desktop). You only use it once, to wipe the Beelink. You do not install Ubuntu onto the Beelink.

Copy both files somewhere you can find them. A USB hard drive is fine if the Ubuntu stick is the only stick you have.

## 2. Make the Ubuntu USB stick

On the laptop, install [balenaEtcher](https://etcher.balena.io/). Open it, pick the Ubuntu file, pick the USB stick, and flash. This erases the stick.

## 3. Turn Secure Boot off on the Beelink

Home Assistant will not boot if Secure Boot is on.

1. Plug in the monitor, keyboard, and the Ubuntu stick. Do not plug in the coach Ethernet yet if you want the boot menu to stay simple. Power can be plugged in.
2. Turn the Beelink on and tap **Delete** or **F7** as soon as the logo appears. One of those opens the BIOS. If you miss it, hold the power button until it turns off, then try again.
3. Find **Secure Boot** and set it to **Disabled**. It is often under Boot or Security.
4. If you see **Fast Boot**, turn that off too.
5. Save and exit. The key is usually **F10**.

## 4. Wipe the Beelink and put Home Assistant on it

This erases the Beelink completely. That is what you want. Photos and files on it need to be somewhere else first.

1. Boot from the Ubuntu stick. The boot menu is **F7** on many Beelink models. Choose the USB stick, not the internal drive.
2. Choose **Try Ubuntu**. Do not choose Install Ubuntu.
3. When the desktop appears, plug in the drive that holds the Home Assistant `.img.xz` file, or download that file again in Ubuntu's browser.
4. Open **Terminal** from the app grid.
5. Type `lsblk` and press Enter. You are looking for the internal drive. It is the large disk, often named `nvme0n1` or `sda`. The Ubuntu stick is the smaller one, often `sdb`, and it has a partition that says it is mounted. **The internal drive is the one you will erase. The USB stick is not.** If you are not sure which is which, stop and look at the sizes. The Beelink's drive is the big one.
6. Install the tool that unpacks the image, then write it. Replace `nvme0n1` if your `lsblk` list used a different name. The star in the file name is fine; the shell fills in the version number.

```bash
sudo apt update
sudo apt install -y xz-utils
cd ~/Downloads
xzcat haos_generic-x86-64-*.img.xz | sudo dd of=/dev/nvme0n1 bs=4M status=progress conv=fsync
```

If the image is not in Downloads, use `cd` to the folder that has it. `ls` shows the files in the current folder.

7. Wait until the terminal gives you a new line and no error. Then shut down from the menu in the top right. Unplug the Ubuntu stick. Leave the monitor attached for the first boot.

## 5. First boot

1. Turn the Beelink on. Plug the Ethernet cable into the coach router.
2. Leave it alone for up to 20 minutes. The first start unpacks the system. Turning it off in the middle means starting this section over.
3. On the monitor you should eventually see a screen that says Home Assistant is at `http://homeassistant.local:8123`.
4. On the laptop, join the coach Wi-Fi and open that address. If the name does not open, try `http://homeassistant:8123`. If that fails, open the router's client list, find the Beelink, and use `http://` plus that IP address plus `:8123`.
5. A plain status page on port 4357 (`http://homeassistant.local:4357`) means the machine is up and Home Assistant is still starting. Wait, then try 8123 again.

## 6. Create the owner account

1. Create the account with your name and a password you will remember.
2. Write the password on the card and put the card in the cabinet. There is no "forgot password" that does not wipe the system.
3. Name the home **Brinkley**.
4. Set the location and time zone. Freeze alerts use that clock. You can drag the map to the campground later; the zone matters more than the exact pin.
5. Finish the rest of the questions however you like. Analytics is optional.
6. You land on a mostly empty Home Assistant screen. That is the right place to be.

## 7. Update Home Assistant before you add devices

The Victron connection and the Marketplace arrived in 2026. An old image will not show them.

1. Open **Settings → System → Updates**.
2. Install whatever is offered, including the operating system if it is listed.
3. Let it reboot. Give it 10 minutes.
4. Sign in again.

## 8. Copy this project onto the mini PC

Do not delete the hidden `.storage` folder. That folder is your account.

1. **Settings → Add-ons → Add-on store**.
2. Search for **Samba share**. Install it. Start it. Turn on **Start on boot** and **Show in sidebar**.
3. Open the add-on's **Configuration** tab. Set a username and a password. Save. Restart the add-on if it asks.
4. On a Windows laptop, open File Explorer and go to `\\homeassistant.local\config`. On a Mac, Finder → Go → Connect to Server → `smb://homeassistant.local/config`. Sign in with the Samba username.
5. Copy these into that config folder:
   - `configuration.yaml` (replace the one that is already there)
   - the folders `packages`, `dashboards`, `themes`, `custom_templates`, and `esphome`
6. Do not copy a file named `secrets.yaml` unless you made one yourself on this machine. The example file is only an example.
7. In Home Assistant, **Settings → System → Restart**, then **Restart Home Assistant**.
8. After it comes back, the sidebar has **Brinkley**. Open it. The pages are dark and most numbers say unavailable. That is correct. Nothing is paired yet.

If the Brinkley menu is missing, the copy did not land in the config folder, or the restart did not finish. Check that `configuration.yaml` in the share is the one from this project (it mentions Brinkley near the top).

## 9. Cerbo

The tablet talks to the Cerbo three different ways. Turn all three on. Each one feeds a different part of the screen.

### MQTT — the live numbers and the switches

This is the one that fills in battery percent, volts, amps, watts, time to go, solar, shore volts, and the inverter switch.

On the Cerbo:

1. **Settings → Integrations → MQTT Access**, and turn MQTT on. Older firmware calls this **Settings → Services → MQTT**.
2. **Settings → General → Local network security**. Unsecured is the simple choice on a coach network: Home Assistant connects with no password. Weak or Secured means you already set a password. You will type that password when Home Assistant asks. Write it on the cabinet card.
3. Note the Cerbo IP under **Settings → Network**. Give it a reserved address in the router so it does not move.

In Home Assistant:

1. **Settings → Devices & services → Add integration → Victron GX**. Use the discovered one if it is sitting there.
2. Host is `venus.local` or the Cerbo IP. Port **1883** on an unsecured profile. Port **8883** and SSL on a locked-down profile.
3. If it asks to pair, on the Cerbo open **Settings → Integrations → MQTT Devices → Pairing mode** and press Submit on the laptop within two minutes.
4. Open the Brinkley **Home** page. Battery percent, volts, amps, watts, and time to go fill in as the Cerbo publishes them. A few minutes is normal for state of charge.
5. Open **Victron**. The switch shows On, Charger only, Inverter only, and Off. Each one asks before it changes. Shore current limit is the slider for how many amps the inverter may draw from the pedestal.

The physical switch on the MultiPlus has to be **On**. If that switch is Off, the tablet can send a mode and the inverter will stay off. That is Victron's rule, same as the Cerbo screen.

MQTT is what the inverter switch, the shore current limit, ESS mode, and relay cards use. ESS cards appear only when this Cerbo has that hardware.

### Modbus TCP — a spare set of readings

Use this only if Victron GX never connects. It does not flip the inverter switch. The file in this project is read-only on purpose.

On the Cerbo: **Settings → Integrations → Modbus TCP Server → Enable**, and set access to **Read only**. Older menus call this **Settings → Services → Modbus TCP**. Leave write off.

Then follow the note at the top of `optional/victron_modbus.yaml`: put the Cerbo IP in `secrets.yaml`, copy that file to `packages/victron_modbus.yaml`, and restart.

### Remote Console on LAN — the Cerbo's own screen

This is the full Victron menu, embedded on the tablet's **Victron** page, plus an Open Remote Console button.

On the Cerbo: **Settings → Remote Console → Enable on LAN**. Turn it on. If you set a password there, the tablet will ask for it. Write that password on the cabinet card.

The address is `http://venus.local`. If that name does not open, use `http://` plus the Cerbo IP. The embedded window and the button are both set to `venus.local` in `dashboards/includes/victron.yaml`. Change both lines if you have to use the IP.

Some Cerbo firmware refuses to draw its screen inside another page. The window on the tablet stays blank, and **Open Remote Console** still works. That button is the same screen, in its own tab.

Remote Console is where charge-curve voltages, VE.Configure assistants, the Cerbo Wi-Fi setup, and anything the Victron page does not list still live. You do not lose them. They are on that page.

### VRM — Victron's website

**Open VRM** on the Victron page goes to [vrm.victronenergy.com](https://vrm.victronenergy.com). The Cerbo has to be logged into a VRM portal (**Settings → VRM online portal**), and the tablet's browser has to be logged in once. This needs internet. It is not required for the numbers or the switches on the coach network.

If MQTT and Modbus both fail, the Marketplace integration **Victron VRM API** (`https://github.com/jayjojayson/hass-victron-vrm-api`) can still read the site. It needs a token from the VRM site (Preferences → Integrations → Access tokens) and the site id from the VRM address bar. Type the token into the Home Assistant screen. Do not put it in a file you send to anyone. That path is readings only. The switches still need MQTT, or Remote Console.

## 10. Tapo plugs and lights

These use the built-in integration. You do not download a second Tapo plug integration.

1. In the Tapo app, turn on third-party access. Look under **Me → Tapo Lab → Third-Party Compatibility**, or **Me → Third-Party Compatibility**. Turn it on.
2. In Home Assistant, **Add integration → TP-Link Smart Home**.
3. Enter the email and password from the Tapo app. The email is case-sensitive. If it will not sign in, try the email with the first letter capitalized. That matches how the Tapo app stored some accounts.
4. Plugs and bulbs that are on the coach Wi-Fi should appear. Give each one a reserved address in the router if you can.
5. They show up on **Lights** on the tablet. Bulbs are with the lights. Plugs are under Tapo plugs.

## 11. The H500 hub, cameras, and T300 leak sensors

This part is uneven. The tablet is ready for leak sensors. The H500 does not always hand them over.

What works today:

- Tapo plugs and bulbs on Wi-Fi, through TP-Link Smart Home, as in the previous section.
- A plugged-in Tapo camera with its own address on the coach Wi-Fi. The Cameras page plays all of those live, at once. Battery cameras and cameras that only exist on the H500 usually cannot.

### Camera account, then the live wall

The tablet uses each camera's RTSP stream. Home Assistant's built-in go2rtc turns that into a low-delay WebRTC picture. You do not add a separate go2rtc install.

The login for that stream is the **Camera Account**, not the email you use to open the Tapo app.

1. In the Tapo app, open the camera, then the gear, then **Advanced Settings → Camera Account**.
2. Agree, and create a username and password. Both are 6 to 32 characters. Use the same username and password on every camera. Write them on the cabinet card.
3. On the mini PC, copy `secrets.yaml.example` to `secrets.yaml` if you have not already. Put the camera-account username and password in `tapo_camera_username` and `tapo_camera_password`. `cameras.yaml` already references those names with `!secret`. Do not put the password in `cameras.yaml`, and do not commit `secrets.yaml`.
4. Under `cameras:`, add one block per camera. `host` is that camera's address on the coach Wi-Fi. Give the camera a reserved address in the router so it does not move. `camera-1.local` below is a placeholder, not an address from a coach.

```yaml
username: !secret tapo_camera_username
password: !secret tapo_camera_password
cameras:
  - name: Kitchen
    host: camera-1.local
    talk: true
    siren: true
    privacy: true
    ptz: false
```

5. Restart Home Assistant. Open **Cameras** on the tablet. Every camera in the list plays at once. The name is on the tile. Tap a tile for the large picture and **Back** to return to the wall.
6. The wall uses `stream2`, the smaller picture. The large view uses `stream1`. That split is what keeps a wall of cameras from stalling the tablet. A recent Android tablet stays smooth at about **8** live tiles. Past that, the pictures stutter and the tablet gets hot. An older tablet is happier at 6. Add more in the list only if this tablet still looks steady.
7. Mark what that camera can actually do. `siren: true` adds Siren and Stop siren. Siren asks before it sounds. `privacy: true` adds Privacy, and it asks before the picture goes dark. `ptz: true` adds Up, Down, Left, and Right for a pan-tilt camera. Leave a flag `false`, or leave it out, and that control is not on the tablet.
8. `talk: true` adds Talk. Talk opens the camera's own Home Assistant picture, where **Start talking** lives. Turn that on under **Settings → System → Labs → Two-way audio**. The microphone works in the Home Assistant Android app (2026.12.1 or newer) or on an https address. A browser page on plain http, including many kiosk browsers, will not share the microphone. Tapo's camera-account stream is RTSP. TP-Link's own note says that stream does not include talk-back. Start talking reaches the speaker only when that model accepts audio back on the stream. When it stays silent, talk for that camera stays in the Tapo app. Siren, privacy, and pan-tilt use the camera account and do not depend on that.

A dual-lens camera uses different stream names. Wide lens is `stream1` and `stream2`. Telephoto is `stream6` and `stream7`. Add `main:` and `sub:` on that block only.

Do not also add the same camera in TP-Link Smart Home or in Tapo: Cameras Control. A second copy is a second stream, and the wall does not use it.

`cameras.yaml` is the only list. Another camera is another block, then a restart.

What does not work reliably:

- The H500's list of child devices over the local network. Home Assistant's library can sign into an H500 and still see zero children, even when the Tapo app shows cameras and sensors on that hub. Some firmware crashes the setup instead. That is a hub firmware limit, tracked against python-kasa, not a mistake in this project.
- Matter on the H500. TP-Link's own note says the Matter bridge can share motion sensors (T100), contact sensors (T110), and temperature sensors (T310 and T315). It does not share the T300 water-leak sensor.
- Battery cameras that only wake through the hub. Home Assistant's built-in page says hub cameras do not support live view, because a live stream would drain the battery. Some of those cameras still stream if Tapo: Cameras Control can reach them on Wi-Fi and use TP-Link's direct stream. If the camera has no address of its own, the tablet will not get a picture. The Tapo app still will.
- The tablet will not invent a "dry" reading when no leak sensor exists. The Sensors page says the sensors are not connected yet. That is intentional.

What to do for the T300 leak pucks:

1. Add the H500 in **TP-Link Smart Home** by its IP address anyway, with third-party access on. If the children appear, the leak tiles and the leak alert start working with no extra setup. A wet puck turns the tablet banner red and sends a phone notification.
2. If the H500 adds and shows no sensors, the reliable fix is a Tapo **H100 or H200** for the leak pucks only. Those hubs are on the supported list, and the T300 is a supported child on them. Cameras can stay on the H500. Pair each T300 to the smaller hub in the Tapo app, then add that hub in Home Assistant.
3. Temperature and humidity sensors (T310, T315) may show up through Matter even when the T300 does not. **Settings → Devices & services → Add integration → Matter**, using the code under the H500's **Device Settings → Bind to Matter**. Do not expect the leak pucks on that path.

The leak alert is already on. It does not close a valve. It tells you, and it paints the tablet red.

## 12. Marketplace pieces, in this order

**Settings → Marketplace**. The first time, accept the warning. If you do not see Marketplace, install updates (section 7) and look again.

For each item, **Add from link**, paste the GitHub address, choose the type it asks for, then **Install**.

Dashboard cards first:

1. `https://github.com/piitaya/lovelace-mushroom`
2. `https://github.com/flixlix/power-flow-card-plus`
3. `https://github.com/thomasloven/lovelace-card-mod`
4. `https://github.com/thomasloven/lovelace-auto-entities`
5. `https://github.com/kalkih/mini-graph-card`
6. `https://github.com/NemesisRE/kiosk-mode`

Then the coach integrations:

7. `https://github.com/phurth/ha-onecontrol` — type Integration, name OneControl
8. `https://github.com/john-k-mcdowell/My-Hughes-Power-Watchdog` — type Integration

Restart if it asks. Then reload the Brinkley page in the browser. The cards should look like buttons instead of "custom element doesn't exist".

Do not install a second Power Watchdog integration. One is enough. Cameras do not need a Marketplace download. They are the list in `cameras.yaml`.

## 13. Pair the coach panel (OneControl)

Plug in the USB Bluetooth adapter first. Put the antenna where it is not inside a metal box. Close the Brinkley Connect app on every phone. The panel often talks to only one device at a time.

1. **Settings → Devices & services → Add integration → OneControl**.
2. It looks for the panel. Pick the gateway it finds.
3. If the panel has a Connect button, on the wall or on its screen, choose **Push-to-Pair**. Press Connect while Home Assistant is waiting on that step, then enter the 6-digit PIN. The order matters. If you type the PIN without the Connect press, you get a pile of devices that all say unavailable. Delete the entry and do it again.
4. If there is no Connect control, choose **PIN** and enter the sticker PIN. This path needs the Beelink's own Bluetooth adapter, not a remote Bluetooth repeater. If PIN connects and then drops, delete the entry and try Push-to-Pair with the same PIN. Some panels are labeled like a PIN panel and still want the other path.
5. When it offers options, leave both cover controls **off**. Do not turn on timed open/close. Do not turn on hold-to-run. Those move awnings and slides.
6. If a list of devices asks you what to add, leave slides, awnings, jacks, levelers, and stabilizers unchecked.
7. Lights, tank levels, the water pump, and water heaters should appear on the tablet. Climate appears only if that thermostat is actually on the OneControl network. A lot of Brinkley air conditioners are a separate thermostat, and this Bluetooth link will not see them. The Water page says so when the list is empty.

If cover entities show up anyway: **Settings → Devices & services → Entities**, search `slide`, then `awning`, then `jack`, then `level`. Disable those entities. Do not put them on a dashboard.

## 14. Hughes Power Watchdog

Close the Power Watchdog phone app. It holds the Bluetooth connection and Home Assistant cannot share it.

1. The Watchdog has to be powered, which means the shore cord is plugged in, or the unit has another source of power.
2. **Add integration → Hughes Power Watchdog**.
3. Pick the unit it finds. If the list is empty, type the Bluetooth MAC from the Watchdog app or from the unit, then try again with the antenna closer to the pedestal.
4. The Power page gets volts, amps, watts, and a line status. A 50 amp unit also has a second line. The big voltage number is line 1. Line 2 shows up under it when the integration creates it.
5. Error code 0 means no fault. Any other code raises the Watchdog alert once you turn that alert on. The alert does not reset the Watchdog and does not close its relay.

If the cabinet cannot reach the pedestal, a Bluetooth repeater near the shore inlet is a later project. The Watchdog allows it. OneControl PIN pairing does not, until the Beelink itself has paired once.

## 15. The wall tablet

Use Fully Kiosk Browser. It is the one that keeps the page up and the screen on. The Home Assistant app on the phone is for alerts when you are not standing at the tablet.

1. Connect the tablet to the coach Wi-Fi. Plug it in. In Android settings, set the screen timeout as long as it will go, and set Fully Kiosk's battery use to Unrestricted so the tablet does not kill it.
2. Install **Fully Kiosk Browser** from the Play Store. The free version is enough to start. The paid Plus version is only needed if the tablet keeps dropping the full-screen lock.
3. In Fully, set the start URL to:

   `http://homeassistant.local:8123/brinkley-rv/home?kiosk`

   If the name does not resolve on the tablet, use the Beelink's IP address instead of `homeassistant.local`.
4. Sign in once. Check the box to stay signed in.
5. In Fully's settings, turn on:
   - Kiosk mode
   - Launch on boot / start at Android start
   - Keep screen on
   - Screensaver off
6. Hide the status bar if the setting is there.
7. Load the page. You should see Home, Power, Lights, Cameras, Water, and Sensors, and no Home Assistant sidebar.
8. In Home Assistant on the laptop, open your user profile (bottom of the sidebar) and set the theme to **Brinkley Night** if the tablet is still on a light background. The Brinkley pages also request that theme themselves.
9. On the tablet, open the same profile menu only if the kiosk bar is hidden and you need the theme. Fully's URL already asks for kiosk mode, which hides that menu. The theme automation also runs when the mini PC starts.

The screen stays on, as asked. A tablet that is on 24 hours a day can get warm and can ghost the image. Leave it plugged in. If you later want it dim at night, Fully has a brightness schedule. That is optional and not set up here.

## 16. Your phone

Install the **Home Assistant** app on your phone, from the same coach Wi-Fi the first time. Sign in with the owner account. Allow notifications.

The leak alert goes to that app and to the red banner on the tablet. The other alerts (low battery, shore power lost, Watchdog fault, tank full, fresh water low, freeze) are off until you turn them on.

On the tablet: **Sensors**, tap an alert, use the switch at the top of the card. Water leak is already on. Leave the others off until you have watched the real numbers for a day, so a half-paired sensor does not nag you.

Shore-power-lost will also speak up when you unplug to travel, if you have turned it on. Turn it off for travel days.

## 17. When a number is the wrong device

Open the number, then the gear, and look at **Source**. That is the sensor the tablet chose.

If it picked the starter battery or some other extra, go to **Sensors → If a number looks wrong**, and paste the entity id you actually want into the matching box. Leave the other boxes empty.

You find an entity id under **Settings → Devices & services → Entities**.

## 18. If the Power page arrows point backward

Victron calls a positive battery number "charging". The flow card is set so that positive number draws as charging. If the coach shows the opposite, edit `dashboards/brinkley.yaml` on the Power view and change `invert_state: true` to `invert_state: false` under the battery block of `power-flow-card-plus`.

## What you do not have to do

- You do not port-forward the router.
- You do not put the Cerbo password or the Tapo password in this project folder.
- You do not turn on Modbus unless Victron GX failed.
- You do not build the CAN bridge unless Bluetooth cannot see the lights and tanks you care about. That build is `docs/PHASE2-CAN.md`.
