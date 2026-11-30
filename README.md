# Sliding Book-Spine Panes for RemNote

Brings **Obsidian Stacked Tabs / Andy Matuschak's Sliding Panes** to RemNote (`Shift + Click` any document or link to stack panes side-by-side).

*Built with the help of Gemini.*

## Features
- **Live Stacked Book-Spine Deck**: Open documents render as an overlapping horizontal deck of paper cards with clickable vertical book spines (`38px` default) showing each note's title and icon.
- **Natural Peeking & Tactile Gliding**:
  - **1 tab**: Stays in native single-pane flow with a persistent left spine.
  - **2 tabs**: Equal `50% / 50%` side-by-side split.
  - **3–5 tabs**: Active pair shares the workspace while adjacent tabs peek naturally at the edges.
  - **6+ tabs**: Outer tabs collapse cleanly into left/right vertical spine stacks while active cards glide smoothly across the screen (`0.34s` weighted paper curve).
- **Zero-Latency Switching & Native Close**: All open panes stay mounted for instant switching, and each spine includes an integrated `×` close button and `+` new-tab button.
- **Active Theme Inheritance**: Automatically adapts colors, borders, accents, and shadows to your active RemNote theme or Custom CSS (Light & Dark).

## Shortcuts & Usage
- `Shift + Click` any document/link: Open it as a new sliding book-spine tab
- Click any vertical spine: Slide smoothly to that document
- `Alt + [`: Focus next tab / pull right-stacked spine left
- `Alt + ]`: Focus previous tab / push active spine right
- `Alt + Shift + T`: Open a new spine tab
- `Alt + Shift + W`: Close the focused spine tab
- `Alt + Shift + S`: Toggle Sliding Book-Spine Panes On / Off

## Settings
Customize everything in **Settings → Plugins → Sliding Book-Spine Panes**:
- **Enable Sliding Book-Spine Panes**
- **Book Spine Width (px)** (`28` to `60` px)
- **Show Active Spine Headers**
- **Hide Horizontal Top Tab Bar When Spines Active**
- **Open Sidebar Clicks as New Spine**

## Development
```bash
npm install
npm run dev
```
Then load `http://localhost:8080` in RemNote via **Settings → Plugins → Build → Develop from localhost**.
