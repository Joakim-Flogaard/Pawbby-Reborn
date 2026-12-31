# Pawbby Reborn

The guide for this project is [AGENTS.md](../AGENTS.md) in the root, with more in `web/app`, `web/server`, `web/prisma` and `web/tests`. Read those when you can. The most important rules:

- One Nuxt 4 app in `web/`, with SQLite through Prisma. Build it with `npm run build` before `npm test`.
- Never send commands to a real litter box, and keep the checks that refuse a command while a cat is near.
- Every text of the app is in all six files of `web/i18n/locales/`.
- Endpoints for admins check `event.context.userRole` themselves. Never return keys, passwords or tokens.
- Changes to the database schema only add things, and need a migration in `web/prisma/migrations/`.
- Do not change the version in `web/package.json`: that publishes a release.
