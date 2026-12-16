# Network and roof antenna

One router. One internet connection. The tablet, the cameras, and Home Assistant all use it. This is the build log for that network, including the plan to hide the gateway and put a cellular antenna on the roof.

The click-by-click Home Assistant install is [INSTALL.md](INSTALL.md). This page is only the network.

## One gateway

The only router is the T-Mobile 5G Home Internet gateway, the Arcadyan **TMO-G4AR**. It is the white upright model.

There is no second router on purpose. A forum build of a similar coach adds a UniFi Cloud Gateway behind the cellular gateway. This coach skips that. Everything joins the G4AR.

```mermaid
flowchart LR
  net[Internet over T-Mobile 5G]
  ant[Roof antenna]
  gw[G4AR gateway]
  ha[Beelink running Home Assistant]
  tab[Android tablet]
  cam[Tapo cameras and H500]

  net --> ant --> gw
  gw -->|Ethernet for the install, then Wi-Fi| ha
  gw -->|Wi-Fi| tab
  gw -->|Wi-Fi| cam
```

## What plugs in where

**Beelink.** The mini PC that runs Home Assistant OS uses an Ethernet cable to the G4AR for the install. The Ubuntu live USB has to download the Home Assistant OS image, and Home Assistant first comes up on that wired link. After that, turn Wi-Fi on in Home Assistant's network settings and pull the cable. The Beelink can then sit wherever Bluetooth best reaches the Lippert OneControl panel and the Power Watchdog.

**Tablet.** The Android tablet runs Fully Kiosk and sits on the gateway's Wi-Fi.

**Cameras.** The Tapo cameras and the H500 hub sit on the same Wi-Fi. The cameras record to their own SD cards. There is no separate recorder.

## Hide the gateway, keep the signal

The plan is to put the G4AR in a drawer and run a roof antenna down the Brinkley's roof chase. The gateway stays inside. The antenna is what sees the tower.

The G4AR has four cellular ports on the back, **ANT 1** through **ANT 4**. Each port is SMA female. A 4x4 MIMO antenna with SMA male leads plugs straight in. Four leads, one per port. No adapter.

On the gateway's own screen, switch **Antenna** from **Internal** to **External**, then power-cycle the gateway. Waveform's guide for this model suggests trying ports 2 and 3 crossed. The guide is [T-Mobile 5G Gateway G4AR and G4SE](https://www.waveform.com/guides/t-mobile-5g-gateway-g4).

On the roof:

1. Measure the cable run before you buy. Cheap kits ship with leads of about 10 feet, and a run down the chase can be longer than that.
2. Use a through-hole or bolt-down mount so the antenna stays on while driving.
3. Seal the roof entry with Dicor self-leveling sealant.

## Antennas that were considered

Most of the gain comes from putting the antenna outside the RV's walls, not from a fancier antenna. Real speed depends on the tower and the site. Run a speed test before the antenna goes on, and again after. This log does not promise a number.

| Option | What it is | Fit for this roof |
| --- | --- | --- |
| Bingfu 5G 4x4 MIMO, or Slinkdsco 4x4 low profile | Budget bolt-through pucks, about $40 | Low, and they bolt through the roof |
| Parsec Husky PRO4H4L15W | 4x4 dome built for vehicles | A common RV roof choice |
| Waveform QuadMini | A tested 13 by 7 inch panel | Pole, wall, or suction mounts, so it is a weaker fit for a roof that has to stay on while driving |

## The dome that is already up there

The black round dome on the roof is the factory **Winegard Air 360+**. It is the TV and FM antenna. Winegard calls that line Gateway-ready only for Winegard's own Gateway router. It has no cellular leads to plug into the G4AR. Leave it. It stays for TV.
