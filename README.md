# FIG Editor for Orca

Open, edit, and export Figma (.fig) files directly in Orca.

Powered by OpenPencil.

This independent community plugin is free for personal and commercial use, including paid client work. It is [MIT-licensed](LICENSE). It is not affiliated with or endorsed by Orca, Figma or the OpenPencil project.

![FIG Editor for Orca on a dark canvas: the sun on an illustrated screen is selected and dragged, then the title is edited from "Where next?" to "Where to?"](docs/FIG-Editor-Roamlet-1.25x.gif)

> **Note:** The dark canvas margin in this animation and in the marketplace image is a capture-only change. It is not part of this release's functionality.


[Install](#quick-start) · [Try Orbit](#try-it-with-orbitfig) · [Copy a link or image](#copy-a-link-or-image) · [Export a page](#export-a-page) · [Update](#updates-and-removal)

## Quick start

**No build required.** You need macOS, Orca Desktop 1.4.315 or later, WebGL, the `orca` CLI connected to the local app and a copy of this repository. The screenshots show the bundled editor running in a headless test host with the generated Orbit.fig sample.

### 1. Install from the ZIP

In Orca, enable plugins under **Settings → Plugins**. Already using a FIG editor? [Check for conflicts](#updates-and-removal) first.

On [GitHub](https://github.com/OhGyeongtaek/orca-fig-editor), select **Code → Download ZIP** on `main`. Extract the ZIP and keep the **orca-fig-editor-main** folder in a permanent location. Open Terminal in that folder, next to `orca-plugin.json`, and run the install command.

```sh
orca plugin install "$PWD" --json
```

Expect `approval_required` (exit code 3). Check for **local.openpencil 0.8.0**, a [trusted worker and terminal prompt hook](#permissions-and-privacy). If you trust this copy, run Orca's printed command with the exact fingerprint it supplies.

```sh
orca plugin install "$PWD" --approve YOUR_FINGERPRINT --json
```

### 2. Open your first file

In Orca's **File Explorer**, click a local `.fig` file once to open a preview tab. Double-click to keep the tab open. If Orca asks for an editor, choose **FIG Editor for Orca**. Review any file access prompt before continuing. A local `.pen` file opens the same way, as a read-only view; see [View a .pen file](#view-a-pen-file).

## Try it with Orbit.fig

<details>
<summary>Make fresh practice files offline (optional)</summary>

The editor can open your own FIG files without this step. For the walkthrough, use Node.js 24 and the [sample generator](scripts/create-samples.mjs). It draws the [Orbit artwork](scripts/sample.mjs) offline. The ZIP includes the generator because FIG files are themselves ZIP archives. No npm install or build is needed.

Open Terminal in the extracted plugin folder, next to `orca-plugin.json`. Run this block as written, including the quotes for paths with spaces. It creates an empty practice folder in your home directory and runs the generator there.

```sh
PLUGIN_DIR="$(pwd -P)" &&
  PRACTICE_DIR="$(mktemp -d "$HOME/FIG Practice.XXXXXX")" &&
  (cd "$PRACTICE_DIR" && node "$PLUGIN_DIR/scripts/create-samples.mjs")
```

Open the folder printed by the command as a workspace in Orca. This is the inner `Orbit-…` folder. In **File Explorer**, choose **Orbit.fig** for the walkthrough or **Orbit-Study.fig** to try exporting Korean text and an image. The study also includes a hidden rectangle and a shape extending left of the origin.

Each run creates fresh copies without overwriting previous work. Keep designs and exports outside the plugin folder to avoid changing the installation or losing work on update.

</details>

1. Open a copy of Orbit.fig in Orca.
2. Drag the small circle next to the crescent moon.
3. Select Add text and type Star.
4. Select the text again, change it to Morning Star, and save.
5. Reopen the file to see your changes.

Expand **Lunar** in **Layers** to select the circle named **Star**. To put new text inside the card, select **Lunar** before **Add text**. Edit **Text content** in the properties panel. Press **Enter** to apply and **⌘S** to save the FIG before closing the tab or restarting Orca.

Use the page picker above the layers to switch to **Palette**. The two buttons at the top left toggle the **Layers panel** and **Properties panel** independently. They stay visible when both panels are hidden. The canvas keeps its zoom.

Keep a backup of important designs. The first edit adds a document identifier to the FIG's plugin data. Unsupported features can change when the engine saves a file. Local fallback fonts, including Orbit Hangul for Korean, can change text measurements.

## Copy a link or image

Right-click a layer name or the artwork on the canvas. The menu acts on that layer alone unless it is part of the current selection. Use **Shift-click** or **Multi-select** to select several layers.

![Context menu for Lunar showing Copy element link, Copy as PNG, Save PNG and Delete](docs/layer-menu.png)

| Action | Result |
| --- | --- |
| **Copy element link** | Copies a reference to saved layers. Paste it yourself where you want to share it. |
| **Copy as PNG** | Puts the rendered selection on the clipboard. Paste it into an image editor. |
| **Save PNG…** | Opens a file picker for the same selection. The suggested name is `selection.png`. |
| **Delete** | Removes editable layers. Choose **Undo** to restore them. |

Both selection PNG actions keep the longer edge at or below **2,048 px**. For a full page, use [Export](#export-a-page). For keyboard access, focus a layer and press **Shift+F10**, or tab to **Layer actions** and press **Enter**. Use the arrow keys to choose an action.

### Follow an element link

Save the FIG first. A single layer gives you a one-line path with a node ID.

```text
/Design/Orbit.fig#node=334:4
```

**Check the path before sharing.** A link can expose your account name and folders. Multi-layer links also include document, page and layer names, IDs and file fingerprints. Nothing is sent automatically. A recipient needs their own access to the file.

1. Open the **same saved FIG** in Orca.
2. Choose **Open element link** in the top bar (⌥⇧L) and paste the whole link.
3. If asked, enter the current file's absolute path in **Saved FIG path**. Choose **Open** to fit the selection on its page.

<details>
<summary>File limits and link troubleshooting</summary>

Pasting a link cannot open an arbitrary file.

- Use a regular local FIG up to 32 MiB. Avoid symlinks, hard links, `#` and line breaks in paths. Spaces and Korean characters are supported.
- Check the exact path when copies have identical contents. A short link identifies a node by ID and cannot prove a file version. Review the selected layer before editing.
- Select up to 100 ordinary layers on one page. Avoid mixing a parent with its children. Older `#openpencil-fig/v1/` links are supported. After changing a file, copy a fresh link if verification fails.
- A **file link** in chat opens a document. Depending on Orca's link settings, you may need **Open file** or **⌘-click**. To jump to layers, use **Open element link** inside the editor.

</details>

## View a .pen file

Click a local Pencil (`.pen`) file in Orca’s File Explorer to open **OpenPencil PEN Preview**. The read-only preview uses OpenPencil 0.19.0’s built-in PEN reader and canvas. It may display icon-font ligatures as text, and resources that the engine cannot load inside Orca's isolated editor may be missing. The preview title uses the first page name. Editing, saving, exporting and element links are available for FIG files.

## Export a page

Choose **Export** at the top right. The **Current page** options include all visible artwork, even off screen, and reflect unsaved edits. Selection outlines, panels and zoom do not affect the output.

![Export menu offering PDF and PNG for Current page and PDF for All pages](docs/export-menu.png)

| Scope | Format | What you get |
| --- | --- | --- |
| Current page | PDF | One sheet sized to the artwork bounds. |
| Current page | PNG | A transparent image at one pixel per design unit. The long edge scales down to 8,192 px if needed. |
| All pages | PDF | One sheet per nonempty page in document order, up to 200 sheets. Available for multi-page files. |

Choose a name and location in the save dialog. For example, the suggested name for the Palette page is `Orbit - Palette.png` or `Orbit - Palette.pdf`. The whole document defaults to `Orbit.pdf`. Cancel to leave the FIG unchanged. If the page changes during export, retry. For files over the **64 MiB** save limit, try a smaller page or reduce the artwork size.

## Permissions and privacy

The plugin registers separate default editors for `.fig` and `.pen` files. The PEN preview has no document write path. The **trusted Node.js worker runs with your user account's access** on the Orca host. Review the [manifest](orca-plugin.json) and [worker](worker/main.mjs) before installing.

- **Mac copying.** The worker runs a local `osascript` helper when you copy. For links, it uses Orca's existing macOS Accessibility access to match a temporary editor marker with a path, then checks the saved bytes. If the path is unavailable, enter it under **Saved FIG path**. If **Copy manually** appears, press **⌘C**. Copying a PNG does not need the file path.
- **Clipboard safety.** For native writes, the helper holds the previous clipboard items in memory (up to 32 MiB), verifies the new data and attempts to restore the old items on failure only while it still owns the clipboard. If the previous clipboard cannot be backed up safely, the copy stops. Check the status bar before pasting. For an image, try **Save PNG…** instead.
- **Terminal prompts.** The `agent.prompt.before` hook receives prompts Orca submits to terminal agents across workspaces. For matching design requests it adds Korean instructions to report verified saved paths and links, even for some English prompts. This is on by default. Turning off **Request paths and links to saved FIG files** in plugin settings stops the added instructions. The hook still receives and checks prompts. Disable the plugin to stop the hook. It uses `settings:own` for its preference and does not store or forward prompts. Paths in an agent response may appear in provider history. Direct terminal typing and native chats bypass this hook.

### Optional native chat tool

**FIG Editor for Orca — FIG Links MCP 0.6.0** is a separate, read-only tool for compatible agents started by Orca. It may be available to more than one chat. Updating the editor does not update an existing MCP installation. To get a new server or the complete license folder, close chats using it, uninstall the old companion and repeat setup. You can edit and export without it.

<details>
<summary>Configure one folder for saved FIG links</summary>

On macOS with Node.js 24 or later, choose a dedicated folder outside the plugin folder with no symlinks. For practice, replace the example path with the full `Orbit-…` path printed by the generator. Run these commands from the extracted plugin folder.

```sh
FIG_DIR="$HOME/Designs"
MCP_DIR="$(node mcp/configure.mjs "$FIG_DIR")" &&
  orca plugin install "$MCP_DIR" --json
```

The [setup script](mcp/configure.mjs) runs with your normal Node permissions **before** approval. It creates a private folder under your home directory with a copy of the server and a manifest containing absolute paths. Keep that folder private and in place. Check the Node executable, server path and allowed folder in the request for **local.openpencil-fig-links-mcp**, then use its own fingerprint in the same terminal.

```sh
orca plugin install "$MCP_DIR" --approve YOUR_MCP_FINGERPRINT --json
orca mcp list --environment local --json
```

Node grants read access to the bundle and the folder tree. The tool accepts only a filename directly inside that folder. It rejects links, replaced folders, empty designs, files over 32 MiB and archives declaring more than 128 MiB of entries. These checks do not establish who saved the file or how it looks.

Check that `Orbit.fig` is directly inside the allowed folder. In a new MCP-enabled chat, ask “Use `openpencil_fig_links/fig_saved_link` on `Orbit.fig` and return its link.” Use the name Orca lists if it differs. The server returns the absolute path and a Markdown link to the caller. It does not edit files or make network requests. Your chat provider can see the result. The agent decides whether to invoke the tool and include a link.

</details>

## Updates and removal

The display name has changed. Keep your existing installation folder and plugin key. Save and close affected FIG tabs first. Check `orca plugin list --json` and keep a backup of the old folder. Use only one default FIG editor. If an older `local.openpencil-fig` or `local.openpencil-fig-chat` takes over, disable that plugin in Settings. For a development copy use `orca plugin dev unload OLD_KEY --json`.

- **ZIP install** — Replace the contents of the same source folder with the new, extracted version. Run `orca plugin update local.openpencil --json`. If the source is missing, restore the folder at its original path.
- **Git install** — Run `orca plugin update ohgyeongtaek.openpencil --json`. A branch follows new commits when you update. A commit pin stays fixed.
- **Approval** — Updates from the same source can retain approval for unchanged access. Review any new access before accepting a new fingerprint. Check the list again after updating.
- **Remove** — Use `orca plugin uninstall KEY --json` with the installed key. To roll back, install the previous trusted copy. To change the MCP folder, Node executable or bundle, close chats using it, uninstall the companion and repeat setup. Check the MCP list before deleting the generated folder.

<details>
<summary>Alternative first install from GitHub</summary>

For a public repository, the Orca host can install over HTTPS with Git. Choose one installation method to avoid duplicate editors. Run the command again with the fingerprint Orca returns after reviewing the request. For a fixed build, replace `main` with a trusted full commit SHA.

```sh
orca plugin install https://github.com/OhGyeongtaek/orca-fig-editor.git --ref main --json
```

Orca derives the key `ohgyeongtaek.openpencil` from the GitHub owner and the manifest ID. A local ZIP install keeps `local.openpencil`. For the practice files and optional MCP setup, use an extracted copy of the same revision. The host cannot prompt for credentials. If authentication fails, check host access or use the ZIP. Keep credentials out of URLs.

</details>

<details>
<summary>Rebuild and test from source</summary>

Use Node.js 24, npm, the Orca CLI and a Playwright Chromium headless shell in a separate development checkout. Keep dependencies and build outputs out of your installation folder. The [web font sources and rebuild instructions](licenses/Assets.txt) are separate from the normal build.

```sh
npm ci
npm run build
npm test
npx playwright install chromium --only-shell
npm run test:ui
git diff --exit-code -- editor mcp/fig-links.cjs THIRD_PARTY_NOTICES.txt
```

To inspect the committed installation without development dependencies, use a temporary folder.

```sh
CHECK_DIR="$(mktemp -d)" &&
  git archive HEAD | tar -x -C "$CHECK_DIR" &&
  orca plugin validate "$CHECK_DIR" --json &&
  orca plugin check "$CHECK_DIR" --json &&
  orca plugin inspect "$CHECK_DIR" --json
```

</details>

## Licenses

The [MIT License](LICENSE) covers the original code and documentation for this plugin and its optional MCP companion. You may use, copy, modify, merge, publish, distribute, sublicense and sell the software. Include the copyright and permission notices in all copies or substantial portions of the software. The software is provided without warranty.

You may use, modify and redistribute the original [Orbit artwork](scripts/sample.mjs) for any purpose, with or without attribution. See the [separate artwork and font terms](licenses/Assets.txt).

OpenPencil, other libraries, WebAssembly modules and fonts retain their own licenses. See [third-party notices](THIRD_PARTY_NOTICES.txt), [additional credits](licenses/Additional.txt) and [font licenses](licenses/). This product uses software developed by the FreeType Team. This software is based in part on the work of the Independent JPEG Group.
