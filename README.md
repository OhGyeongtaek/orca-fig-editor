# OpenPencil for Orca

Open and edit local `.fig` files in Orca. Move a shape, add text, and save your changes without leaving the editor.

![Editing Orbit in Orca](docs/Orbit.gif)

[Watch the full video](docs/Orbit.mp4)

## Quick start

You need Orca Desktop 1.4.315 or later on macOS, the `orca` CLI connected to that app, WebGL and access to this repository. All editor assets are included. There is no build step. Save your work before replacing a previous FIG editor. See [migration](#updates-and-removal) if you have one installed.

1. Select **Code → Download ZIP** on `main`. Extract the archive. In Terminal, go to the extracted **orca-openpencil-main** directory containing `orca-plugin.json`.
2. Run the following command in that directory.

```sh
orca plugin install "$PWD" --json
```

3. Check the prompt for **local.openpencil 0.6.0**. This installs one default FIG editor with access to files opened in it, a trusted Node worker running as your user, `settings:own` and `agent.prompt.before`. The hook can see prompts Orca submits to terminal agents across workspaces. Review the source and approve only if you trust it. Use the exact fingerprint Orca prints for these files and permissions.

```sh
orca plugin install "$PWD" --approve YOUR_FINGERPRINT --json
orca plugin open local.openpencil --editor "$PWD/samples/Orbit.fig" --json
```

4. Grant file access if prompted. [Orbit.fig](samples/Orbit.fig) is included in the ZIP. Make a copy before editing.

## Try it with Orbit.fig

1. Open a copy of Orbit.fig in Orca.
2. Drag the small circle next to the crescent moon.
3. Select Add text and type Star.
4. Select the text again, change it to Morning Star, and save.
5. Reopen the file to see your changes.

In the video, expand **Lunar** and select **Star** to drag the circle. Select **Lunar** before **Add text** to put the new text inside the card. Use **Text content** to change the words. Press Enter to apply and ⌘S to save. Orange circles mark clicks in the recording.

## Edit and share

* Select a frame before **Add text** to insert a caption in that frame. With no frame selected, the new layer appears near the viewport center. **Text content** changes the displayed text. **Layer name** changes its label. Press Enter or click another control to apply an edit. Use Shift+Enter for a line break. Path text and locked layers have restrictions.
* Use **Undo** or **Redo** in the toolbar. **Tab updated** means the editor synced the tab. Use **⌘S** or **Ctrl+S** to save to disk. Check for errors before sharing. External edits are not merged automatically.
* Select a layer, or use Shift-click or **Multi-select** to select several. Click **Copy link** and paste it into any chat yourself. If copying is blocked, use **Copy manually** and press ⌘C or Ctrl+C. No chat is connected and nothing is sent automatically. **Save PNG** exports the selection separately, up to 2,048 pixels on its longer side.
* Open the same FIG with file access, paste the full `#openpencil-fig/v1/…` string in **Element link** and click **Open element link**. The editor switches pages, selects the matching layers and fits them on screen. Up to 100 ordinary layers from one page are supported. Missing, moved or invalid layers cancel the operation. The link cannot open a path or grant access.
* Links contain a document fingerprint and root, page and layer IDs. The first edited export stores a random ID and original fingerprint in root plugin data. Identical copies may accept the same links. Other editors can rewrite IDs. Save new layers before sharing and supply the file separately.

## File links and terminal tasks

A Markdown link to a local FIG opens the document. In Orca 1.4.315 an ordinary click can show an action menu. Choose **Open file** or use **⌘-click** to open internally. If needed, select **OpenPencil for Orca**. The shared file and URL click preference applies to chat and terminals. This plugin leaves it unchanged. Orca does not forward layer fragments from chat. HTTP links open in the browser.

The optional **Request paths and links to saved FIG files** setting starts enabled. Turn it off in this plugin's settings to stop adding guidance. The worker checks incoming terminal prompts locally and neither saves nor forwards them. For recognized design requests it asks the agent to reopen and verify files it created or changed, respect the requested output format and include a path and Markdown link. This is best effort. Direct typing and native chat do not receive the terminal hook.

## Optional native chat file links

The editor works independently. Install this local companion only if you want a native chat tool. Use macOS with Node.js 24 or later. Run these commands in the extracted directory. Replace the example folder with an existing dedicated folder of designs that you trust.

```sh
FIG_DIR="$HOME/Designs"
MCP_DIR="$(node mcp/configure.mjs "$FIG_DIR")" &&
  orca plugin install "$MCP_DIR" --json
```

Check for `local.openpencil-fig-links-mcp 0.6.0`, one `openpencil_fig_links` stdio server and no editor, hook or additional capability. Check the generated `orca-plugin.json` for your Node executable, bundled server and folder. Review the fingerprint first, then approve this separate installation.

```sh
orca plugin install "$MCP_DIR" --approve YOUR_MCP_FINGERPRINT --json
orca mcp list --environment local --json
```

Keep the generated directory in your home folder. The server references its bundle by absolute path. Open a **new** native chat with MCP support and ask it to use `openpencil_fig_links/fig_saved_link` on `Orbit.fig` and return the resulting link. The file must already be saved directly in the chosen folder. The model decides whether to call the tool and whether to include a link in the final answer. Explicitly requesting it improves reliability.

The Node process can read its bundle and the approved directory. The tool accepts one filename, checks the actual saved FIG, then returns its absolute path and Markdown link to the calling chat. Paths may reveal local account or folder names to the chat provider. Use a dedicated folder. The server has no network client, prompt log or file-writing operation. It rejects missing or replaced folders, path traversal, nested files, symbolic and hard links, empty designs and files over 32 MiB. Use a real absolute path with no symlink components.

## Install directly from GitHub

Choose one editor installation method. For a private repository, Git on the Orca host needs noninteractive access. Never put a token in the URL. With a working SSH key, use the following command and repeat it with `--approve YOUR_FINGERPRINT` after reviewing the request.

```sh
orca plugin install git@github.com:OhGyeongtaek/orca-openpencil.git --ref main --json
```

The GitHub key is `ohgyeongtaek.openpencil`. Open a local file using `orca plugin open ohgyeongtaek.openpencil --editor "$PWD/Orbit.fig" --json`. HTTPS installations can use `OhGyeongtaek/orca-openpencil` when the host has a credential helper. Pin a reviewed commit instead of `main` if you need an immutable version.

## Updates and removal

* Save and close affected FIG tabs first. Check `orca plugin list --json`. Earlier `openpencil-fig` and `openpencil-fig-chat` builds use different keys. Installing this version leaves those editors and any old hooks registered. Disable an old installation before migrating, or unload an old development copy with `orca plugin dev unload OLD_KEY --json`. To roll back, remove the new plugin and reinstall the saved previous folder or load the old development folder again.
* For the ZIP installation, replace the contents of the same source directory with the new distribution, then run `orca plugin update local.openpencil --json`. If the folder moved, restore it or reinstall from the new location. For a Git branch use `orca plugin update ohgyeongtaek.openpencil --json`. Commit pins stay pinned. Check the installed version and review any changes in access. Updates with unchanged permissions may run automatically.
* For MCP, use `orca plugin update local.openpencil-fig-links-mcp --json` to re-copy the configured directory. To change Node, update the bundled server or change the allowed folder, uninstall the companion and run the setup steps again. If startup fails, check Node 24+, folder identity and the original generated directory. Never grant access to a wider folder as a workaround.
* Remove the relevant key with `orca plugin uninstall local.openpencil --json`, `orca plugin uninstall ohgyeongtaek.openpencil --json` or `orca plugin uninstall local.openpencil-fig-links-mcp --json`. Close chats using the old MCP server and check the plugin and MCP lists again before deleting any generated companion directory.

## Rebuild and test

Only contributors need Node.js 24, npm and Chrome. Use a clean checkout.

```sh
npm ci
npm run build
npm test
CHROME_CHANNEL=chrome npm run test:ui
orca plugin validate . --json
orca plugin check . --json
orca plugin inspect . --json
git diff --exit-code -- editor mcp/fig-links.cjs THIRD_PARTY_NOTICES.txt
```

The editor loads local fonts, including Nanum Gothic Regular for Korean text. Online font providers are disabled. Font metrics may differ from an unavailable original face. See [license](LICENSE), [third-party notices](THIRD_PARTY_NOTICES.txt) and the [font license](licenses/NanumGothic-OFL.txt).
