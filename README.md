# Sudoku Adventure for Scriptable

An iOS app (a [Scriptable](https://scriptable.app) script) for people who track their **Sudoku Adventure** puzzles in the community Google Sheet.

It picks a random puzzle you haven't done yet, opens it in **SudokuPad**, and when you come back it saves the result to your sheet as **Solved** or **Failed**, with your solve time if you want. One tap from your home screen, no sheet editing on a tiny screen.

> [!NOTE]
> **This project was written 100% by AI** (Claude by Anthropic), then directed, tested and published by [@jach00lczyk](https://github.com/jach00lczyk). The code is short and readable, so please have a look before you install it. See [Trust & updates](#trust--updates).

## Features

- 🎲 **Random pick** from your unsolved puzzles, or go through them in order – oldest first or newest first.
- 🖼 **Puzzle card** with the video thumbnail, title, setter and constraints.
- ✓ / ✕ **Log the result** to your sheet in one tap. Failed puzzles are skipped until you've done everything else.
- 🔁 **Second chance:** when no unsolved puzzles are left, the app brings back the ones you failed.
- ⏱ **Optional solve time.** The app suggests the time since you tapped *Play* and writes it to the *Time* column.
- 📺 **Solution video** link after a failed attempt.
- 🔎 **Constraints Filter** support: only pick puzzles that match the filter in your sheet.
- 🧩 **Home screen widget** showing the puzzle in progress and your stats.
- 🆕 **New puzzles appear automatically.** The sheet imports them as they're released.
- ⬆️ **Update check.** The app tells you when a new version is on GitHub and can update itself.

## Requirements

- An iPhone or iPad with [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) (free).
- A Google account with **your own copy** of the *Sudoku Adventure Personal Tracking* sheet.

## Installation

Setup takes about 5 minutes. Steps 1–3 are easiest on a computer; step 4 onward is on your iPhone.

### 1. Get your own copy of the tracking sheet

Open the [*Sudoku Adventure Personal Tracking* sheet](https://docs.google.com/spreadsheets/d/1y4BYBEuXbzReb_tx3bTUdKwynL2JveL3ob55g6c-D-Y/edit?usp=sharing) and choose **File → Make a copy**. If you already track your puzzles in a copy, use that one. Your existing ticks stay as they are.

### 2. Add the Apps Script to your sheet

The app talks to your sheet through a small script that lives inside it.

1. In **your copy** of the sheet, open **Extensions → Apps Script**.
2. Delete the sample code and paste the whole content of [`apps-script/Code.gs`](apps-script/Code.gs). Click **Save** (💾).
3. In the toolbar, pick the function **`setup`** and click **▶ Run**.
4. Google asks for permission. Because this is your own private script, Google shows *"Google hasn't verified this app"*. Click **Advanced → Go to … (unsafe) → Allow**. The script can only access this one spreadsheet (`@OnlyCurrentDoc`).
5. In the **Execution log** at the bottom you'll see **`🔑 Your token: …`**. Copy the token, you'll need it in step 5.

> Steps 2–3 work on any computer (Windows, macOS, Linux, ChromeOS). The token is stored in your Apps Script, not on the computer. To get it onto your iPhone, send it to yourself (email, a message, a note) or save it in your password manager. Lost it? Run `setup` again: it prints the same token.

### 3. Deploy it as a Web App

1. Click **Deploy → New deployment**.
2. Click the gear icon ⚙ next to *Select type* and choose **Web app**.
3. Set **Execute as: Me** and **Who has access: Anyone**.
4. Click **Deploy** and copy the **Web app URL** (it ends with `/exec`).

> **Why "Anyone"?** Scriptable can't sign in to Google. Every request must include your secret token, and without it the script answers only "Invalid token". Nobody can see your sheet through this URL.

### 4. Install the script in Scriptable

**Option A: copy & paste**

1. On your iPhone, open [`scriptable/SudokuAdventure.js`](scriptable/SudokuAdventure.js), tap **Raw**, select all and copy.
2. In Scriptable, tap **+**, paste the code, and name the script **Sudoku Adventure** (tap the title at the top).

**Option B: Files app**

Download `SudokuAdventure.js` and move it to **iCloud Drive → Scriptable**, renaming it to `Sudoku Adventure.js`.

### 5. First run

Run the script in Scriptable. A short setup appears:

1. **Connect your sheet:** paste the Web App URL and the token.
2. **Log solve times?** Choose whether the app should ask for your time when you mark a puzzle as solved.
3. **Add a "Failed" column?** The original sheet only has a *Solved* column. To log failed puzzles, the app can insert a **Failed** checkbox column right after *Solved*. Formulas in the *Statistics* tab follow the moved *Time* column automatically. You can also do this later in *Settings*, or skip it (the *Failed* button is then hidden).

That's it. You can change everything later in **⚙︎ Settings**.

### 6. Optional: home screen widget and shortcut

**Widget:** long-press the home screen → **+** → *Scriptable* → add a widget. Long-press it → *Edit Widget* → **Script: Sudoku Adventure**, **When Interacting: Run Script**.

**Shortcut / Action Button / Back Tap:** create a shortcut with a single **Open URLs** action:

```
scriptable:///run/Sudoku%20Adventure
```

Use *Open URLs*, not Scriptable's *Run Script* action. *Run Script* waits for the script to finish, so Shortcuts shows an error that the script didn't finish in time.

## How it works

1. **Pick:** the app shows a random unsolved puzzle. Tap **Play in SudokuPad**, or **Pick another**.
2. **Play:** the puzzle opens in SudokuPad. The app remembers it as *in progress*.
3. **Come back:** run the app again (widget, shortcut or Scriptable). You'll see the puzzle with **✓ Solved**, **✕ Failed**, **Keep playing**, **Watch the solution** and **Skip**.
4. **Saved:** after a short *Saving…* screen you get a confirmation, then **Pick the next one** or **Close**.
5. **Second chance:** once every puzzle is solved or failed, the app picks from your failed ones. Solving one switches it from *Failed* to *Solved*.

## Settings

| Setting | What it does |
|---|---|
| Ask for solve time | When marking a puzzle as solved, ask for the time (pre-filled with the time since you tapped *Play*) and save it to the *Time* column. |
| Puzzle order | **Random**, **In order** (the next unsolved puzzle after the last one you did), or **Reverse order** (newest first: the highest-numbered unsolved puzzle). |
| Only Constraints Filter matches | Only pick puzzles that match the *Constraints Filter* tab of your sheet. If nothing matches, any puzzle can be picked. |
| Thumbnails | Show the puzzle video's YouTube thumbnail. |
| Update notifications | Look for a new version on GitHub once a day. Turn it off if you'd rather update manually. |
| Add "Failed" column | Shown only if your sheet doesn't have one yet. |
| Connection | Change the Web App URL or token. |
| Check for updates now | Check GitHub for a new version right now. |

## Updating

### The Scriptable script

The app checks GitHub for a new version **once a day** (you can turn this off in *Settings*). When there is one, a banner appears. Tap it to see what changed, review the code on GitHub, and choose **Install**. The app then replaces itself with the new version. Nothing is ever installed without your tap. Your settings and connection are kept.

### The Apps Script

If the Apps Script part changes, the app shows **"Apps Script update – how to update"**. To update:

1. Open your sheet → **Extensions → Apps Script**.
2. Replace the code with the new [`apps-script/Code.gs`](apps-script/Code.gs) and click **Save**.
3. Click **Deploy → Manage deployments**, select your deployment, click the pencil ✏️, set **Version: New version** and click **Deploy**.

Your Web App URL and token stay the same.

## Where is my data stored?

| What | Where |
|---|---|
| Solved / Failed / Time | Your Google Sheet. |
| Web App URL and token | The iOS Keychain on your device. |
| Settings, the puzzle in progress, cached stats, thumbnail | `Scriptable/Documents/sudoku-adventure/` on your device. |

The puzzle *in progress* is stored per device, so another device won't know which puzzle you're playing. The app connects only to your Apps Script, YouTube (thumbnails) and GitHub (update check).

## Trust & updates

Please read this before installing. It applies to any script you install from the internet.

- **You're running code from a stranger.** The Scriptable script runs on your phone, and the Apps Script runs with access to your spreadsheet. Both are short, plain JavaScript with no hidden or minified parts. Read them before you install.
- **Updates are a trust decision.** Whoever controls this repository could, in theory, publish a harmful version: for example one that changes or deletes data in your sheet or sends your token somewhere else. That is why:
  - the Scriptable app **never updates itself silently**: it shows the release notes and a **Review changes on GitHub** button, and installs only after you tap **Install**;
  - the **Apps Script is never updated automatically**: you paste new code yourself, so you can read it first;
  - you can turn off **Update notifications** in *Settings* and simply stay on a version you trust.
- **Before updating**, check [CHANGELOG.md](CHANGELOG.md) and the [list of changes](https://github.com/jach00lczyk/sudoku-adventure-scriptable/commits/main). A good habit is to look for anything new that sends data to other websites (`Request`, `UrlFetchApp`) or deletes things.
- **Limit what can go wrong:** the Apps Script can only touch the one spreadsheet it's attached to (`@OnlyCurrentDoc`), and Google Sheets keeps a version history (**File → Version history**) so you can restore your sheet.
- **Fork it** if you want full control: install from your own fork and change `REPO` at the top of the script, so updates come only from you.

## Security

- The Apps Script can only access the spreadsheet it's attached to (`@OnlyCurrentDoc`).
- Requests without your token are rejected. If your token ever leaks, run **`resetToken`** in the Apps Script editor and update it in *Settings → Connection*.
- To revoke access completely, archive the deployment (**Deploy → Manage deployments → Archive**) or remove the app's access at [myaccount.google.com/permissions](https://myaccount.google.com/permissions).

## Troubleshooting

| Problem | Fix |
|---|---|
| *Invalid token* | Copy the token again from the Apps Script execution log (run `setup` again, it prints the same token). |
| *Not set up yet* | Run `setup` in the Apps Script editor (step 2). |
| *Couldn't reach your Apps Script* | Check your internet connection and that the URL ends with `/exec`. |
| *Sheet "Sudoku Adventure Puzzles" not found* / *Missing column(s)* | The script must be attached to a copy of the tracking sheet. Don't rename the tab or the column headers. |
| *Not attached to a spreadsheet* | You created the script on script.google.com. Create it from the sheet instead: **Extensions → Apps Script**. |
| Changes to Code.gs have no effect | Deploy a **New version** (see *Updating → The Apps Script*). |
| Shortcut says the script didn't finish | Use the *Open URLs* action (see step 6). |

## For maintainers: releasing a new version

1. Bump `VERSION` in `scriptable/SudokuAdventure.js` and/or `apps-script/Code.gs`.
2. Update [`version.json`](version.json) (`client` = Scriptable script, `server` = Apps Script) and add a note to [`CHANGELOG.md`](CHANGELOG.md).
3. Push to `main`. Installed apps will notice within a day.

## Credits

- **Sudoku Adventure**: a daily series of variant sudoku puzzles published by [Rangsk](https://youtube.com/rangsk) and created by many invited setters. [Video playlist](https://www.youtube.com/playlist?list=PL7B_esJLNuKNhaog5LkEuiBdOXnWxtaFQ) · discussion on the [Puzzle Plaza Discord](https://discord.gg/AEhpTG4z45).
- **SudokuPad**: by Sven Neumann ([Patreon](https://www.patreon.com/svencodes)).
- The *Sudoku Adventure Personal Tracking* sheet: by its community authors.

This is an unofficial fan project, not affiliated with any of the above. If you enjoy the puzzles, support Rangsk and Sven, and leave the setters a kind comment under the videos.

## License

[MIT](LICENSE)
