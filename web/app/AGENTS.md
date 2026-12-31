# Pages and components

- Pages get their data through `composables/useApi.ts`. Add a function and its types there for a new endpoint.
- `middleware/auth.global.ts` sends visitors to the login page, and `useAuthState()` tells whether the user is an admin. This only hides things: the server has to check access too.
- The app is mostly used on a phone. Check a change at a width of 375 px. Use the `pawbby-*` colors of `tailwind.config.js`, and copy the look of an existing window or button.
- The litter box page reloads its data every 2 seconds, so do not reset what the user is typing or choosing.

## Translations

Every text is in `web/i18n/locales/`, in English, German, Spanish, French, Italian and Dutch.

- Add a text to all six files, with the same key in the same place. The tests fail when one is missing, or has other placeholders or markup.
- Use `$t('key')` in a template and `t('key')` in a script.
- A text with **bold**, `code`, links or line breaks is shown with `<RichText :text="$t('key')" />`. Never use `v-html` for a text.
- Show a failed request with `useErrorText()`. Add new messages of the server to `ERROR_KEYS`.
- Events on the timeline are described by `useEventText()`, with the type of the event as key in `litter.events`.

Weights are stored in kg. Convert them when they are shown or entered, for users who chose pounds. Show times in the time zone of the user, with the functions in `utils/date.ts`.
