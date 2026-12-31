# Tests

The tests use the test runner of Node.js. They start the built app from `.output` and use it like a browser, so run `npm run build` after every change of the app. One file: `node --test tests/webhook.test.js`.

- `helpers.js`: `startApp(t)` starts an app with its own empty database, and stops it after the test. `registerAdmin(app)` returns a browser that is logged in.
- `provider.js` is a fake OpenID Connect provider.
- `app.db` is a direct connection to the database, meant for adding test data. Check results through the API where you can: reading the file while the app writes can fail with `SQLITE_BUSY`.
- Tests in a file run at the same time when their suite has `concurrency: true`. Give each its own app.
- Tests must not use the internet or a real litter box.
- Test what a user or another program would notice, including who is not allowed to do something. For a fix, check that the test fails without it.
