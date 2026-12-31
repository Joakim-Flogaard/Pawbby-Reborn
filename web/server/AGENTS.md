# Server

- `api/`: endpoints, where the file name gives the path and the method.
- `plugins/`: things that keep running, such as the connection to the box (`tuya-listener.ts`) and Home Assistant (`mqtt-bridge.ts`).
- `utils/`: shared code. Nitro imports these by itself, but existing code mostly imports them explicitly.

## Access

- `middleware/auth.ts` requires a login for `/api/*`, and sets `event.context.userId` and `event.context.userRole`. An endpoint for admins has to check `userRole !== 'ADMIN'` itself and answer with status 403.
- `/api/auth/*` and `/api/external/*` skip that check. The external API uses an API key as Bearer token, and every endpoint there checks it itself.
- Pick the fields you save from a request one by one. Never pass a whole body to Prisma.
- Leave secrets out of responses, as `hideSecrets` in `api/devices.ts` does.
- Take the text of a notification from `push` in the translations, with `getNotificationText`.
- Send notifications with `sendWebhook`, never with `fetch`. It refuses addresses that could reach this computer or a cloud metadata service.

The first account is special: its settings are used for notifications, MQTT and the box. See `getPrimaryUserId` in `utils/auth.ts`.

## Litter box

Read `VALUES.md` and `DP105_SETTINGS.md` in the root before changing how the box is read or controlled. The box sends numbered values (DPs), such as 107 after a visit, 116 for its state and 103 for its settings.

- `tuya-listener.ts` stores each message as an event of type `tuya-raw-data`, and turns it into events such as `toileted` or `bin-full`.
- `utils/deviceState.ts` works out the current state from those events. The dashboard, the external API and MQTT all use it, so do not work it out anywhere else.
- `utils/deviceSettings.ts` encodes and decodes the settings.
- Commands are refused while the box is busy, and cleaning also for 15 seconds after a visit. Keep those checks.

Parts talk to each other with Nitro hooks:

| Hook | Use |
| :-- | :-- |
| `tuya:action`, `tuya:setting` | Send a command or a setting to the box |
| `tuya:refresh-settings`, `tuya:sync-account` | Get the settings, or send the time zone and weight unit |
| `tuya:restart`, `mqtt:restart`, `mqtt:refresh` | Use changed devices, settings or cats |
| `device:event`, `device:state-changed` | Something happened, for MQTT |

A new type of event also needs a text in `litter.events` of every language, an icon on the litter box page, and a place in `event_types` of the MQTT bridge if Home Assistant should get it.
