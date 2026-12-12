# GitRealms

[Documentazione italiana](README.md)

[![MIT License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

A local Game Master’s table: a PWA for in-person games with a private GM window and a TV or projector for players. Physical miniatures sit on the screen. The GM reveals the map manually; creature notes and NPC reminders stay private. Trap symbols and areas can be shared explicitly by the GM. Built with strict TypeScript, Vite, Tailwind CSS 4 and ESLint, with no runtime dependencies, accounts, CDNs or remote services.

## Run locally

Requires Node.js **22.18+ or 24+**, npm and a recent Chrome, Edge or Brave.

```sh
npm install
npm run dev
```

Open **http://localhost:5173**. Switch **IT / EN** in the top bar. The interface and built-in manual are available in both languages; campaign names and notes keep their original language. Try the optional demo or create/open your own campaign.

For the installable offline build:

```sh
npm run build
npm run preview
```

Open **http://localhost:4173**, let the app load and use your browser’s installation option. Once its service worker is installed, the app shell, both languages, manual and last loaded campaign work offline. The installed app can reopen while the local server is stopped. The service worker runs only in production builds. After an update, close all GitRealms windows and reopen them to activate the new version.

Always use the same hostname and port: development and preview use separate browser stores, as do `localhost` and `127.0.0.1`. Do not open `index.html` directly with `file://`. Hosting outside localhost requires HTTPS for folder access and the service worker.

## Create a campaign

1. Click **New campaign** in the top bar or welcome screen.
2. Enter a name. Start with a **Blank gridded map**, choosing its rows, columns and meters per square, or **Import my maps**. Day/night variants must have identical dimensions. Both `_day`/`_night` and `_giorno`/`_notte` suffixes are recognized.
3. Choose a destination **outside the software folder**. GitRealms creates a subfolder named after the campaign. For an empty, freshly cloned repository, check **Use the selected folder directly**: README, license and Git files are preserved. Existing campaign data is never overwritten.
4. Click **Create campaign** and wait for **Saved to disk**. GitRealms prepares `campaign.json`, `maps/`, `state/`, `handouts/` and `effects/`. Use your Git client for commits and pushes.

Blank maps start revealed with a grid overlay. Imported maps start covered by fog. The Player screen starts blacked out unless you uncheck that option. Click **Show TV** in the GM window to reveal it: once loaded, the curtain is completely black.

Alternatively, choose **In this browser, with ZIP export**. This works without direct filesystem access. **Browser campaigns** in the welcome screen or ⋯ menu reopens these campaigns when you switch between them. Export a ZIP for permanent storage: clearing site data removes browser campaigns.

### Add maps to an open campaign

Click **Load maps** above the map or in the thumbnail gallery, including when starting from a blank table. Enter a name and choose a **Day** image, a **Night** image or both. Each is optional, but at least one is required. Both must have identical dimensions. PNG, JPEG, WebP, AVIF and SVG are supported.

The new map opens covered by fog; the blank table and earlier maps remain in the selector. Originals are copied into `maps/` with unique filenames, saved with the campaign and included in ZIP exports. Use **Reveal all** to show the map to players.

## Open an external campaign repository

Clone or download campaign repositories with your Git client. Click **Open campaign** and choose one campaign folder or a source containing multiple campaigns or areas. GitRealms remembers the source; change it from **⋯ → Change source folder**.

Discovery searches up to four levels and 500 folders, skipping Git internals, hidden folders, `node_modules`, `dist`, `state`, `handouts` and `effects`. A folder containing images at its root or in `maps/` is treated as a campaign, and scanning stops there. Each campaign writes its own metadata and fog state. GitRealms does not run clone, pull, commit or push.

```text
CampaignRepositories/              # Outside the software repository
└── TheLostCity/
    ├── campaign.json
    ├── maps/
    │   ├── 01_tavern_day.png
    │   └── 01_tavern_night.png
    ├── state/                     # Generated fog PNGs
    ├── handouts/                  # Portraits, letters and clues
    └── effects/                   # Animated SVGs
```

Supported map images: PNG, JPEG, WebP, AVIF and SVG. Keep original map dimensions after playing; changing them invalidates saved fog alignment.

## At the table

In **Door configuration**, enable **Custom colors** to choose fill and border. New doors reuse the last saved colors; the picker offers colors from the campaign. Disable the checkbox for automatic colors. Color choices never reveal secret doors or traps.

With **Select (V)**, a single click selects an existing item without opening a card. Drag it to move, or use door endpoint and animation handles to adjust geometry. Double-click, **Edit** or Enter opens its card. Fog tools and open cards prevent item movement; close the card and switch to Select to resume moving.

The **?** button in the side rail opens the complete manual, including keyboard shortcuts.

- **Player screen:** allow popups, move the window to the TV and double-click for fullscreen. Black out TV hides preparation. Lock the Player camera while exploring privately; send the GM framing with the screen button.
- **Grid and physical scale:** adjust grid alignment, color and opacity from the ⋯ menu. Hide the overlay when the image already contains a grid. Physical TV scale uses a ruler measurement to keep squares at a real size for miniatures. Recalibrate after changing monitor, browser zoom or display settings.
- **Fog:** Reveal fog and Cover fog share a **Polygon / Brush** toggle below the map. Brush provides diameter and shape settings. For a polygon, click vertices and finish with Enter, Complete or a double-click; Backspace removes a vertex and Esc cancels. Players receive the area only when confirmed. Undo/redo supports both methods. No room objects are created; older campaigns retain room data and saved fog without showing room outlines. Visibility is always controlled by the GM.
- **Private notes:** doors, creature HP/tactics/loot, markers, pins and Markdown scene notes help run the session. Creature notes and markers never duplicate physical miniatures on the TV.
- **Images & animations:** privately preview handouts, then explicitly show one on the TV. Return to the map preserves its state. Drag SVGs onto the map, move/resize them with Select and adjust rotation, opacity and visibility. They remain below fog and follow the TV projection. Limit simultaneous complex SVGs for smooth playback.
- **Undo/redo:** Ctrl/⌘ + Z and Ctrl/⌘ + Shift + Z restore map edits and fog, up to 40 operations per map and a 64 MiB fog snapshot budget for the current session.

Map effects now import self-contained SVGs animated with CSS or SMIL, with dimensions or a viewBox. JavaScript and external resources are unavailable in image mode. Existing GIF assets remain compatible. In the gallery, select an asset and click **Delete file**, then confirm. This deletes it from the campaign and connected folder; a presented image returns the TV to the map. Files used on a map or in undo history are protected: remove their instances, save and reopen the campaign first.

### Traps: draw the polygon, then configure

Use **Trap (H)** and place polygon vertices. Finish with Enter, double-click or Complete, then configure the name, trigger, detection/DC, disarming/DC, effect and private notes. Save creates one trap with its area; Cancel leaves nothing behind. The Door tool always creates a door with an optional attached trap; use Trap for standalone traps. The quick panel controls Armed, Discovered, Disarmed and Triggered without automatic activation, damage or sharing.

New areas are always polygons. Use **Redraw area**, place vertices and finish with Enter/double-click. Existing rectangle and circle areas remain compatible. Backspace removes a vertex and Esc cancels. Select and drag the pin or area to move both. Redraw area changes shape/size; Remove area keeps the pin.

**Show to players** explicitly shares only symbol, status and geometry below fog. Private names, DCs, triggers, effects and notes never enter the Player payload. NPCs, treasure and hazard notes stay private. Legacy traps retain their IDs and notes and default to Armed with sharing disabled. State and geometry persist through saves, ZIP export and undo/redo.

## Extensible entity model

`MapEntity<K> = Entity & EntityExtensions[K]` combines shared identity/position with typed specialized properties. Door, Marker and similar names are aliases of this one model. Trap is a marker variant with `kind: 'trap'` and typed `details`, using the existing marker collection.

Add a private marker variant to `MarkerExtensions` and `markerDefinitions` in `entities.ts`, including defaults, validation, label, glyph, color and field descriptors. The selector, editor and save path are reused automatically. No new collection, tool or app save branch is needed. Custom rendering or public sharing stays explicit. Area geometry is relative to the pin so it uses the common drag/history behavior. Existing version 1 campaign files remain compatible.

## Save and resume

Autosave runs one second after the last edit; **Save now** forces it. Wait for **Saved to disk** before committing. `campaign.json` holds metadata while `state/*_fow.png` holds fog. These writes are not one atomic filesystem transaction; wait for completion before closing.

After reopening, GitRealms restores a browser copy. Reconnect the campaign folder from the ⋯ menu, or open it again from the source, to load Git changes and restore direct writes. Export browser-only changes before reconnecting a folder that has changed on disk.

**Saved in browser** means the copy is local to this browser. Use **Export complete campaign (.zip)** for maps, metadata, fog and media. Metadata-only JSON does not contain images or fog. Native folder access requires a supporting desktop browser; other browsers use folder import and ZIP export. GM and Player must use the same origin and browser profile; synchronization uses BroadcastChannel, with no network multiplayer.

## Development checks

```sh
npm run lint
npm run format:check
npm test
npm run build
npm run test:e2e
```

Browser tests use Playwright with the locally installed Chrome by default. Set `PLAYWRIGHT_CHANNEL` to another installed channel if needed. No campaign repository is bundled or required for tests.

## Review, architecture and tests

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for module responsibilities, [docs/CODE_REVIEW.md](docs/CODE_REVIEW.md) for review findings and fixes, and [docs/TESTING.md](docs/TESTING.md) for the test matrix and manual checks (developer notes in Italian).

With Node.js 24 or later, `npm run check` runs TypeScript checks for both app and tests, ESLint, formatting, Node tests and browser tests. `npm run test:coverage` reports Node test coverage only. `npm run test:e2e` builds before starting Playwright. The GitHub workflow runs the same checks on pushes and pull requests.

## License

GitRealms is distributed under the [MIT License](LICENSE). Use, modification, redistribution and sale are permitted, including for commercial purposes, provided the copyright and license notices are retained. The software is provided without warranties, as specified in the license.

The software license does not change the rights to campaigns, maps or media you import. Dependencies and any third-party materials retain their respective licenses.

## Versions and releases

The first version is **0.0.1**. The version appears in the footer and manual, including offline. Choose the version in the PR with `npm version patch --no-git-tag-version` (or an explicit version): after merging and passing checks on `main`, GitHub automatically creates the `vVERSION` tag and release. Published versions are not recreated.

See the [release procedure](docs/RELEASING.md) (Italian) and [published releases](https://github.com/GitRealms/Git-Realms/releases).
