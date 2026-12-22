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

## Share a selection

Select layers with Shift-click or **Multi-select**. Click **Copy link**. If blocked, select **Copy manually** and press ⌘C or Ctrl+C. Paste the result into the chat of your choice. Nothing is sent automatically. Use **Save PNG** for a separate image up to 2,048 pixels on its longer side.

The recipient needs the same saved FIG and file access. Paste the full `#openpencil-fig/v1/…` string into **Element link** and click **Open element link**. The editor finds the page, selects the layers and zooms to them. Links contain IDs and a document fingerprint, with no file path. A link cannot open a file or grant access.

Save new layers first. A link supports up to 100 ordinary layers on one page. Missing or moved layers can invalidate it. Identical copies can share IDs. Saving an edited file adds a persistent ID and its original fingerprint to the root plugin data. Another editor may rewrite them. Keep backups of important files. The [OpenPencil engine](https://github.com/open-pencil/open-pencil/tree/f70c35ac0fd8e16e005f13a22a39297849fd16cb) may change unsupported features when saving.

## File links

On Orca 1.4.315, clicking a local file link can show an action menu. Choose **Open file**, or use **⌘-click** to open internally. Select **OpenPencil for Orca** if asked. The plugin leaves shared chat and terminal click settings alone. File links open documents. To select layers, use **Element link** inside the editor.

**Terminal agents.** For design requests Orca submits to terminal agents, the worker asks for paths and links to verified, saved FIG files. This guidance is optional. Turn off **Request paths and links to saved FIG files** in plugin settings to skip it. Direct typing and native chats bypass this hook. The worker does not store or forward prompts. Agents can omit links.

### Optional native chat tool

Use macOS with Node.js 24 or later. From the extracted directory, choose one existing dedicated folder with no symlink components. Replace the example path below.

```sh
FIG_DIR="$HOME/Designs"
MCP_DIR="$(node mcp/configure.mjs "$FIG_DIR")" &&
  orca plugin install "$MCP_DIR" --json
```

Review **local.openpencil-fig-links-mcp 0.6.0** and its only stdio server, `openpencil_fig_links`. Check the absolute Node, bundle and folder paths in the generated manifest. Keep the generated directory. Then use the new fingerprint.

```sh
orca plugin install "$MCP_DIR" --approve YOUR_MCP_FINGERPRINT --json
orca mcp list --environment local --json
```

Place a copy of Orbit.fig in the chosen folder. In a new MCP-enabled chat, ask “Use openpencil_fig_links/fig_saved_link on Orbit.fig and return its link.” The agent chooses whether to call the tool and include the result.

The Node process has read access to its bundle and the approved folder. The tool takes a filename, checks the saved FIG and returns its absolute path and Markdown link to the calling chat. Paths may reveal account or folder names to the chat provider. The server does not write files or send network requests. It rejects replaced folders, nested paths, links, empty designs and files over 32 MiB.

## GitHub installation

Use one editor installation method at a time. Git on the Orca host needs noninteractive access to this private repository. With an authorized SSH key, run the command below, review the fingerprint and repeat with `--approve YOUR_FINGERPRINT`.

```sh
orca plugin install git@github.com:OhGyeongtaek/orca-openpencil.git --ref main --json
```

Use `ohgyeongtaek.openpencil` as the plugin key when opening files. If authentication fails, check the host's access or use the ZIP. Never put a token in a URL.

## Updates and removal

Save and close affected tabs. Check `orca plugin list --json`. Legacy `openpencil-fig` and `openpencil-fig-chat` use separate keys. Disable them first to avoid duplicate editors and hooks. Use `orca plugin dev unload OLD_KEY --json` for development copies. Keep their folders for rollback.

* For ZIP installs, replace the source in the same folder, then run `orca plugin update local.openpencil --json`. Restore a missing folder before retrying. For Git installs use `orca plugin update ohgyeongtaek.openpencil --json`. Updates with the same permissions may run automatically. A commit pin stays pinned.
* Remove one installation with `orca plugin uninstall KEY --json`. Use the relevant editor key or `local.openpencil-fig-links-mcp`. Check the plugin list again. For rollback, reinstall the previous trusted copy.
* To change the MCP folder, Node executable or bundle, remove the companion, close chats using it, then run setup again. Check the MCP list before deleting an old generated directory.

## Rebuild and test

Contributors need Node.js 24, npm and Chrome. Run in a clean checkout.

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

The editor uses local fonts, including Nanum Gothic Regular for Korean. A fallback can change text metrics. See the [license and sample reuse terms](LICENSE), [third-party notices](THIRD_PARTY_NOTICES.txt) and [font license](licenses/NanumGothic-OFL.txt).
