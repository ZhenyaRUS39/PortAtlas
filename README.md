# Port Atlas 2024

[**Скачать для Windows x64 · Download for Windows x64**](https://github.com/ZhenyaRUS39/PortAtlas/releases/latest/download/PortAtlas-2024-Windows-x64.zip)

Port Atlas помогает найти сведения о порте на карте и сразу открыть нужный документ. Программа работает локально с вашей копией **World Ports Info 2024**. Документы и индекс архива в дистрибутив не входят.

## Скриншоты · Screenshots

[![Карта портов мира · World port map](docs/screenshots/world.png)](docs/screenshots/world.png)

| Порт · Port details | Просмотр PDF · PDF viewer | Галерея · Gallery |
| :---: | :---: | :---: |
| [![Роттердам на карте · Rotterdam on the map](docs/screenshots/region.png)](docs/screenshots/region.png) | [![Пример карточки порта · Sample port document](docs/screenshots/viewer.png)](docs/screenshots/viewer.png) | [![Схемы терминалов · Terminal diagrams](docs/screenshots/gallery.png)](docs/screenshots/gallery.png) |

*PDF и схемы созданы для демонстрации. Нажмите на снимок, чтобы увеличить его.*

*The PDF and diagrams are examples. Click a screenshot to enlarge it.*

### Начало работы

1. Распакуйте скачанный ZIP в отдельную папку. Оставьте три DLL рядом с `PortAtlas.exe`.
2. Запустите `PortAtlas.exe` и укажите корневую папку архива, в которой находятся страны и разделы справочников.
3. Нажмите **Подключить и пересканировать**. При первом подключении программа читает карточки портов и сверяет координаты с местной таблицей UN/LOCODE, если она есть. Это может занять несколько минут.
4. Выберите порт на карте или нажмите **Ctrl+K** для поиска по названию, имени файла или коду порта. Переключатель **RU / EN** меняет язык интерфейса.

**Карта** открывает карточку порта или папку с материалами. **Папки** совмещают дерево каталога с просмотрщиком. **Галерея** показывает изображения выбранной папки и её подразделов. Нажмите на анимированный GIF для однократного воспроизведения. Для отключения эффекта рассыпающихся частиц используйте настройки анимации Windows.

При повторном запуске программа загружает сохранённый индекс. Смена папки запускает сканирование автоматически. Кнопка **Пересканировать** обновляет текущую папку вручную.

Карта предназначена только для поиска документов. Использовать её для судовождения нельзя.

## English

Port Atlas is an offline Windows viewer for a local **World Ports Info 2024** folder. Supply your own archive. The release contains the viewer and its dependencies, with no documents or prebuilt inventory.

1. Extract the entire ZIP. Run `PortAtlas.exe` with the three bundled DLLs beside it.
2. Choose the root folder containing the country directories and reference sections. Click **Connect and rescan**. Indexing thousands of port cards can take several minutes.
3. Use **Map** to open a location, **Folders** to browse documents, or **Gallery** to view images. **Ctrl+K** searches names and port codes. Click an animated GIF to play it once.
4. Choose **RU / EN** to switch languages. The interface follows the Windows reduced motion setting.

The saved index loads on startup. Changing the archive folder starts a scan automatically. Select **Rescan** to refresh the current folder.

### Index and privacy

- The program reads files locally. The index and WebView2 profile are stored under `%LOCALAPPDATA%\PortAtlas2024-Public`. Archive files remain in place.
- Map positions come from the first page of supported Details PDFs up to 8 MB. When rescanning the same folder, unchanged paths and file sizes reuse cached coordinates. Other documents remain available through the folder tree.
- If available, a local UN/LOCODE CodeList workbook supplies unique country and port name matches for folders without a card. Differences over 150 km between the PDF and workbook are marked for review.
- Use the map for document lookup only. **Do not use it for navigation.**

### Requirements and build

Windows x64 with .NET Framework 4.8 and [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). The release needs no Node.js or Python installation.

To build from source, use PowerShell 7, Node.js 22.13 or later with npm, and Python 3.10 or later. Run the following from the repository root. The download step retrieves the pinned WebView2 SDK from NuGet and checks its hash.

```powershell
npm install --ignore-scripts --omit=optional
./tools/restore-webview.ps1
./build.ps1 -WebView2 "$PWD\.local\webview2"
node --test tools/test-cards.cjs
python tools/verify.py
```

The resulting `PortAtlas-2024-Windows-x64.zip` is in the repository root. No port documents are required to build or verify the package. To run the Windows startup check with an isolated profile, use `./tools/test-startup.ps1 -WebView2 "$PWD\.local\webview2"`.

### Dependencies

The release includes the applicable notices in `Licenses/` for Microsoft WebView2, PDF.js and its bundled components, world-atlas, flag-icons and Lucide.
