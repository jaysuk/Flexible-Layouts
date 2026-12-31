# Changelog

## 1.17.0 - 2026-12-31

The **replacement Explorer and G-code editor** now do what DWC 3.7.1's own file page and editor do.

### ✨ New

- **In the editor:** a minimap, hover help for commands, parameters, functions, variables and object-model paths, parameter hints while you type, and bracket colouring. Each follows DWC's own editor settings, so the minimap is on unless you switch it off there.
- **In the editor:** a clickable folder path, DWC's font size, word wrap, line number, whitespace and quick-suggestion settings, load and save progress, and dropping a file onto the text to insert or replace it.
- **In the Explorer:** other volumes, job thumbnails, a badge for unsaved files, folder names on tabs, middle-click to close, drag to reorder tabs, and dragging files onto a folder tab to move them.

### 🐛 Fixed

- **Clicking a macro or print file** now asks before running or starting it instead of opening the editor.
- **Run macro** and **Simulate** in the right-click menu did nothing.
- **Saving `config.g`** (or `board.txt` on non-Duet boards) now offers to reset the board.
- **Firmware files** uploaded from the Explorer now go through DWC's install steps.
- **Open tabs** now follow renames, moves and deletes.

## 1.16.0 - 2026-12-31

**Command buttons** can repeat while held, and the **Macros widget** gets options for touchscreens.

### ✨ New

- **Hold to repeat** (off by default). A Command button can send its G-code 1, 2 or 3 times a second while held. Repeating starts after half a second, waits for each reply, and stops on release, slide-off, print lock, disconnect or an error. Not offered for buttons that ask for confirmation.
- **Bigger macro buttons.** The Macros widget has Row height and Text size settings.
- **Hide .bak files** in the Macros widget.
- **Running macros show a spinner** and cannot be started again until they finish.

## 1.15.0 - 2026-12-28

The **Macros widget** can now browse sub-folders and ask before it runs a macro.

### ✨ New

- **Sub-folders in the Macros widget.** They show as buttons ahead of the macros, with an up arrow and the current path once you are inside one. Existing widgets gain them automatically, including the run-only macro buttons restricted users see.
- **Confirm before running** (off by default). A new switch in the Macros widget properties: a tap shows the macro path with OK and Cancel before anything is sent.

### 🐛 Fixed

- **Macros with an apostrophe in their name** (such as `Bob's preheat`) are now run correctly from the Macros widget.

## 1.14.1 - 2026-12-08

This release adds **support for RepRapFirmware / DuetWebControl 3.7.1**, **autocomplete for variables and globals** in the G-code editor, a **global font override** and an optional **upload menu**. It still works with 3.7.0 and 3.7.1-rc.1.

### ✨ New

- **Autocomplete while you write.** The new G-code editor suggests your declared `var`s, globals (from the file and from the connected machine), `param.`, object-model paths, functions and keywords. Commands and parameters your firmware does not have are not offered.
- **Global font override.** Theme & colours has an interface font and a code font (editor, console, read-outs). DWC's own Monaco editor and the charts do not follow them.
- **Upload menu** (off by default, per device). The upload button can offer destinations: start a job, G-code files, macros, filaments, or a system/firmware update. Starting a job and installing an update are refused while a job is running.
- **RRF 3.7.1 in the firmware-change report.** It flags the two changes your files can see: assigning an object-model array such as `move.axes` to a variable is now an error, and `move.motionSystems[].userPosition` reports a different value.

### 🐛 Fixed

- **Parameter suggestions** no longer draw a second box over the list, and the highlighted entry is clearly marked.
- **F4 search** now finds the machine's global variables.
- **Firmware files** must match a board's file name as a whole, as DWC 3.7.1 does, so a file that only contains the name is no longer picked up.

## 1.13.0 - 2026-11-30

This release makes **user access levels actually lock things down**, adds a **button-pad jog layout** and a **second Y axis on the chart**, and gets Flexible Layouts ready for **RepRapFirmware / DuetWebControl 3.7.1** (feed hold) while staying fully compatible with 3.7.0.

### ✨ New

- **Button-pad jog layout.** The jog widget has a new "Button pad" layout: an XY cross with home buttons, a Z column and one step selector (0.1 to 100 mm). Right-click a step to edit it. Existing jog widgets keep their rings.
- **Chart with two Y axes.** A chart series can use a right-hand axis with its own min/max and title, so heater power can sit over temperature. Charts also draw dotted vertical lines at the time labels now, like DWC's own temperature panel.
- **Clearer surfacing warnings.** The Run button says why it is disabled, and the panel now warns about an area larger than the machine travel, heavy passes, a wide stepover, low clearance, a spindle that is not running, unhomed axes and very large programs. The confirmation dialog lists what the run assumes.
- **Feed hold (RRF/DWC 3.7.1).** The new "held" machine status is treated as printing everywhere that matters: print lock, busy checks, sound cues and the progress colour. Command buttons that send `M24`, `M25.1` or `M112` stay usable while a hold has frozen DWC's own channel. On 3.7.0 nothing changes.
- **"Let Operator type G-code" setting** in the access settings (off by default).

### ⚠️ Changed

- **Operator and Observer can no longer reach the file explorer, Files, Jobs, Settings or the plugin manager.** Previously an Operator could still open the explorer and edit `config.g`. The pages are now hidden from the navigation and a typed URL asks for the Admin password.
- **Free-form G-code is Admin-only unless allowed.** Typing G-code can do anything the file locks prevent (`M500`, `M30`, `M999`), so the console, the code input and the full console panel now need the new setting for an Operator. The input widget strips quotes and line breaks from typed text without it.
- **Operators get run-only macro and job lists** in place of DWC's file browsers, which also rename, delete and upload. Applying firmware-change fixes, installing plugin updates, restoring a layout backup, the firmware-update widget and the profile switcher also need the matching level now.
- **Maintenance macros are version 12** (indentation only). Existing installs are offered a redeploy.

### 🐛 Fixed

- **Generated macros and scripts use spaces, never tabs.** The maintenance macros, the user-rule macro and the unattended backup script no longer contain tab characters.
- **Jog labels** on a negative move now show the minus sign instead of the plain step size.
- **`M912 P`** is no longer flagged as an unknown parameter in the G-code editor.
- **12864 display emulator** follows the connected firmware's behaviour for file menu entries, so a 3.7.0 board still behaves like 3.7.0.
