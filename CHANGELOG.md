# Changelog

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
