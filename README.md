# Sliding Book-Spine Panes for RemNote

Brings **Obsidian Stacked Tabs / Andy Matuschak's Sliding Panes** to RemNote split panes (`Shift + Click` or `Alt + Click` to open notes side-by-side).

## Features
- **Book-Spine Collapsing Panes**: Inactive split panes smoothly collapse into clickable `38px` vertical book spines showing each document's title rotated vertically.
- **Active Theme Inheritance**: Automatically adapts colors, borders, typography, and accent stripes to your active Custom CSS theme (`Kinfolk`, `NatGeo`, or any `--rn-clr-*` Light/Dark theme).
- **Zero-Latency Switching**: Uses `:focus-within` combined with RemNote's tracked pane state so clicking any collapsed spine glides it open smoothly.
- **Single-Pane Safety**: Leaves single-document workspaces completely untouched until two or more panes are open.

## Installation
### Option 1: Upload Built Zip (Recommended)
1. In RemNote, go to **Settings -> Plugins -> Build**.
2. Click **Upload Plugin** and select `SlidingPanes-PluginZip.zip`.

### Option 2: Run Localhost Dev Server
1. Run `start-dev-server.bat`.
2. In RemNote, go to **Settings -> Plugins -> Build -> Develop from localhost** (`http://localhost:8080`).

## Commands & Settings
- **Command Palette / Omnibar**:
  - `Sliding Panes: Focus Next Pane (Right)`
  - `Sliding Panes: Focus Previous Pane (Left)`
  - `Sliding Panes: Toggle On / Off`
- **Plugin Settings**: Toggle on/off, adjust spine width (`px`), and choose whether the active open pane also shows its vertical spine.
