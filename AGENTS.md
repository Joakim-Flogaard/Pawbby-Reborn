# Pawbby Reborn

A dashboard that controls a Pawbby smart litter box over the local network, without the cloud of the manufacturer. It is one Nuxt 4 app (Vue 3, Nitro, Tailwind) with a SQLite database through Prisma, and runs all day on a Raspberry Pi, in Docker or as a Home Assistant add-on.

This file is for AI coding agents. Read the guide of a folder before changing something in it:

| Folder | Guide | About |
| :-- | :-- | :-- |
| `web/app` | [web/app/AGENTS.md](web/app/AGENTS.md) | Pages, components and translations |
| `web/server` | [web/server/AGENTS.md](web/server/AGENTS.md) | API, access rules, litter box connection, MQTT |
| `web/prisma` | [web/prisma/AGENTS.md](web/prisma/AGENTS.md) | Database schema and migrations |
| `web/tests` | [web/tests/AGENTS.md](web/tests/AGENTS.md) | Automated tests |

Other places: `docs/` is the website, `VALUES.md` and `DP105_SETTINGS.md` describe the protocol of the box, `OIDC.md` single sign-on and `UPGRADING.md` what users must do after an update. `upgrade.sh` and `ecosystem.config.cjs` are used by installations without Docker. The address of the project is `repository` in `web/package.json`: use that in the app, so that a fork can change it in one place.

## Commands

Run these in `web/`. Node.js 22 and 26 must both work.

```bash
npm ci
npx prisma db push   # create or update web/dev.db
npm run dev          # http://localhost:3333
npm run build        # also generates the Prisma client
npm test             # tests the build, so build first
```

There is no linter or formatter: follow the style of the file you are in. `web/dev.db` can hold real data and keys, so never commit, share or delete it.

## Safety

- The box has a motor and cats climb into it. Never send a command to a real box to try something out, and do not weaken the checks that refuse a command while the box is busy or a cat is near.
- Installations are updated without anyone watching. A change must work with an existing database and existing settings.
- Never log or return local keys, passwords, tokens or the session secret.

## Pull requests

- Branch from `main`, with one feature or fix per pull request, and squash it to one commit.
- Use conventional commits, such as `feat(webhook): add an option to send notifications as text only`. Explain in the body why the change is needed.
- Run `npm run build` and `npm test` first, and say in the description what you did not test.
- Update the documentation and all six languages in the same pull request.
- Do not change the version in `web/package.json`: that publishes a release. The `release` branch is only for releases.
