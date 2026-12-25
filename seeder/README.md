# Znamo seeder

Keeps Znamo courses online on an always-on computer (a home server, a Raspberry Pi, a
small VPS), so students can import and update them while the teacher's computer is off.
It only serves what's already published: it can't publish or change anything.

## Run it with Docker

```sh
docker run -d --name znamo-seeder --restart unless-stopped --network host \
  -v znamo-seeder:/data -e ZNAMO_SEED_WEB_PORT=8380 -e ZNAMO_SEED_WEB_HOST=0.0.0.0 \
  ghcr.io/znamo-app/znamo-seeder
docker exec -it znamo-seeder node seeder/cli.mjs add-user <name>   # the admin account
```

Then open `http://<host>:8380/`, sign in and paste a course, program or channel code.
Leave out the two `ZNAMO_SEED_WEB_*` variables to run it without the web page.

`--network host` lets other computers reach the seeder as easily as the host itself. On
Umbrel, install the app from `seeder/umbrel/` instead.

## Or from the repository

With Node 22 or later and `npm install` done:

```sh
node seeder/cli.mjs add <code>       # a code or znamo://import/… link
node seeder/cli.mjs run              # keeps everything online until stopped
node seeder/cli.mjs run --web 8380   # the same, with the web page on 127.0.0.1:8380
node seeder/cli.mjs help             # every command
```

A channel or program also keeps every course it lists, including ones added later.

## Teachers

A teacher can pair their Znamo with the seeder: `node seeder/cli.mjs pair` (or Teachers
on the web page) gives a one-time code for Znamo → Settings → My seeders. After that,
everything they publish is kept here too. The admin can remove anything a teacher asked
for, or unpair them.

## Settings

| Variable | Default | |
|---|---|---|
| `ZNAMO_SEED_DATA` | `~/.znamo-seed` | where everything is kept (or `--data <dir>`) |
| `ZNAMO_SEED_WEB_PORT` | none | the web page's port |
| `ZNAMO_SEED_WEB_HOST` | `127.0.0.1` | `0.0.0.0` to reach the page from other computers |
| `ZNAMO_SEED_WEB_SETUP` | | `open`: anyone may create the admin account on the page (home network only) |
| `ZNAMO_SEED_WEB_OPEN` | | `1`: no accounts, for a page behind a proxy that checks who's there |
| `ZNAMO_SEED_MIN_FREE` | `1GB` | disk space it always leaves free |
| `ZNAMO_SEED_MAX_SIZE` | none | a cap on its own storage, e.g. `40GB` |

When a limit is reached, new codes wait for space; what's already kept stays online and
keeps getting new versions. Courses shared only with chosen students can't be kept.

Lost the admin password? `node seeder/cli.mjs reset-password <name>` (in Docker, through
`docker exec -it znamo-seeder`).

## As a systemd service

```ini
# /etc/systemd/system/znamo-seeder.service
[Unit]
Description=Znamo seeder
Wants=network-online.target
After=network-online.target

[Service]
User=znamo
WorkingDirectory=/opt/znamo
Environment=ZNAMO_SEED_DATA=/var/lib/znamo-seed
StateDirectory=znamo-seed
ExecStart=/usr/bin/node seeder/cli.mjs run
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

`/opt/znamo` is a copy of the repository with `npm ci --omit=dev --ignore-scripts` done.

## Development

Build the image yourself with `docker build -f seeder/Dockerfile -t znamo-seeder .` from
the repository root. To run the seeder's end-to-end test against it:
`ZNAMO_SEEDER_IMAGE=znamo-seeder npx vitest run --config vitest.config.e2e.mjs e2e/sharing-seeder.e2e.mjs`.
