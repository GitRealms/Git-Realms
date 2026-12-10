import { tools } from './ui.ts';
import { tr } from './i18n.ts';

export function englishManual() {
  return `<div class="manual"><p class="manual-intro">From your first folder to your first session. Everything you need to bring your world to the table.</p>
  <details open><summary>1. Create or connect a campaign</summary><div>
    <p>Click <strong>New campaign</strong>, enter a name and choose a blank gridded map or import your own images. Choose a destination outside the software folder. GitRealms creates a campaign subfolder with <code>maps/</code>, <code>state/</code>, <code>handouts/</code>, <code>effects/</code> and <code>campaign.json</code>.</p>
    <p>For an empty, freshly cloned repository, choose <strong>Use the selected folder directly</strong>. README, license and Git files are preserved. Existing campaigns are never overwritten. The blank map starts revealed with a grid; imported maps start covered by fog. The Player curtain starts closed unless you uncheck that option.</p>
    <p>You can also create a campaign in this browser and export its ZIP later. <strong>Browser campaigns</strong> lets you return to these campaigns after switching between them. Browser storage can be cleared: keep permanent copies in a campaign repository or exported ZIP.</p>
    <p>Campaigns live in <strong>external repositories</strong>. Clone or download one using your Git client, then click <strong>Open campaign</strong> and choose its local source folder. You can select one campaign or a folder containing several campaigns or areas. GitRealms searches up to four levels deep. Images in the root or <code>maps/</code> identify a campaign.</p>
    <p>The source is remembered. Use <strong>⋯ → Change source folder</strong> to choose another. GitRealms does not clone, pull, commit or push repositories.</p>
    <p>The <strong>IT / EN</strong> selector changes the interface and this manual, remembers your choice and also updates the Player window. Campaign names, map titles and your notes keep their original language.</p>
  </div></details>
  <details><summary>2. Prepare the scene</summary><div>
    <p>To add images to an open campaign, including a blank table, click <strong>Load maps</strong> above the map or in the thumbnail gallery. Name it and load a <strong>Day</strong> image, a <strong>Night</strong> image or both. At least one is required; both must have identical dimensions. The new map opens covered by fog and existing maps remain available. Originals are copied into the campaign with unique filenames and included in saves and ZIP exports.</p>
    <p>Choose a map from the top menu. Files such as <code>01_tavern_day.png</code> and <code>01_tavern_night.png</code> are paired automatically; Italian suffixes <code>_giorno</code> and <code>_notte</code> work too. Both variants must have identical dimensions.</p>
    <p>The icon next to the map selector opens a searchable thumbnail gallery. Use <strong>⋯ → Adjust grid</strong> to align squares and adjust color and opacity, or hide the overlay if a grid is already drawn on the image. Settings stay in a private preview until you click Apply.</p>
    <p><strong>Images for players:</strong> open Images &amp; GIFs → Images for the TV. Files come from <code>handouts/</code>; you can also add images from your computer. Select a private preview and click Show on TV. Return to map on TV restores the scene without resetting its fog or framing. Showing an image opens the curtain; Black out TV covers it again.</p>
    <p>Use the mouse wheel to zoom around the pointer. Right-drag, or hold <kbd>Space</kbd> and drag, to pan. <strong>Fit to screen</strong> resets the view. Activate <strong>Black out TV</strong> while preparing a scene.</p>
  </div></details>
  <details><summary>3. Reveal the world and prepare encounters</summary><div>
    <p><strong>You control visibility.</strong> Characters, enemies and NPCs are physical miniatures on the screen. Creature sheets and markers in the app are private GM reminders. There are no vision cones or automatic map reveals.</p>
    <p>Use <strong>Reveal fog</strong> and <strong>Cover fog</strong> to uncover and conceal areas. Set the brush diameter and choose a circle or square below the map. The GM sees translucent fog; players see black.</p>
    <p><strong>Rooms:</strong> press <kbd>B</kbd> and drag a rectangle, or press <kbd>G</kbd>, click vertices and finish with Enter or a double-click. Name the room and choose whether to reveal it immediately. With Select, click inside a room, or open it from Elements, to reveal or cover it in one step. Backspace removes the last vertex; Esc cancels drawing. Outlines stay private.</p>
    <p><strong>Animated GIFs:</strong> drag a GIF from your computer onto the map, or open Images &amp; GIFs → Map animations. Originals are stored in <code>effects/</code>. Use Select to move them and the corner handle to resize them. The quick panel controls visibility, rotation, editing and deletion. GIFs stay below the fog and follow the TV projection.</p>
    <p>The Door, Creature, Marker and Pin tools place items with a click. Creature notes, markers, pins and their notes always stay private. Click a door to open it after checking its requirement. Secret passages remain hidden until revealed. Click a creature note to adjust HP, read tactics or record loot.</p>
    <p>Drag items with Select. A right-click without dragging opens editing or deletion. The notebook supports <code>## headings</code>, <code>**bold**</code>, <code>*italic*</code> and simple lists.</p>
  </div></details>
  <details><summary>4. Connect the TV and calibrate the table</summary><div>
    <p>Click <strong>Open Player Screen</strong> and allow popups. The window moves to a second monitor if the browser permits; otherwise drag it there. Double-click the Player window to enter or leave fullscreen.</p>
    <p>The TV displays the map and public overlays. Rotate Player view turns only the TV in 90° steps. Day/night, fog and measurement tools update immediately.</p>
    <p><strong>Independent framing:</strong> the lock button freezes the TV while you explore the GM view. The screen button sends the current view to the TV. Unlock it to follow the GM again.</p>
    <p><strong>Real squares for miniatures:</strong> open <strong>⋯ → Physical TV scale</strong>. Measure the line on the TV with a ruler and enter its actual length in millimeters, then choose a square size such as 25 mm. Use fullscreen with the map grid already calibrated. GM zoom does not change this physical scale; Follow GM disables it. Recalibrate after changing monitors, browser zoom or display settings.</p>
    <p><kbd>Shift</kbd> + click shows a laser pointer for two seconds. Use <strong>⋯ → Calibrate grid</strong> to draw one square’s edge and assign its distance (default 1.5 m). The ruler shows meters and squares. Spell areas can be circles or cones; click their center to remove them.</p>
  </div></details>
  <details><summary>5. Save, commit and resume</summary><div>
    <p><strong>Undo/redo:</strong> use the arrows above the map, Ctrl/⌘ + Z and Ctrl/⌘ + Shift + Z. They restore brush strokes, rooms, HP, movement, deletion and other map edits. History lasts for the current session, up to 40 operations per map and a 64 MiB fog PNG budget.</p>
    <p>Autosave runs one second after the last edit. <strong>Save now</strong> forces a save. Wait for <strong>Saved to disk</strong> before committing. State is written to <code>campaign.json</code> and <code>state/*_fow.png</code> in the open campaign folder. Do not change the original dimensions of maps already in play.</p>
    <p>On reopening, GitRealms restores a browser copy. Use <strong>⋯ → Reconnect campaign folder</strong> or open the campaign from its source to load changes made through Git and restore disk writes. Export browser-only edits before reconnecting a folder that has changed on disk.</p>
    <p>Imported images and GIFs retain their original files in <code>handouts/</code> and <code>effects/</code>. The complete ZIP includes gallery images and GIFs used by maps. A presentation survives a Player reload but ends when the GM restarts. Limit simultaneous large GIFs to keep the TV responsive.</p>
    <p><strong>Saved in browser</strong> means you are using a local copy, the demo or a browser without direct folder access. Use <strong>⋯ → Export complete campaign (.zip)</strong> to keep maps and fog. Metadata-only JSON does not contain images or fog PNGs.</p>
    <p>A failed save never reports disk success. Restore permissions or free disk space, then click Save now. JSON and PNG writes are not one atomic transaction: wait for saving to finish before closing.</p>
  </div></details>
  <details><summary>6. Install and play offline</summary><div>
    <p>Open the production build once, then use <strong>Install GitRealms</strong> in Chrome, Edge or Brave. The interface, both languages, this manual and the last loaded campaign work offline.</p>
    <p>Always use the same local server address and port. Clearing site data removes browser campaigns and preferences. Your permanent archive is your campaign repository or exported ZIP.</p>
  </div></details>
  <details><summary>Keyboard shortcuts</summary><div class="help-grid">${tools.map((t) => `<span><kbd>${t.key}</kbd>${tr(t.name)}</span>`).join('')}<span><kbd>F</kbd>Fit to screen</span><span><kbd>Ctrl/⌘ Z</kbd>Undo</span><span><kbd>Ctrl/⌘ Shift Z</kbd>Redo</span><span><kbd>Ctrl/⌘ S</kbd>Save now</span><span><kbd>Esc</kbd>Close / clear ruler</span></div></details></div>`;
}
