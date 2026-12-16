# Port Atlas 2024

[**Download Port Atlas for Windows x64**](https://github.com/ZhenyaRUS39/PortAtlas/releases/latest/download/PortAtlas-2024-Windows-x64.zip)

Port Atlas is an offline English-language viewer for **World Ports Info 2024**. Find a port by country, name or UN/LOCODE, or select it on the map. The public download includes the viewer and its dependencies. You supply your own archive.

## Screenshots

[![Numbered group expanded into clickable ports](docs/screenshots/group.png)](docs/screenshots/group.png)

| World map | Rotterdam on the map | Port Info | Port Scheme |
| :---: | :---: | :---: | :---: |
| [![World port map and list of countries](docs/screenshots/world.png)](docs/screenshots/world.png) | [![Selected location](docs/screenshots/region.png)](docs/screenshots/region.png) | [![Sample port card](docs/screenshots/viewer.png)](docs/screenshots/viewer.png) | [![Sample port diagrams](docs/screenshots/gallery.png)](docs/screenshots/gallery.png) |

*Click a screenshot to enlarge it. The card and diagrams are demonstration material.*

## Getting started

1. Extract the entire ZIP. Leave all three DLLs beside `PortAtlas.exe`.
2. Run `PortAtlas.exe`, choose the root folder containing the country directories and reference collections, then select **Connect and rescan**. The first scan may take several minutes.
3. Expand a country or use **Ctrl+K** to search the port list. You can also select a port directly on the map.

Click a **numbered circle** to see the ports in that group. Each line ends at a clickable anchor and port name. Select either to open **Port Info**, even when two ports share the same coordinates. The labels fan out for readability and do not indicate geographic positions.

For large groups, use the arrows above the map to see more ports or choose **Zoom to group** to take a closer look. Click the orange centre or press **Esc** to collapse the group.

## Working with a port

| View | Contents |
| --- | --- |
| **Map** | Pan and zoom to find ports. Select the globe to return to the world view. |
| **Port Info** | The selected port’s PDF card, or a summary if a card is unavailable. |
| **Port Scheme** | Plans, charts and diagrams for the selected port. |
| **Pictures** | Photographs, including aerial and satellite views of the port. |

PDFs open in **Fit page** mode. Scroll down for the next page or up for the previous page. On enlarged pages, scroll to the bottom or top first. The same edge behaviour works in tables and thumbnail grids. Use **Ctrl+wheel** to zoom in a PDF.

Scroll the mouse wheel over an image to zoom around the pointer. The arrow keys turn pages or move through images in the selected category. Click an animated GIF to play it once. **Esc** returns to the thumbnails.

The viewer uses filenames and image content to distinguish plans from photos. If it sorts an image incorrectly, open it and use **Move to Pictures** or **Move to Port Scheme**. This saves a local preference and leaves the original file in place.

**Documents** opens the reference collection and lets you search all archive files. **ISPS documents** and **World atlas and UN/LOCODE** open their own collections. The viewer follows the Windows reduced motion setting.

### Index and privacy

- The index and WebView2 profile stay under `%LOCALAPPDATA%\PortAtlas2024-Public`. Each launch loads the saved index. Changing the folder starts a scan automatically. Use **Rescan** for a manual update.
- Coordinates come from the first page of supported Details PDFs up to 8 MB. When rescanning the same folder, unchanged paths and sizes reuse cached coordinates.
- Where possible, a local UN/LOCODE workbook supplies unique country and port name matches for folders without a card. Ports without coordinates can still appear in the list. Differences over 150 km between PDF and workbook positions are flagged for review.
- Use the map for document lookup only. **Do not use it for navigation.**

### Requirements and build

Windows x64 with .NET Framework 4.8 and [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). The release needs no Node.js or Python installation.

To build from source, use PowerShell 7, Node.js 22.13 or later with npm, and Python 3.10 or later. Run the following from the repository root. The download step retrieves the pinned WebView2 SDK from NuGet and checks its hash.

```powershell
npm install --ignore-scripts --omit=optional
./tools/restore-webview.ps1
./build.ps1 -WebView2 "$PWD\.local\webview2"
node --test tools/test-cards.cjs tools/test-ports.cjs tools/test-navigation.cjs tools/test-map.cjs
python tools/verify.py
```

The resulting `PortAtlas-2024-Windows-x64.zip` is in the repository root. No port documents are required to build or verify the package. To run the Windows startup check with an isolated profile, use `./tools/test-startup.ps1 -WebView2 "$PWD\.local\webview2"`.

### Dependencies

The release includes the applicable notices in `Licenses/` for Microsoft WebView2, PDF.js and its bundled components, world-atlas, flag-icons and Lucide.
