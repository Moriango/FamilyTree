# Kin

Kin is a browser-based family tree for recording relatives, portraits, birthdays, and stories. Select two people to see how they are related, or explore the colored lines connecting parents and children.

The live site is **https://moriango.github.io/FamilyTree/**. Family data stays in that browser. It is not uploaded to GitHub.

## Requirements

- [Node.js](https://nodejs.org/) 24 or 26, with npm. Node.js 26 was used to verify this project. The installed test runner also supports Node.js 22.12 or later within the 22.x release line.
- A modern browser with JavaScript and IndexedDB enabled.
- An internet connection for the initial npm installation.

Kin is a Vue application, not a Python application. Dependencies are managed by `package.json` and `package-lock.json`; `requirements.txt` is an informational note, not a Python package list.

## Getting started

1. Clone or download this repository and open a terminal in the project folder:

   ```sh
   git clone https://github.com/Moriango/FamilyTree.git
   cd FamilyTree
   ```

   If your cloned folder has a different name, use that name instead.

2. Install the locked dependencies:

   ```sh
   npm ci
   ```

3. Start the development server:

   ```sh
   npm run dev -- --host 127.0.0.1 --port 5173
   ```

4. Open **http://127.0.0.1:5173/** in your browser. If port 5173 is occupied, Vite may choose another port; use the URL it prints. To stop the server, press **Ctrl+C** in the terminal.

The first visit loads a fictional sample family. Use **Start my tree** to replace it with an empty tree and add your own family. This replaces the current tree, so export a backup first if it contains data you want to keep. **Sample** also replaces the current tree.

## Using the tree

- **Show the toolbar:** Choose **Menu** at the top of the page to keep it open, and **Hide menu** to close it. You can also move the mouse to the top, double-click an empty area, or press Escape, Alt, or Ctrl. Unless it is pinned open, it slides away after you leave it.
- **Add and edit people:** Choose **Add person**. Double-click a card to open its profile, then choose **Edit**. Add photos, bios, birthdays, parents, children, and multiple spouses in the form. A bio can include a markdown link, such as `[obituary](https://example.com)`. Click **Save** to keep changes.
- **Change who you are:** Double-click a card to open its profile, then choose **This is me**.
- **See a relationship:** Single-click two different cards. A banner describes their connection. Click empty chart space, choose **Clear** on the banner, or press Escape to clear the selection.
- **Explore a line:** Click a colored line to see the people it connects.
- **Move and zoom:** Drag an empty part of the chart to pan. Scroll up to zoom in and down to zoom out.
- **Search and themes:** Use the toolbar to find a person or choose a theme.
- **Family groups:** Choose **Family** in the toolbar to see every family. Choose **Family tree** on a profile to see only the families that person belongs to. Groups stay on this tree; the chart does not switch. Each group is headed by the oldest person with no parents recorded. It lists their blood relatives and the people who married those relatives. A person can be in more than one group. Add a photo to a group. The opened person shows their ancestors, aunts and uncles, siblings and their children, and descendants. A spouse's extended family is not included unless those people are also direct relatives.

Children with recorded birthdays are arranged by birth date; a birth year alone can also be entered. If a relationship is missing or incorrect, check the recorded parent and spouse links.

## Your data and backups

- Family data, including portraits, family-group photos, and bios, is stored in this browser's IndexedDB. It is not automatically shared with other people, devices, browsers, or computers. A theme preference is stored in browser local storage.
- Browser storage is tied to the exact origin: protocol, hostname, and port. For example, `http://localhost:5173` and `http://127.0.0.1:5173` are separate stores. Use the same address each time.
- Changes normally survive a refresh or browser restart. Clearing site data, private browsing, storage restrictions, or a full disk can remove or prevent saved data. If IndexedDB is unavailable, the app may fall back to temporary memory without a warning; data in that mode is lost on refresh or close.
- Use **Export** regularly. The file is named from the last name of the person marked **You**, for example `Rivera family tree.json`. In Chrome or Edge, the first export asks where to save it, and later exports replace that file while the last name stays the same. Other browsers download the file and may keep an extra copy instead of replacing it. The file contains private family details and photos. **Import** replaces the current tree and family photos immediately, without a confirmation prompt; export the current tree first if you need it.
- To give someone a copy, send them an export through a channel you trust. They can run Kin and import it into their own browser; later edits do not sync automatically. They can then open their profile and choose **This is me**.
- Before pushing to GitHub, check `git status` and the files you are uploading. Do not commit family exports, private photos, or other sensitive information. The existing `.gitignore` does **not** automatically ignore family exports. Keep backups outside the repository or add appropriate ignore rules. Removing a committed file later does not remove it from Git history.

## Development

```sh
npm test          # Run the test suite
npm run build     # Type-check and create the production build in dist/
npm run preview   # Preview a previously created build locally
```

The app uses Vue 3, TypeScript, Vite, and Vitest. The production build is static; the preview command is intended for local preview, not as a production server. The app does not provide accounts, a shared database, or automatic syncing.

## Troubleshooting

- **An empty or different tree appears:** Check that you opened the same browser and exact URL and port as before. Import a backup if necessary.
- **Changes disappear after refresh:** Check that IndexedDB is enabled and site data is not being cleared; avoid private browsing for the primary copy. Export a backup and test that it can be imported.
- **The toolbar is hidden:** Move the mouse to the top, press Escape, Alt, or Ctrl, or double-click empty chart space.
- **A command fails due to Node.js:** Check `node --version` and use a supported version, then run `npm ci` again.
