# Experimental Launcher

A native Rust launcher (eframe/egui) for Experimental. It checks for updates, installs and repairs versions, shows
the patch notes and starts the game. One `.exe` of about 7 MB; players need nothing else.

## Build

Needs [Rust](https://rustup.rs) and the Visual Studio C++ build tools.

    cd launcher
    cargo build --release

The result is `E:\Claude\experimental-launcher\release\experimental-launcher.exe`. It's outside the site folder on
purpose (`.cargo/config.toml`), because Cloudflare Pages uploads everything inside it.

    cargo test            # the install path against a small local server
    cargo clippy

## Release a version

1. Build the game, for example `npm run build:win` in `desktop/`.
2. Pack it, from the site folder:

       python launcher/make_release.py --version 1.1.0 --from E:/Claude/experimental-desktop/win-unpacked --entrypoint Experimental.exe --title "Short title" --note "First change" --note "Second change"

3. Deploy the site as usual (`npx wrangler pages deploy`). Launchers offer the update at their next start.

The script writes `launcher/files/<version>/` and updates `manifest.json`. Pages refuses files over 25 MB, so the zip
is cut into 20 MB parts. To host the whole zip elsewhere, add `--url https://...` and upload the file it makes.
Never change the files of a version that is already out; release a new version.

**2.0.0 in Rust:** nothing in the launcher changes. Pack the new build with `--version 2.0.0 --entrypoint
experimental-core.exe`. The launcher passes the Discord Application ID in the `DISCORD_CLIENT_ID` environment variable.

## manifest.json

| Field | Meaning |
| --- | --- |
| `schema` | `1`. A launcher that meets a higher number asks the player to update the launcher. |
| `latest_version` | The version "Latest release" installs |
| `versions[].entrypoint` | The `.exe` to start, inside that version's folder |
| `versions[].urls` | The zip, or its parts in order; relative to the manifest, or `https://` |
| `versions[].size`, `sha256` | Of the whole zip. A download that doesn't match is thrown away. |
| `versions[].title`, `date`, `notes` | Patch notes |

Build the launcher after changing the manifest: a copy is built in for a first start without internet. After that the
last downloaded copy is used offline.

## On the player's PC

    %APPDATA%\Experimental\versions\<version>\     the game, plus installed.json (every file's SHA-256)
    %APPDATA%\Experimental\launcher\               config.json, the last manifest, a lock file

The game's own saves and backups are in `%APPDATA%\Experimental` too. The launcher never touches them.
A new version is unpacked beside the old one and only swapped in when complete, so a failed update changes nothing.

For testing: `EXPERIMENTAL_HOME` sets another data folder, `EXPERIMENTAL_MANIFEST_URL` another manifest (https, or
http on this PC only).

The `.exe` isn't signed, so Windows SmartScreen warns the first time. The launcher doesn't update itself.
