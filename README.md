# Gratitude Jar

A gratitude jar for Obsidian. Drop in what you're grateful for, watch the jar fill up, and shake it to pull out a moment worth remembering.

![The jar with 59 slips in it](screenshots/demo-jar.png)

## What it does

- **Add to the Gratitude Jar** (the jar icon in the ribbon, or the command). A small box asks "What are you grateful for?". Type it and press Enter. It's saved to today's daily note, and you never leave what you were doing.
- **Open the Gratitude Jar.** A jar that fills with folded paper slips, one for each thing you've been grateful for, with a count ("93 moments of gratitude").
- **Shake the jar.** The jar shakes, a slip flies out and unfolds: what you wrote, when you wrote it ("September 15, 2026 · 3 months ago"), and a link that opens the note with that line selected. Click the jar itself or the button. It never shows the same slip twice in a row, and goes through every slip before repeating one.
- **Pull a slip from the jar.** The same random slip in a small window, from anywhere in your vault.

![A slip pulled from the jar](screenshots/demo-slip.png)

## It works the moment you turn it on

There's nothing to set up, tag or create first, even in a brand new vault.

- **Where entries go:** today's daily note. The plugin uses your Periodic Notes daily settings if that plugin is on, otherwise the core Daily notes settings, otherwise a note named `YYYY-MM-DD` in the top folder of the vault.
- **If today's note doesn't exist,** it's created from your daily note template (`{{date}}`, `{{time}}`, `{{title}}` and `{{date:FORMAT}}` are filled in the way Daily notes does it). No template, no problem: the note starts empty.
- **What gets written:** a bullet at the end of the `### Gratitude` section, ending in the tag:

  ```
  ### Gratitude
  - A long walk by the river after dinner #journal/gratitude
  ```

  If the note has no Gratitude heading, one is added at the end of the note.
- **What counts as a slip:** every line in your vault that carries `#journal/gratitude` or a tag under it (like `#journal/gratitude/family`), wherever the note lives. So entries you've already written, by hand or with another tool, are in the jar from day one. The jar updates as you write.

## Adding an entry

![The add box](screenshots/demo-add.png)

- **Enter** adds it and closes the box.
- **Shift+Enter** starts a new line (it stays one entry).
- **⌘/Ctrl+Enter**, or **Add another**, adds it and keeps the box open for the next one.

Each time you open it, the box shows one of three tips for a gratitude habit that sticks:

1. **Be specific.** The more specific you can be, the more effective gratitude becomes.
2. **Be unique.** Try to vary what you're grateful for. It doesn't have to be something big.
3. **Be consistent.** Try to pick something you're grateful for every day.

## Settings

- **Heading:** the section new entries go under. Default `Gratitude`.
- **Tag:** the tag added to every entry, and the one the jar looks for. Default `journal/gratitude`.

The settings tab also shows exactly where today's entry will go and which daily note settings it's reading.

## Made to match LifeHQ

Gratitude Jar writes entries exactly where [LifeHQ](https://lifehq.practicalpkm.com) keeps them: a bullet under `### Gratitude` in the daily note, tagged `#journal/gratitude`. If you use LifeHQ, the jar is already full of everything you've captured with the Gratitude command. If you start with the jar and move to LifeHQ later, every slip shows up on LifeHQ's Gratitude page and in the "Review Gratitude" step of your Personal Retreat.

## Good to know

- Works in light and dark themes and picks up your theme's accent color (the cloth on the jar) and its color palette (the slips).
- If your system is set to reduce motion, the jar doesn't shake and the slip simply appears.
- Everything stays in your vault. The plugin never sends anything anywhere.

## Install

**With BRAT:** in the BRAT plugin's settings, click **Add beta plugin**, paste in `https://github.com/bobbleheadjoe/gratitude-jar`, and click **Add plugin**.

**By hand:** download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/bobbleheadjoe/gratitude-jar/releases/latest) into a new folder in your vault at `.obsidian/plugins/gratitude-jar/`, then turn on **Gratitude Jar** in Settings → Community plugins.

## About

Gratitude Jar is a gift from [Practical PKM](https://practicalpkm.com).

MIT License.
