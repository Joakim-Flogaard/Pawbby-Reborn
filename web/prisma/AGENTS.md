# Database

SQLite, through Prisma with the libSQL adapter. Use the client from `server/utils/prisma.ts`.

Existing installations get a new schema in two ways, and both must work:

- Docker and `upgrade.sh` run `prisma db push`. It stops at a change that could lose data, and then the app does not start.
- `npm run setup` runs the migrations in `migrations/`.

So for every change of the schema:

1. Only add things. Give a new column a default, or make it optional. Do not rename or remove columns.
2. Add a folder with the next number, such as `migrations/4_short_name/migration.sql`. Never change a migration that was released.
3. Check that the migrations give the same tables as `schema.prisma`.
4. If a column can hold something private, also remove it in `scripts/anonymize.js`. Users share that export publicly.

`LitterEvent` is by far the largest table. Use its indexes (`deviceId`, `type`, `timestamp`) and never load all of it.
