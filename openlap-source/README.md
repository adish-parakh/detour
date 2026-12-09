# Open Lap: source

Open Lap (`/openlap/` on this site) is an unofficial, renamed build of **LibreCorsa**, the open-source browser
racing simulator by Alp Yalay and contributors. It is not affiliated with LibreCorsa or librecorsa.org, and the
LibreCorsa name and logos are not used for it (see the upstream `TRADEMARK.md`).

- Upstream source: https://github.com/librecorsa/librecorsa
- Built from upstream commit `0497b3c38d94a569b322bd4ec681db4a42922cac`
- Code licence: GNU AGPL-3.0-or-later (`LICENSE`). This folder is the corresponding source of the changes.
- Upstream credits and third-party notices: `CREDITS-upstream.md`, `THIRD_PARTY_NOTICES.md`

## What is in the build

Only content whose licence allows sharing it:

| Content | Licence |
| --- | --- |
| Test Pad circuit (upstream `test-content/tracks/test_pad/`) | CC0 1.0, by the LibreCorsa contributors |
| 1958 Pontiac Bonneville (upstream `test-content/cars/pontiac-bonneville-1958/`) | CC BY-NC-SA 4.0, port by Street Corsa Mods; 3D model by everhard (CC BY 4.0); engine loops CC BY 4.0. Non-commercial only. |
| Surface textures, fonts, synthesised sounds, spotter voices | As listed in `CREDITS-upstream.md` |

None of the cars, circuits or sounds that upstream serves only from librecorsa.org are included.

## Changes from upstream

- Renamed to Open Lap; new logo and icons; the original game's logo files, press kit and home-page images removed.
- The site pages written in the upstream author's voice (home, about, press, support, download, privacy, terms,
  stats, account, admin, cars, circuits, kit, feed) removed; the game page (`/play`) is the whole site.
- The Test Pad and the Pontiac test car are listed in the production build (upstream lists them in development only).
- The Pontiac's LibreCorsa livery removed: its Graystone White textures are baked into the model instead.
- Trackside banner text changed; menu links point to upstream and to this folder; donation and feedback entries removed.
- No online side is configured (no accounts, lap boards or scheduled races).

## Rebuilding

```bash
git clone https://github.com/librecorsa/librecorsa.git && cd librecorsa
git checkout 0497b3c38d94a569b322bd4ec681db4a42922cac
git apply --exclude='public/branding/*.png' --exclude='public/favicon.ico' /path/to/openlap.patch
python3 /path/to/rename-messages.py
git rm -r public/press public/home scripts/verify/verify-admin.ts scripts/verify/verify-catalogue-pages.ts
mkdir -p public/mods public/tracks/test_pad
cp -R test-content/cars/pontiac-bonneville-1958 public/mods/test.pontiac-1958
cp test-content/tracks/test_pad/* public/tracks/test_pad/
echo '{"packages":[{"id":"test.pontiac-1958"}]}' > public/mods/_index.json
npm ci
NEXT_PUBLIC_BASE_PATH=/detour/openlap NEXT_PUBLIC_SITE_URL=https://adish-parakh.github.io/detour/openlap npm run build
```

The patch also deletes the removed pages. The icons (`public/branding/*.png`, `public/favicon.ico`) are rendered from
`public/branding/openlap-mark.svg`, and the car's `mod.json`, thumbnail and repainted `bonneville-58.glb` are in this
site's `openlap/mods/test.pontiac-1958/` folder as built; copy them over the fixture's to match this build exactly.
