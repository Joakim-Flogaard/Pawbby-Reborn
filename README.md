# Pawbby Reborn 🐾

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
[![Discord](https://img.shields.io/badge/Discord-Join%20Community-7289DA.svg)](https://discord.gg/Tw43AKZkge)

> **"A beautiful, fully local, cloud-free dashboard for your Pawbby Smart Litter Box."**

`Pawbby Reborn` rescues your Pawbby Smart Cat Litter Box from the dead cloud servers, giving it a second life through 100% local, lightning-fast network control.

Say goodbye to slow app loading times, server outages, and data privacy concerns. Pawbby Reborn runs entirely inside your own home network!

---

## 📸 Screenshots

| The litter box | Timeline | Charts |
| :---: | :---: | :---: |
| <img src="docs/assets/images/screenshots/box.png" width="250" alt="The litter box with the number of visits today, the litter level, the waste bin and the deodorizing pod"> | <img src="docs/assets/images/screenshots/timeline.png" width="250" alt="A timeline of visits and cleaning cycles, with the name and weight of each cat"> | <img src="docs/assets/images/screenshots/charts.png" width="250" alt="A chart with the average weight of two cats over 30 days"> |
| **Settings and reminders** | **Vet visits** | **Report for the vet** |
| <img src="docs/assets/images/screenshots/settings.png" width="250" alt="The quiet period, the litter type and a reminder for a deep clean after 200 visits"> | <img src="docs/assets/images/screenshots/vet-visits.png" width="250" alt="A list of vet visits, with a chart that compares the scale of the vet with the litter box"> | <img src="docs/assets/images/screenshots/vet-report.png" width="250" alt="A page to print, with the weight and visits of a cat per month"> |

*The cats and their data are made up.*

---

## ✨ Features

### 🐈 Your cats

- **Multi-Cat Tracking:** Recognizes which cat used the box by its weight, and keeps recognizing it when that slowly changes. You can assign a visit to another cat afterwards.
- **Charts:** The number of visits and the weight of each cat over 7, 30 or 90 days.
- **Health Alerts:** Get a warning when a cat has not used the box for a day, goes much more often than usual, or gains or loses weight. The limits can be set for each cat. Off by default, and not a replacement for a vet.
- **Vet Visits:** Keep the date, weight, reason and notes of every visit, also of earlier years, and compare the scale of the vet with the one in the box.
- **Report for the Vet:** Print the weight, visits, health alerts and vet visits of a cat, or save them as a PDF.

### 🧹 The litter box

- **Live Status:** See the litter level, the waste bin and warnings, such as a lid that is open, and start a cleaning cycle from your phone.
- **Full Device Settings:** Everything the original app could configure: auto-clean and its delay, quiet period, soft clumps mode, litter type, screen auto-off and lock. The weight unit and time zone of the box follow your account.
- **Reminders:** Know when to replace the deodorizing pod, and when it is time to wash the box, after a number of visits that you choose.
- **Several Boxes:** Add every box in your home. When one is offline, the others stay connected.

### 🔔 Notifications and smart home

- **Push Notifications:** Get a message through Discord, Slack, ntfy or another webhook when a cat used the box, the waste bin is full or the box is offline. Choose which ones you want, and in which language.
- **Home Assistant:** Sensors, buttons and events appear by themselves through MQTT, also for each cat.
- **REST API:** Read the status and control the box from your own scripts. The app has its documentation.

### 🔒 Private and yours

- **100% Local:** The dashboard talks directly to the litter box over your Wi-Fi. Your cat's data stays in your house, unless you send notifications to a service outside it.
- **Built-In Setup Wizard:** A step-by-step guide with pictures connects your box in a few minutes, without packet sniffing.
- **Accounts:** Give everyone in your home their own login. Only administrators can change the connection and the system settings.
- **Single Sign-On:** Optionally log in with your own OpenID Connect provider, such as Authentik, Authelia or Keycloak. See [`OIDC.md`](OIDC.md).
- **Backups:** A backup is made every night, and the last 7 days are kept. Download one to keep it somewhere else, or restore one in the app.
- **Six Languages:** English, German, Spanish, French, Italian and Dutch.
- **1-Click Updates:** A banner tells you about a new version, and you can install it from the app. With Docker or Home Assistant, you update it there.

---

> [!NOTE]
> This is a continuation of [larsjarred9/Pawbby-Reborn](https://github.com/larsjarred9/Pawbby-Reborn), with its own releases, Docker image and Home Assistant add-on.
> The PM2, Docker and NPM guides are still in the original wiki: use this repository's URL with the `release` branch (`git clone -b release ...`) and the image `ghcr.io/joakim-flogaard/pawbby-reborn` instead of the ones shown there.
> The Umbrel app still installs the original version.

## 🛠️ Setup & Installation

To run Pawbby Reborn, you will need a device that stays powered on 24/7 on your home network. A **Raspberry Pi**, an old laptop, or a home server (like a Synology NAS or Unraid) is perfect!

There are three primary ways to run the dashboard. Choose the one that best fits your environment:

| Method                | Guide                                                                                             | Use Case                                                    | Pros                                                                                              | Cons                                                                                     |
| :-------------------- | :------------------------------------------------------------------------------------------------ | :---------------------------------------------------------- | :------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------- |
| **PM2**               | [📖 Read Guide](https://github.com/larsjarred9/Pawbby-Reborn/wiki/PM2-Deployment-\(Recommended\)) | Best for most users, Raspberry Pi, or direct Linux installs | ⚡ Very lightweight<br>✨ Full support for 1-Click Updates<br>🔄 Restarts automatically on reboot | ℹ️ Requires installing PM2 globally                                                      |
| **Home Assistant**    | [📖 Read Guide](https://github.com/Joakim-Flogaard/Pawbby-Reborn-HA#readme) | Best for Home Assistant OS users                            | 🏠 Natively integrated<br>🔄 1-click install & updates<br>🛡️ Bulletproof data persistence        | ℹ️ Requires Home Assistant OS                                                            |
| **Umbrel**            | [📦 Umbrel App Store](https://github.com/larsjarred9/Pawbby-Reborn-Umbrel)                       | Best for users running an Umbrel Home or UmbrelOS NAS       | ☂️ One-click install from Umbrel App Store<br>🔒 Sandboxed & managed<br>🔄 Automatic updates      | ℹ️ Requires an UmbrelOS device/server                                                   |
| **Docker**            | [📖 Read Guide](https://github.com/larsjarred9/Pawbby-Reborn/wiki/Docker-Deployment-\(Advanced\)) | Best for advanced users with Synology or Unraid servers     | 🐳 Cleanest installation<br>📦 Keeps dependencies isolated<br>🔄 Restarts automatically on reboot | ❌ 1-Click Update feature disabled (requires manual `docker compose pull` instead)       |
| **NPM (Dev)**         | [📖 Read Guide](https://github.com/larsjarred9/Pawbby-Reborn/wiki/NPM-Setup-\(Development\))      | Best for testing and development                            | 🛠️ Hot Module Replacement (HMR)<br>🚀 Instant feedback when coding                                | 🛑 Shuts down when terminal closes<br>🛑 Not suitable for 24/7 background usage          |


## 📤 Sharing Your Database for Development

Because the dashboard saves the raw Tuya JSON payloads from your litter box directly into the database, sharing your database with the developers is incredibly helpful for finding missing commands (like the remote auto-clean trigger).

To share your logs safely without exposing your Wi-Fi device keys:

1. Open the **Settings** tab in your Pawbby Reborn dashboard.
2. Click **Export Anonymized DB**.
3. A safe, heavily redacted file named `pawbby-share.db` will immediately download to your computer.
4. You can safely drag and drop this file into the Discord server! (All IP addresses, Wi-Fi keys, Tuya tokens, and personal names have been permanently erased).

---

## 🤝 Join the Effort & Collaborate

This is a collaborative community rescue mission. Whether you are an experienced packet-sniffer, a frontend developer ready to tackle the UI, or just a frustrated Pawbby owner who wants to help test commands, we need your help.

- 💬 **Communication & Development:** [Join our Discord Server](https://discord.gg/Tw43AKZkge) to talk strategy, share logs, and coordinate the software build in real-time.
- 📂 **Technical Specifications:** Read through `VALUES.md` for our updated matrix of local network commands and authentication extraction strategies, and `DP105_SETTINGS.md` for the device-settings protocol (auto-clean delay, quiet period, litter type, …).

---

## ⚖️ Why We Chose the AGPL-3.0 License

We chose the **GNU Affero General Public License v3.0** with a very specific goal in mind: **to ensure this hardware never falls victim to corporate abandonment and remains community-controlled forever.**

By using this license, we guarantee that the code we build together stays in the hands of the community forever. Anyone is free to use and modify this project for their home, but any network service, fork, or smart-home integration built using our engine must also make its source code completely public under the same terms. This permanently blocks corporate entities from hijacking our hard work, wrapping it in a private layer, or turning it into a closed-source subscription service.

Let's unbrick some hardware. 🐈‍⬛⚡
