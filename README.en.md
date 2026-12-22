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

The demo uses the **Ruins of Valdombra**, the same mixed day/night map shown on the website: an outdoor courtyard, dungeon and caves, oriented doors, secret passages, a trapped door and explored areas. It is a regular campaign in `public/assets/demo/`, with metadata, original maps and a fog PNG. It contains no personal campaign data. Choose **⋯ → Reopen demo campaign** to start with the updated scene; existing browser copies are not automatically replaced.

### First session guide

For a complete first run, choose **First session guide** on the welcome screen or in the **Campaign** menu. It loads the original **The Brumavia Lantern** scenario: one map, one door, a goblin linked to the campaign database snapshot, private GM notes and a handout. Open the map elements, inspect the goblin from the GM window, open the Player window and show the board handout only with **Show to players**. The goblin stays private until you explicitly decide to share something.

The session takes about 15–20 minutes and never uses or changes personal campaigns. Afterwards, create a real folder with **New campaign** or open an existing folder; disk remains the authoritative source, while the browser backup is local protection.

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

## AI assistant through MCP

This repository includes an experimental MCP server that connects an AI client to the campaign open in the Master view. The assistant can search the world and prepare changes; GitRealms validates the draft and always asks the Master for confirmation before applying it.

The setup is local and is not part of the published website. See [the World API and MCP bridge guide](docs/world-mcp.md) to start the server and connect it to the app.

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

## Campaign notebook and linked profiles

Use the book in the side navigation or **Ctrl/⌘ K** to search NPC, Place, Item and Event profiles by name, location, description or facts. Profiles belong to the campaign and can be linked to pins on multiple maps. Legacy NPC and pin notes remain accessible; saving creates their shared profile.

The expandable drawer occupies roughly half the window, uses 16 px body text and overlays the map without reframing it. Map objects cannot be moved while it is open. Its tabs are **Profile** (portrait, description, attitude and collapsible stats), **Current situation** (location and improvised facts), **Materials** (upload images/PDFs or reuse library files) and **Connections** (related profiles and Back navigation). Friendly NPC pins use a green-bordered person, neutral ones a light-blue-bordered person and hostile ones a red-bordered skull; they stay private to the GM.

Tabs share one draft and **Save**. **Cancel** also discards newly uploaded attachments. Navigation with unsaved edits offers Save, Discard or Keep editing. Use **Show to players** beside a portrait or material to present only that file above the Player map. No NPC name, attitude, stats or private notes are sent. The main dismissal control remains above the workspace. Files and profiles persist offline, on disk and in ZIP exports.

**NPC / Creature** creates a map owner and profile together. A numbered pin can link an existing profile. Select a door or trap and use **Profile and materials** below the map for its context. Removing a pin keeps the profile. **Manage profile → Delete profile** unlinks it while preserving files in the library; undo/redo restores the operation. Later edits to the same profile must be undone before earlier edits made elsewhere.

Version 1 campaigns remain readable. Saving profiles or PDF materials uses **data format 2**, requiring GitRealms 0.2.0 or later, while preserving existing maps and fog. Data format and app version are separate.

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

Use **Trap (H)** and place polygon vertices. Finish with Enter, double-click or Complete, then configure the name, trigger, detection/DC, disarming/DC, effect and private notes. Save creates one trap with its area; Cancel leaves nothing behind. The Door tool always creates a door with an optional attached trap; use Trap for standalone traps. The edit drawer controls Armed, Discovered, Disarmed and Triggered, applied only on Save without automatic activation, damage or sharing.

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

## Atlas

The **Atlas** link opens [LoreMaps — Faerûn](https://loremaps.net/maps/faerun/) in a new tab. It is an external reference, independent of campaigns, and requires Internet. GitRealms does not distribute or generate this cartography.

## Personal database

Open **Database → Load → Download complete database** to load creatures, items and spells. The first load requires a connection. Use **Import database JSON** for other collections. The map picker shows only complete creature cards. You can create, edit and export your own templates. Imports update matching IDs. The library belongs to this browser and is not automatically included in campaign ZIPs: export it separately for backup. Each placed monster is an independent campaign instance with its own portrait and HP. Software is MIT; SRD data is CC BY 4.0: [attribution and sources](docs/SRD-ATTRIBUTION.md).

With **Select**, Ctrl/⌘ C/V copies and pastes elements within the same campaign; Delete removes them. NPC/place copies share their canonical profile, monsters get independent profiles. Paste and delete support undo/redo. Click inside a spell area to select it. See the in-app manual for details.

Reference content is maintained separately in [GitRealms/DnD-Database](https://github.com/GitRealms/DnD-Database), with one folder per collection and portable JSON packs. Imported catalogs are available offline.

Use **Database → Item catalog** to browse equipment and magic items by category. **Database → Load → Import database JSON** accepts the combined database and standalone catalogs.

The **Collection** selector separates loaded catalogs and personal templates, including creatures with matching names. Exports retain provenance and edition. An ID already used by another collection rejects the entire import without partial changes.

## Pins, areas and portrait visibility

**Add pin (+)** groups NPC, Creature, Door, Treasure, Danger and Info; **Add area** groups Trap and Spell area. Treasure places a private chest with a single click; traps start with a polygon. Character pins follow attitude for both NPCs and monsters: hostile skull/red border, neutral person/light blue border, friendly person/green border. Portraits stay in profiles, not pins.

Player map sharing is off by default. Check **Show pin on the players’ map** in the profile and Save to share only a neutral person symbol and position, under fog, without portraits or attitude. Names, attitudes, statistics and notes remain private. Unchecking revokes sharing. Treasures remain private. Dialogs require the X or explicit Cancel to close: padding, backdrop clicks and Escape leave drafts open.

## Master drawers

Creation, editing, database, imports and confirmations share a right-side frame with 16 px text, optional expansion, fixed heading and actions, and a scrolling body. Trap and animation configuration uses a single draft and Save. Redraw/remove area stay in the selected trap’s map toolbar. Background clicks and Escape leave drafts open.
