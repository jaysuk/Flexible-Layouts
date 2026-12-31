/**
 * Flexible Layouts persisted document model.
 *
 * A single LayoutDocument captures every customisation the user makes: the grid layout of each
 * page, per-panel colours, the global theme, navigation order/visibility and the list of plugin
 * dependencies. It is stored in DWC's settings store (so it round-trips through settings
 * export/import) and can additionally be exported as a standalone `.dwclayout.json` file for
 * sharing. `schemaVersion` gates migrations so older documents keep loading across plugin updates.
 */

/** Bump whenever the shape below changes incompatibly; add a migration in migrateDocument(). */
export const DOCUMENT_SCHEMA_VERSION = 9;

/**
 * A widget is the thing that lives inside a grid cell.
 *
 * - `builtinPanel`  - a stock DWC panel rendered by name
 * - `codeButton`    - a freeform button that sends G/M-code (covers macros via M98)
 * - `value`         - a live read-out of any object-model field (number / label / gauge)
 * - `label`         - static text / heading / image / spacer
 *
 * `pluginPage` (embedding other plugins' pages) lands in a later milestone.
 */
export type Widget =
	| { type: "builtinPanel"; component: string }
	| {
		type: "codeButton";
		/** A brief vibration when pressed, on devices that have one and have haptics on (util/sound.ts). */
		haptic?: boolean;
		/** Keyboard shortcut in canonical form (`Mod+Shift+H`, `F7`) - see model/hotkeys.ts. Runs the same click path. */
		hotkey?: string;
		/** Show the shortcut in the button's corner (view mode). */
		hotkeyBadge?: boolean;
		/** G/M-code for action "gcode" (default). */
		code: string;
		label: string;
		color?: string;
		icon?: string;
		/** Icon size in px. Omitted = scales with the panel's typography (em-relative). */
		iconSize?: number;
		/** Where the icon sits relative to the label. Default "top". */
		iconPosition?: "top" | "left" | "right" | "bottom";
		/** Ask for confirmation before acting (useful for destructive commands). */
		confirm?: boolean;
		/** Ignore repeat presses within this many milliseconds (anti-double-tap). 0/undefined = off. */
		debounceMs?: number;
		/** While held, send `code` again this many times a second (action "gcode" without confirm). 0/undefined = off. */
		repeatPerSec?: number;
		/** What the button does. Defaults to sending `code` as G-code. */
		action?: "gcode" | "http" | "url";
		/** Target URL for action "http" (GET) or "url" (open in new tab). */
		url?: string;
		/**
		 * Optional shape for the button. When present (and kind !== "rect"), the button is rendered
		 * as an inline SVG shape; corners outside the shape are transparent and click-through.
		 * Default kind "rect" keeps existing behaviour (a plain v-btn fills the whole cell).
		 */
		shape?: ButtonShape;
		/** Stroke around the button shape (view mode only). */
		stroke?: { width?: number; color?: string; dash?: string };
		/** Fill opacity override (0–1). Default 1. */
		fillOpacity?: number;
		/** Rotation of the button in degrees (applied to the outer wrapper in view mode). */
		rotation?: number;
		/**
		 * Z-order within the grid (higher = in front). Used in view mode for overlapping shaped buttons.
		 * Values are normalised across the page; bring-to-front / send-to-back sets this.
		 */
		z?: number;
	}
	| {
		type: "value";
		/** Object-model path, e.g. `heat.heaters[0].current` or `move.axes[2].machinePosition`. */
		omPath: string;
		label?: string;
		/** Where the label sits relative to the value/gauge. Unset = "bottom" (today's layout);
		 *  not used by display === "label", which already places its label inline to the left. */
		labelPosition?: "top" | "bottom" | "left" | "right";
		display: "number" | "label" | "gauge";
		unit?: string;
		precision?: number;
		/** Gauge bounds (display === "gauge"). */
		min?: number;
		max?: number;
		color?: string;
		/** Numeric transform applied before display: value * scale + offset. */
		scale?: number;
		offset?: number;
		/**
		 * Arithmetic display transform with `x` as the live value, e.g. "x / 60" or "(x - 32) * 5 / 9".
		 * Applied after scale/offset. Safe mini-parser (+ - * / parentheses only) - see util/mathExpr.
		 */
		expression?: string;
		/**
		 * The value (after scale/offset/expression) is a length in millimetres: show it in inches when DWC's
		 * display units are imperial (unit text becomes "in", precision gains two places). Gauge min/max stay in mm.
		 */
		lengthMm?: boolean;
		/** Render booleans / 0-1 as text. */
		boolOn?: string;
		boolOff?: string;
		/** Exact value -> text mapping (e.g. status codes). Checked before numeric formatting. */
		map?: Array<{ value: string; text: string }>;
	}
	| {
		type: "label";
		variant: "text" | "heading" | "image" | "spacer";
		/** Text content, or image URL when variant === "image" && imageSource !== "sd". */
		content?: string;
		align?: "start" | "center" | "end";
		color?: string;
		/** variant === "image" only. Unset/"url" = today's behaviour (content is used as an <img> src
		 *  directly); "sd" loads imagePath from the machine's SD card (same imageSource convention as
		 *  PageLayout.background, see below), fetched and shown as an object URL. */
		imageSource?: "url" | "sd";
		imagePath?: string;
	}
	| {
		/** A reusable custom panel: a titled container holding its own mini-grid of widgets. */
		type: "group";
		title?: string;
		items: Array<GridItemModel>;
		cols?: number;
		rowHeight?: number;
		/**
		 * Layout mode for the group's children.
		 * - `"grid"` (default / undefined) — the existing integer-cell FlexGrid, unchanged.
		 * - `"free"` — children are positioned by float % values of the group box
		 *   (x/y/w/h in 0–100, rotation in degrees, z for draw order).  Set only by the
		 *   free-position presets; never set on old groups, so back-compat is guaranteed.
		 */
		layoutMode?: "grid" | "free";
		/** The header gets a fold/unfold chevron. Whether it is folded is per-device state, never saved here. */
		collapsible?: boolean;
	}
	| {
		/**
		 * A container with several tabs, each holding its own mini-grid of widgets. A NEW type rather than an overload
		 * of `group`: group export/import and `.dwcpanel.json` rely on `group.items` being one list. An older Flexible
		 * Layouts renders the "unsupported widget" placeholder for it. Which tab is showing is per-device state.
		 */
		type: "tabs";
		title?: string;
		tabs: Array<TabDef>;
		cols?: number;
		rowHeight?: number;
		/** Where the tab bar sits. Default "top". */
		tabPosition?: "top" | "bottom" | "left";
		/** The header gets a fold/unfold chevron (per-device state, never saved here). */
		collapsible?: boolean;
	}
	| {
		/** Embed a page or tab registered by another DWC plugin. */
		type: "pluginPage";
		/** `page` resolves a route by `path`; `settingTab`/`jobTab` resolve a component by `tabKey`. */
		source?: "page" | "settingTab" | "jobTab";
		path?: string;
		tabKey?: string;
		/** Best-effort owning plugin id, recorded for dependency capture on export. */
		pluginId?: string;
		label?: string;
	}
	| {
		/**
		 * Embed a component a plugin published via DWC's `registerEmbeddableComponent` (3.7.0-alpha.7+).
		 * Resolved at render time from `useUiStore().embeddableComponents` by {@link id}; when the
		 * providing plugin isn't loaded the widget shows a "needs plugin" placeholder instead.
		 */
		type: "embeddable";
		/** Stable, namespaced id from registerEmbeddableComponent, e.g. "MyPlugin.PowerPanel". */
		id: string;
		/** Owning plugin id — recorded for dependency capture and the missing-plugin hint. */
		pluginId?: string;
		/** Cached caption/icon so the tile still reads sensibly when the plugin isn't loaded. */
		label?: string;
		icon?: string;
		/**
		 * Per-instance config for plugins that publish a config schema via dwc-plugin-runtime's
		 * widget-config framework. Edited in the properties dialog and passed to the component as its
		 * `config` prop; defaults are applied from the schema. Absent for plugins that ship no schema.
		 */
		config?: Record<string, unknown>;
	}
	| {
		/** Embed an external web page / local web service in an iframe. */
		type: "web";
		url?: string;
	}
	| {
		/** Live line chart sampling one or more object-model values over time. */
		type: "chart";
		title?: string;
		/** `axis`: which vertical scale the series is drawn against - `left` (default) or `right`, a second scale with its own bounds, so
		 *  a heater's power (0-100 %) can overlay its temperature (0-250 °C). The right axis only exists while a series uses it. */
		series: Array<{ omPath: string; label?: string; color?: string; axis?: "left" | "right" }>;
		/** How much history to keep on screen (seconds). */
		windowSeconds?: number;
		/** Sampling interval (ms). */
		intervalMs?: number;
		/** Y-axis bounds. Leave undefined for auto-scaling. */
		min?: number;
		max?: number;
		/** The same for the right axis (series with `axis: "right"`). */
		rightMin?: number;
		rightMax?: number;
		/** Axis titles. */
		xLabel?: string;
		yLabel?: string;
		rightLabel?: string;
	}
	| {
		/**
		 * 8-arm octopus jog: 4 cardinal + 4 diagonal wedge-sector rings, each ring independently
		 * clickable for its distance. Diagonal arms jog both axes simultaneously. Visually similar
		 * to the standard jog widget but with full 8-direction coverage.
		 */
		type: "octopusJog";
		title?: string;
		xAxis?: string;
		yAxis?: string;
		zAxis?: string;
		xySteps?: Array<number>;
		zSteps?: Array<number>;
		/** Independent jog feedrates per axis (mm/min) - X and Y are separately settable, not one
		 *  shared "XY" value (a diagonal arm jogs both at once, but each still moves at its own rate). */
		xFeedrate?: number;
		yFeedrate?: number;
		zFeedrate?: number;
		invertX?: boolean;
		invertY?: boolean;
		invertZ?: boolean;
		showZ?: boolean;
		showHome?: boolean;
		showFeedrate?: boolean;
		showMotorsOff?: boolean;
		/** Show diagonal (dual-axis) arms. Default true. */
		showDiagonals?: boolean;
		/** Show the Pronterface-style distance bullet legend. Default true. */
		showDistanceBullets?: boolean;
		/** Show a live X/Y/Z DRO header (machine position from object model). Default false. */
		showDro?: boolean;
		color?: string;
	}
	| {
		/** Pronterface-style movement/jog control: concentric step rings for two planar axes plus a
		 *  vertical bar for a third. Step amounts are right-click editable at runtime. */
		type: "jog";
		/** Header shown above the control; empty/omitted hides the header. */
		title?: string;
		/** Axis letters mapped to each control (RRF axis letters, e.g. X/Y/Z/U/V/A). */
		xAxis?: string;
		yAxis?: string;
		zAxis?: string;
		/** Step rings, outer → inner. Right-click a ring to change its value. */
		xySteps?: Array<number>;
		zSteps?: Array<number>;
		/** Jog feedrates (mm/min) - X and Y are independently settable, not one shared "XY" value. */
		xFeedrate?: number;
		yFeedrate?: number;
		zFeedrate?: number;
		/** Flip the travel direction of an axis (e.g. bed-moves-down printers). */
		invertX?: boolean;
		invertY?: boolean;
		invertZ?: boolean;
		/** Show the vertical (Z) bar. */
		showZ?: boolean;
		/** Show home buttons (home-all in the hub, home-Z under the bar). */
		showHome?: boolean;
		/** Show the inline editable feedrate row. */
		showFeedrate?: boolean;
		/** Show a "motors off" (M18) button. */
		showMotorsOff?: boolean;
		/**
		 * `rings` (default, and what a widget saved before this existed is): concentric step rings plus a Z bar.
		 * `pad`: a compact button pad - an XY cross and a Z column of arrows, home buttons (all / X / Y, and the centres of the crosses) and ONE
		 * step selector under it that sets the distance of every arrow.
		 */
		layout?: "rings" | "pad";
		/** The distances the pad's selector offers, mm. Default 0.1, 1, 10, 25, 50, 100. */
		padSteps?: Array<number>;
		/** Theme colour for the control. */
		color?: string;
	}
	| {
		type: "input";
		label?: string;
		/** `command` substitutes the entered value into a G-code template; `global` sets an RRF global var. */
		mode: "command" | "global";
		/** Command template for mode === "command"; `{value}` is replaced with the entered value. */
		commandTemplate?: string;
		/** Global variable name (without the `global.` prefix) for mode === "global". */
		globalName?: string;
		inputKind: "number" | "text";
		color?: string;
		default?: string | number;
		/** Transform the entered value before it's sent (see {@link InputModifier}). */
		modifier?: InputModifier;
	}
	| {
		/** NeoPixel / DotStar LED-strip control (RRF M150). */
		type: "neopixel";
		title?: string;
		/** Which strip to drive: "auto" = first detected, or a fixed `move.ledStrips` index. */
		stripMode?: "auto" | "fixed" | "choose";
		stripIndex?: number;
		/** LED count (not in the object model, so configured here). */
		ledCount?: number;
		/** Show the editable LED-count field. */
		showCount?: boolean;
		/** Show the per-LED pip grid (paint individual LEDs). */
		showPerLed?: boolean;
		/** Theme colour for the action buttons. */
		color?: string;
	}
	| {
		/** View/edit RRF `global.*` variables. */
		type: "globals";
		title?: string;
		/** `all` lists every global; `list` shows only `names`. */
		mode?: "all" | "list";
		names?: Array<string>;
		/** Show the filter box (only meaningful in `all` mode). */
		showSearch?: boolean;
		/** Allow editing values inline (otherwise read-only). */
		allowEdit?: boolean;
		/** Colours the read-only value display (allowEdit: false only - an editable field's typed text
		 *  isn't a "reading" in the same sense). */
		color?: string;
	}
	| {
		/** Slider that sends a command template ({value}) and optionally tracks a live OM value. */
		type: "slider";
		label?: string;
		/** Optional OM path for the live position (slider = value * scale + offset). */
		omPath?: string;
		scale?: number;
		offset?: number;
		min?: number;
		max?: number;
		step?: number;
		unit?: string;
		/** Decimal places for the value read-out (default: 0 when the step is whole, else 2). */
		precision?: number;
		/** Command template; `{value}` is replaced with the slider value. */
		command?: string;
		/** Send continuously while dragging, vs only on release (default). */
		live?: boolean;
		color?: string;
	}
	| {
		/** Stateful on/off control bound to an OM value, sending separate on/off commands. */
		type: "toggle";
		label?: string;
		/** A brief vibration when flipped, on devices that have one and have haptics on (util/sound.ts). */
		haptic?: boolean;
		/** Keyboard shortcut in canonical form - toggles the switch (see model/hotkeys.ts). */
		hotkey?: string;
		/** Show the shortcut in the widget's corner (view mode). */
		hotkeyBadge?: boolean;
		/** OM path whose truthiness drives the on/off state. */
		omPath?: string;
		onCommand?: string;
		offCommand?: string;
		/** Render as a switch (default) or a pressable button. */
		variant?: "switch" | "button";
		/** Colour while on. */
		color?: string;
		/** Colour while off (switch variant only - a button's "off" look is its plain tonal state,
		 *  matching every other command button rather than introducing a second accent colour). */
		offColor?: string;
		/** Switch variant only: which side of the switch the label sits on. Default left. */
		labelPosition?: "left" | "right";
		/** Button variant only: icon/label layout, matching codeButton's own iconPosition. */
		iconPosition?: "top" | "left" | "right" | "bottom";
	}
	| {
		/** +/- adjuster that sends a command template ({value}); absolute or relative. */
		type: "stepper";
		label?: string;
		/** `absolute` sends the new total; `relative` sends ±step each press. */
		mode?: "absolute" | "relative";
		/** Optional OM path for the live value / absolute base. */
		omPath?: string;
		step?: number;
		min?: number;
		max?: number;
		/** Decimal places for display and the sent value. */
		precision?: number;
		unit?: string;
		/** Command template; `{value}` is replaced. */
		command?: string;
		color?: string;
		/** MDI icon names, default mdi-plus/mdi-minus. */
		plusIcon?: string;
		minusIcon?: string;
		/** Show the live omPath value between the two buttons. Default true - this has always been
		 *  rendered unconditionally; the setting exists so it can be turned off, not so it has to be
		 *  turned on. */
		showValue?: boolean;
	}
	| {
		/** Horizontal progress bar for an OM fraction. */
		type: "progress";
		label?: string;
		omPath?: string;
		/** If set, fraction = value / valueAt(maxPath); otherwise (value-min)/(max-min). */
		maxPath?: string;
		min?: number;
		max?: number;
		scale?: number;
		showValue?: boolean;
		/** Decimal places for the percentage read-out (default 0). */
		precision?: number;
		color?: string;
	}
	| {
		/** Coloured status dot + label: first matching rule wins. */
		type: "status";
		label?: string;
		omPath?: string;
		states?: Array<{ operator: ConditionOperator; value?: string | number; color?: string; label?: string; icon?: string }>;
		defaultColor?: string;
		defaultLabel?: string;
		defaultIcon?: string;
	}
	| {
		/** Banner shown only while an OM condition holds. */
		type: "alert";
		omPath?: string;
		operator?: ConditionOperator;
		value?: string | number;
		severity?: "info" | "success" | "warning" | "error";
		message?: string;
		icon?: string;
		/** Play this cue when the alert appears (util/sound.ts). */
		sound?: string;
		/** Repeat the cue every N seconds while the alert stays up (>= 5, capped). Unset = once. */
		soundRepeat?: number;
	}
	| {
		/** Webcam / snapshot image with optional periodic refresh. */
		type: "webcam";
		url?: string;
		/** 0 = treat as a live stream (no cache-bust); >0 = snapshot refreshed every N ms. */
		refreshMs?: number;
		fit?: "contain" | "cover";
		fullscreen?: boolean;
	}
	| {
		/** Combined nozzle/tool alignment: webcam + crosshair overlay + tool buttons + X/Y offset capture. */
		type: "toolAlign";
		label?: string;
		/** Camera URL (MJPEG stream or snapshot), as for the webcam widget. */
		url?: string;
		/** 0 = live stream; >0 = snapshot refreshed every N ms. */
		refreshMs?: number;
		fit?: "contain" | "cover";
		/** Overlay drawn over the feed to aim at. */
		overlay?: "crosshair" | "target" | "none";
		overlayColor?: string;
		/** Crosshair centre as a percentage of the camera box (default 50/50). */
		overlayX?: number;
		overlayY?: number;
		/** Base ring diameter (px) for the "target" overlay. */
		overlaySize?: number;
		/** Tool number used as the datum; others are offset relative to it. */
		referenceTool?: number;
		/** Default fine-jog step (mm) and feed rate (mm/min) for the nudge buttons. */
		jogStep?: number;
		jogFeed?: number;
		/** Flip the sign of computed offsets if a machine's convention comes out mirrored. */
		invertOffsets?: boolean;
		/** Also calibrate the Z tool offset (jog/probe onto a switch + capture machine Z). */
		enableZ?: boolean;
		/** Optional G-code that drives the current tool down onto a Z switch / tool-setter to measure Z. */
		zProbeCommand?: string;
		/** Saved machine-coordinate camera position; "Go to camera" travels here. */
		cameraX?: number;
		cameraY?: number;
		cameraZ?: number;
		/** Use machine coordinates (G53) for the go-to-camera move, so the active tool's (mid-calibration)
		 *  offset can't shift where it lands. Default true. */
		useG53?: boolean;
		/** Travel feed (mm/min) for the go-to-camera move, and an optional safe Z to lift to first. */
		travelFeed?: number;
		safeZ?: number;
		/** Optional G-code run by the Start / Finish buttons (e.g. home, park, dock-clean). */
		startCommand?: string;
		finishCommand?: string;
		/** Optional G-code to persist offsets (e.g. M500); shown as a Save button and appended to Apply all. */
		saveCommand?: string;
		color?: string;
		/** Camera column width (px), set by dragging the divider between it and the controls column.
		 *  Unset = the original fixed 40% (clamped 110-320px) default. */
		camWidth?: number;
	}
	| {
		/** Button grid built from the files in a macros folder; sub-folders can be browsed into. */
		type: "macros";
		folder?: string;
		columns?: number;
		color?: string;
		/** Ask before running a macro. Off unless set. */
		confirm?: boolean;
		/** Minimum button height in px, for touchscreens. Unset = the normal small button. */
		rowHeight?: number;
		/** Button text size in px. Unset = the normal size. */
		textSize?: number;
		/** Leave out files ending in .bak. */
		hideBak?: boolean;
	}
	| {
		/** Shows the reply log; optionally a command box too (default on) - showInput:false is what
		 *  used to be the separate `consoleOutput` type, retired since it was a strict subset of this. */
		type: "console";
		placeholder?: string;
		showInput?: boolean;
		/** Tints the reply title text and normal (non-error/warning) message text. */
		color?: string;
	}
	| {
		/** Console input half (split from `console`): bare G-code entry box. */
		type: "consoleInput";
		placeholder?: string;
	}
	| {
		/** Compact heater tile: live readout + target presets / off (template-driven). */
		type: "heater";
		label?: string;
		/** OM base for the heater, e.g. `heat.heaters[0]`. */
		omPath?: string;
		/** Command template ({value}) to set the target. */
		setCommand?: string;
		/** Command to switch the heater off. */
		offCommand?: string;
		presets?: Array<number>;
		/** Decimal places for the live temperature read-out (default 1). */
		precision?: number;
		color?: string;
	}
	| {
		/** Clock / uptime / print-time readout. */
		type: "clock";
		label?: string;
		/** Where the label sits relative to the value. Unset = "top" (today's layout). */
		labelPosition?: "top" | "bottom" | "left" | "right";
		mode?: "time" | "uptime" | "printTime" | "timeLeft";
		/** 12- or 24-hour for mode "time". */
		format?: "24" | "12";
	}
	| {
		/** Thumbnail preview of the currently running job (from the slicer-embedded image). */
		type: "thumbnail";
		title?: string;
		/** How the image fits its cell. */
		fit?: "contain" | "cover";
		/** "job" = the running job's thumbnail (default); "file" = the thumbnail of a specific file. */
		source?: "job" | "file";
		/** File path for source === "file", e.g. `0:/gcodes/benchy.gcode`. */
		path?: string;
	}
	| {
		/** Compact label → value table for several OM paths. */
		type: "table";
		title?: string;
		rows?: Array<{ label?: string; omPath: string; unit?: string; precision?: number }>;
	}
	| {
		/**
		 * Firmware update: browse Duet3D/RepRapFirmware releases or gloomyandy's STM32/RP2040 fork,
		 * find the file this connected board actually asked for (boards[].firmwareFileName), and hand
		 * it to DWC's own upload/M997 pipeline (composables/useFirmwareInstall.ts) - never
		 * reimplemented here. Duet3D's release ASSET BYTES can't be fetched directly by browser JS
		 * (GitHub's release-asset CDN sends no CORS headers, confirmed live) so that source opens a
		 * normal download and asks the operator to hand the file back in; gloomyandy's fork serves
		 * from raw.githubusercontent.com, which is fully CORS-permissive, so that one is one-click.
		 */
		type: "firmwareUpdate";
		label?: string;
		color?: string;
		/** Last source the operator picked in the browse dropdown (auto-detected default if unset). */
		sourceId?: "duet3d" | "gloomyandy36" | "gloomyandy37";
		/** Whether to offer prereleases/betas alongside stable releases (persisted "channel" choice). */
		includePrereleases?: boolean;
	}
	| {
		/**
		 * Lightweight top-down 2D toolpath view of a parsed G-code file (see model/gcode/parse.ts) - not
		 * a DWC-viewer replacement, an interaction aid (click a vertex to see its coordinates). Shows
		 * the live cut/uncut boundary from job.filePosition.
		 */
		type: "toolpath";
		label?: string;
		color?: string;
		defaultFile?: string;
	}
	| {
		/**
		 * Advisory pre-job checks (axes homed, envelope fit, work origin, tools/spindle/feed known,
		 * rapids below Z0, estimated run time) run against a G-code file - see
		 * model/gcode/preflight.ts. Never blocks a job; only reports. Also hosts the shared tool
		 * table (model/toolTable.ts) editor, since this is where "unknown tool" gets fixed.
		 */
		type: "preflight";
		label?: string;
		color?: string;
		/** Default file path shown in the path field, e.g. "0:/gcodes/part.gcode". */
		defaultFile?: string;
		/** Rapid traverse rate (mm/min), used only for the run-time estimate. */
		rapidRate?: number;
	}
	| {
		/**
		 * Full 9-system work-coordinate table (G54-G59.3 side by side) - unlike the compact `wcs`
		 * widget, which only ever shows the active system. Per-system nicknames are FL's own
		 * bookkeeping (edited via Properties, index 0 = G54 ... 8 = G59.3): nothing on the controller
		 * stores a name for a WCS, and nothing else may depend on them existing.
		 */
		type: "wcsTable";
		label?: string;
		color?: string;
		/** Axis letters shown/offered (default X, Y, Z). */
		axes?: Array<string>;
		precision?: number;
		names?: Array<string>;
		/** Show the copy-offsets-between-systems row (default true). */
		showCopy?: boolean;
		/** Show the G68/G69 coordinate-rotation section (default true). */
		showRotation?: boolean;
	}
	| {
		/** Extrude / retract control. */
		type: "extruder";
		label?: string;
		amounts?: Array<number>;
		/** How the speed is set: "length" = feed-rate (mm/min, default); "flow" = volumetric (mm³/s). */
		mode?: "length" | "flow";
		/** Feed-rate (mm/min) used in length mode. Always stored in mm/min regardless of feedUnit -
		 *  that's what G1's F parameter takes; feedUnit only controls how it's displayed/entered. */
		feedrate?: number;
		/** Display/entry unit for feedrate in the widget itself (toggled by clicking the unit label);
		 *  "mmMin" (default) shows the raw value, "mmS" shows/accepts it divided/multiplied by 60. */
		feedUnit?: "mmMin" | "mmS";
		/** Target volumetric flow rate (mm³/s) used in flow mode. */
		flowRate?: number;
		/** Filament diameter (mm) for the flow→feed-rate conversion; falls back to the object model then 1.75. */
		filamentDiameter?: number;
		/** Tool to select first (T<n>); null = current tool. */
		tool?: number | null;
		color?: string;
	}
	| {
		/** Work coordinate system (CNC): select G54–G59.3, show machine+work position, zero/go-to axes. */
		type: "wcs";
		label?: string;
		/** Axis letters shown / offered for zeroing. */
		axes?: Array<string>;
		color?: string;
		/** Show machine position alongside the work position (default true). */
		showMachine?: boolean;
		/** Show the "go to work XY zero" button (default true). */
		goto?: boolean;
		/** Decimal places for positions (default 2). */
		precision?: number;
	}
	| {
		/** Touch-probe (CNC): each operation runs a configurable command/macro template. */
		type: "probe";
		label?: string;
		color?: string;
		/** Default endmill / probe diameter (mm). */
		diameter?: number;
		/** Last-used corner selection (for the corner/centre ops), remembered between sessions. */
		corner?: "FL" | "FR" | "BL" | "BR";
		/** Confirm before probing (default true). */
		confirm?: boolean;
		/** Which operations to offer. */
		ops?: Array<"z" | "x" | "y" | "corner" | "centre">;
		/** Per-op command templates. Placeholders: {dia} endmill diameter, {corner} selected corner. */
		zCmd?: string;
		xCmd?: string;
		yCmd?: string;
		cornerCmd?: string;
		centreCmd?: string;
	}
	| {
		/**
		 * Bed height-map: view a probed mesh as a grid, re-probe or manually nudge a single cell, and
		 * write the patched map back without re-running the whole mesh. No motion is hardcoded here -
		 * `probeCmd` is a user-owned macro/command template, same philosophy as the touch-probe widget.
		 */
		type: "bedMesh";
		label?: string;
		color?: string;
		/** Confirm before re-probing a cell (default true). */
		confirm?: boolean;
		/** Command/macro template for probing one cell. Placeholders: {x}/{y}. */
		probeCmd?: string;
		/** Which object-model probe (sensors.probes[n]) to read triggerHeight from. */
		probeIndex?: number;
		/** Height-map filename under 0:/sys (default heightmap.csv). */
		fileName?: string;
	}
	| {
		/** Bed tramming: runs a user-owned command/macro (default G32) and reports the resulting
		 *  calibration/mesh-compensation deviation from the object model - not fire-and-forget. */
		type: "bedTram";
		label?: string;
		color?: string;
		/** Confirm before running (default true). */
		confirm?: boolean;
		/** Command/macro template, e.g. G32 or a corner-probing macro. */
		command?: string;
	}
	| {
		/**
		 * XYZ corner touch-probe (CNC): probes a rectangular touch plate at a chosen corner and sets
		 * the WCS origin, compensating for endmill radius and plate thickness. Adapted from
		 * FelixHauser/Duet-XYZ-Probe's algorithm; deploys 4 macros to `macroFolder` on first use.
		 */
		type: "xyzProbe";
		label?: string;
		color?: string;
		/** Confirm before probing (default true). */
		confirm?: boolean;
		/** Default endmill diameter (mm). */
		endmillDiameter?: number;
		/** Plate footprint along its own labelled X/Y sides (mm). */
		plateWidth?: number;
		plateHeight?: number;
		plateThickness?: number;
		/** Distance from the jogged start position to the plate's near edge (mm). */
		xOffset?: number;
		yOffset?: number;
		feedrate?: number;
		/** How far past the plate's assumed edge each probe searches before giving up (mm). */
		searchMargin?: number;
		/** Which corner of the plate the operator last selected. */
		corner?: "FL" | "FR" | "BL" | "BR";
		/** Which object-model probe (sensors.probes[n]) to read the live trigger reading from. */
		probeIndex?: number;
		/** SD folder the 4 macros deploy to (default 0:/macros/XyzProbe). */
		macroFolder?: string;
	}
	| {
		/**
		 * Facing/surfacing wizard (CNC): generates a raster toolpath that skims a flat area down to a
		 * target depth (spoilboard/stock flattening), uploads it to the SD card and starts it as a job.
		 * The area is relative to the current work origin - the operator jogs to a corner and zeroes XY
		 * there first. Fields below are the starting defaults shown in the widget; they're edited inline
		 * per run (like Probe's diameter/corner), not re-opened via Properties each time.
		 */
		type: "surfacing";
		label?: string;
		color?: string;
		width?: number;
		height?: number;
		toolDiameter?: number;
		stepoverPercent?: number;
		depthPerPass?: number;
		totalDepth?: number;
		clearance?: number;
		feed?: number;
		direction?: "x" | "y";
		/** Spindle RPM to start/stop around the job. 0 = leave spindle control to the operator. */
		spindleRpm?: number;
		/** Confirm before uploading + starting the job (default true). */
		confirm?: boolean;
	}
	| {
		/**
		 * Probe routines (CNC): tool-length probing against a fixed setter, edge-skew measurement
		 * (two touches on one edge, tip-radius-cancelling), bore/boss centre-find, and single-axis
		 * edge probing. All use G38.2 + G10, consistent with xyzProbe - see model/probing/routines.ts.
		 * Each routine needs a probe assigned to its role (model/probing/roles.ts) or it stays
		 * disabled - a role with no probe assigned never silently borrows another one.
		 */
		type: "probeRoutines";
		label?: string;
		color?: string;
		/** Fast search feed (mm/min) for the first touch of each probe. */
		feedFast?: number;
		/** Slow, more repeatable feed (mm/min) for the confirm touch after backing off. */
		feedSlow?: number;
		/** How far the fast search travels before giving up (mm). */
		searchDistance?: number;
		/** How far to back off after the fast touch before the slow confirm touch (mm). */
		backoff?: number;
	}
	| {
		/**
		 * Read-only machine health panel: VIN/12V/MCU-temp per board (each shown with the
		 * min-max the board itself has observed, as context - not coloured against it), free RAM,
		 * uptime, network interface state and live probe readings, plus a button that runs M122 for
		 * full diagnostics. No thresholds are invented here; the only asserted state shown in colour
		 * is one the firmware itself reports (state.status === "halted").
		 */
		type: "machineHealth";
		title?: string;
		showPower?: boolean;
		showRam?: boolean;
		showUptime?: boolean;
		showNetwork?: boolean;
		showProbes?: boolean;
	}
	| {
		/**
		 * At-a-glance summary of Flexible Layouts' machine maintenance tracking (spindle-on hours,
		 * accumulated entirely on the controller via a daemon.g macro - see model/maintenance/) plus a
		 * shortcut into the full Maintenance page (the log, setup wizard). Read-only - logging an
		 * entry or running setup only happens on that page.
		 */
		type: "maintenanceWidget";
		label?: string;
		color?: string;
	}
	| {
		/** Tool selector: a button per configured tool. */
		type: "toolSelect";
		label?: string;
		color?: string;
	}
	| {
		/** Single-fan slider + RPM read-out. */
		type: "fan";
		label?: string;
		fanIndex?: number;
		/** Decimal places for the % read-out (default 0). */
		precision?: number;
		color?: string;
	}
	| {
		/** File picker: a button per file in a folder; starts it. */
		type: "files";
		folder?: string;
		columns?: number;
		/** Command template; `{path}` is replaced. */
		startCommand?: string;
		/** Show slicer thumbnails for gcode files (fetched on demand). Default true. */
		thumbnails?: boolean;
		color?: string;
	}
	| {
		/** Several radial gauges in one tile. */
		type: "gaugeCluster";
		title?: string;
		/** Decimal places for every gauge's value (default 0). */
		precision?: number;
		/** Where each gauge's label sits relative to it. Unset = "bottom" (today's layout). */
		labelPosition?: "top" | "bottom" | "left" | "right";
		/** Unset = "circular" (today's only style). */
		variant?: "circular" | "linear";
		gauges?: Array<{ label?: string; omPath: string; min?: number; max?: number; unit?: string; color?: string }>;
	}
	| {
		/** Grid of status icons (endstops, sensors, flags…), on/off per item. */
		type: "indicators";
		title?: string;
		columns?: number;
		items?: Array<{
			label?: string;
			omPath: string;
			/** Unset = truthy/falsy (item's original behaviour, before comparison operators existed). */
			operator?: ConditionOperator;
			/** Compared against the live value (ignored for truthy/falsy/unset). */
			value?: string | number;
			trueColor?: string;
			falseColor?: string;
			trueIcon?: string;
			falseIcon?: string;
		}>;
	}
	| {
		/** Image with clickable command regions (machine schematic, etc.). */
		type: "hotspot";
		url?: string;
		regions?: Array<{
			x: number; y: number; w: number; h: number; command?: string; label?: string;
			/** Unset/"rect" = today's plain rectangular click region. Any other kind renders the
			 *  region as an inline SVG shape (same ButtonShape used by codeButton) instead, clickable
			 *  only inside the shape itself. */
			shape?: ButtonShape;
		}>;
	}
	| {
		/** Formatted note (minimal Markdown). */
		type: "note";
		content?: string;
		color?: string;
	}
	| {
		/** Poll an HTTP endpoint and display the result. */
		type: "http";
		label?: string;
		url?: string;
		pollMs?: number;
		/** Dotted path to extract from a JSON response (optional). */
		jsonPath?: string;
		prefix?: string;
		suffix?: string;
	}
	| {
		/** Live tail of console messages / replies. */
		type: "eventLog";
		rows?: number;
	}
	| {
		/** Tiny multi-series trend line(s) sampled from the object model. */
		type: "sparkline";
		title?: string;
		series?: Array<{ omPath: string; color?: string }>;
		windowSeconds?: number;
		intervalMs?: number;
		/** Decimal places for the latest-value read-out under each line (default 1). */
		precision?: number;
	}
	| {
		/** Digital read-out of axis positions with homed indicators. */
		type: "dro";
		title?: string;
		/** Axis letters to show; empty = all visible axes. */
		axes?: Array<string>;
		coord?: "work" | "machine";
		precision?: number;
		color?: string;
	}
	| {
		/** Spindle / laser control (M3/M4/M5). */
		type: "spindle";
		label?: string;
		spindleIndex?: number;
		min?: number;
		max?: number;
		/** Decimal places for the RPM read-out and sent value (default 0 = whole RPM). */
		precision?: number;
		color?: string;
	}
	| {
		/** Surfaces the firmware message box (M291) and acknowledges it (M292). */
		type: "messageBox";
		title?: string;
	}
	| {
		/** Switch the active FL layout profile. */
		type: "profileSwitch";
		label?: string;
		variant?: "select" | "buttons";
	}
	| {
		/** Toggle the DWC light/dark theme. */
		type: "themeToggle";
		label?: string;
		variant?: "switch" | "button";
	}
	| {
		/** DWC's own G-code entry box (the shell's top-bar CodeInput), as a placeable/resizable widget. */
		type: "codeInput";
	}
	| {
		/** Enter/leave edit mode - the shell's Edit/Done button, as a placeable/resizable widget. */
		type: "editModeToggle";
	}
	| {
		/** DWC's own file/job upload button, as a placeable/resizable widget. */
		type: "uploadButton";
	}
	| {
		/** The current Access level (Observer/Operator/Admin) - click to log in or lock. */
		type: "accessChip";
		color?: string;
	}
	| {
		/** DWC's own emergency-stop button (M112 then M999), as a placeable/resizable widget. */
		type: "emergencyStop";
	}
	| {
		/**
		 * Per-device screen controls: fullscreen, kiosk mode (no app bar / drawer) and keep-screen-awake. None of it is
		 * stored in the shared layout - see model/screenState.ts. Each control shows unless switched off.
		 */
		type: "fullscreen";
		showFullscreen?: boolean;
		showKiosk?: boolean;
		showKeepAwake?: boolean;
		/** Entering kiosk also goes fullscreen where the browser allows it (default on). */
		kioskFullscreen?: boolean;
		color?: string;
	}
	| {
		/** Live status of every configured filament monitor (`sensors.filamentMonitors`), one row per extruder. */
		type: "filamentMonitor";
		title?: string;
	};

/**
 * Shape descriptor for a codeButton widget.  Only `kind` is required; all other
 * fields are shape-specific parameters.  Default kind = "rect" (backward-compatible:
 * the plain v-btn render path is used when shape is absent or kind === "rect").
 */
export interface ButtonShape {
	kind: "rect" | "rounded" | "pill" | "circle" | "ellipse"
		| "polygon" | "star" | "wedge" | "chevron" | "arrow"
		| "diamond" | "trapezoid" | "polygonPoints" | "path";
	/** Corner radius for "rect" variant (alias for kind="rounded"). */
	rx?: number;
	/** Curvature for "squircle" (0–1). */
	curvature?: number;
	/** Number of sides for "polygon". */
	sides?: number;
	/** Rotation of the shape itself in degrees (for "polygon", "star"). */
	shapeRotation?: number;
	/** Number of points for "star". */
	points?: number;
	/** Inner-to-outer radius ratio for "star". */
	innerRatio?: number;
	/** For "wedge": angle settings in degrees, radii as fractions of half min(w,h). */
	startAngle?: number;
	sweepAngle?: number;
	innerRadius?: number;
	outerRadius?: number;
	/** For "chevron"/"arrow": direction and indent/head params. */
	direction?: "right" | "left" | "up" | "down";
	indent?: number;
	headRatio?: number;
	/** For "trapezoid": top edge width as fraction of total width. */
	topRatio?: number;
	/** For "polygonPoints": list of {x,y} in 0–1 normalised space. */
	customPoints?: Array<{ x: number; y: number }>;
	/** For "path": a literal SVG path `d` string. */
	d?: string;
}

/** Widget type discriminator, handy for palettes and factories. */
export type WidgetType = Widget["type"];

/** Build a sensible default widget of the given type (used when adding from the palette). */
export function createDefaultWidget(type: WidgetType): Widget {
	switch (type) {
		case "codeButton":
			return { type: "codeButton", code: "G28", label: "Home All", icon: "mdi-home", color: "primary" };
		case "value":
			return { type: "value", omPath: "", label: "Value", display: "number", precision: 1 };
		case "label":
			return { type: "label", variant: "heading", content: "Heading", align: "center" };
		case "input":
			return { type: "input", label: "Set value", mode: "command", commandTemplate: "M104 S{value}", inputKind: "number", color: "primary" };
		case "web":
			return { type: "web", url: "" };
		case "chart":
			return {
				type: "chart",
				title: "Chart",
				series: [{ omPath: "heat.heaters[1].current", label: "Tool", color: "primary" }],
				windowSeconds: 120,
				intervalMs: 1000,
			};
		case "octopusJog":
			return {
				type: "octopusJog",
				title: "8-Arm Jog",
				xAxis: "X", yAxis: "Y", zAxis: "Z",
				xySteps: [100, 10, 1, 0.1],
				zSteps: [10, 1, 0.1],
				xFeedrate: 3000, yFeedrate: 3000, zFeedrate: 600,
				showZ: true, showHome: true, showFeedrate: true, showMotorsOff: false,
				showDiagonals: true, showDistanceBullets: true, showDro: false,
				color: "primary",
			};
		case "jog":
			return {
				type: "jog",
				title: "Movement",
				xAxis: "X", yAxis: "Y", zAxis: "Z",
				xySteps: [100, 10, 1, 0.1],
				zSteps: [10, 1, 0.1],
				xFeedrate: 3000, yFeedrate: 3000, zFeedrate: 600,
				showZ: true, showHome: true, showFeedrate: true, showMotorsOff: false,
				color: "primary",
			};
		case "neopixel":
			return {
				type: "neopixel",
				title: "LEDs",
				stripMode: "auto",
				ledCount: 30,
				showCount: true,
				showPerLed: true,
				color: "primary",
			};
		case "globals":
			return {
				type: "globals",
				title: "Globals",
				mode: "all",
				names: [],
				showSearch: true,
				allowEdit: true,
			};
		case "slider":
			return {
				type: "slider",
				label: "Fan",
				omPath: "fans[0].requestedValue",
				scale: 100, offset: 0,
				min: 0, max: 100, step: 1, unit: "%",
				command: "M106 P0 S{value}",
				live: false,
				color: "primary",
			};
		case "toggle":
			return {
				type: "toggle",
				label: "ATX power",
				omPath: "state.atxPower",
				onCommand: "M80",
				offCommand: "M81",
				variant: "switch",
				color: "primary",
			};
		case "stepper":
			return {
				type: "stepper",
				label: "Babystep Z",
				mode: "relative",
				omPath: "move.axes[2].babystep",
				step: 0.05, precision: 3, unit: "mm",
				command: "M290 Z{value}",
				color: "primary",
				showValue: true,
			};
		case "progress":
			return {
				type: "progress",
				label: "Progress",
				omPath: "job.filePosition",
				maxPath: "job.file.size",
				showValue: true,
				color: "primary",
			};
		case "status":
			return {
				type: "status",
				label: "Status",
				omPath: "state.status",
				states: [
					{ operator: "eq", value: "processing", color: "success", label: "Printing", icon: "mdi-printer-3d" },
					{ operator: "eq", value: "paused", color: "warning", label: "Paused", icon: "mdi-pause" },
					{ operator: "eq", value: "idle", color: "info", label: "Idle", icon: "mdi-check" },
					{ operator: "eq", value: "halted", color: "error", label: "Halted", icon: "mdi-alert" },
				],
				defaultColor: "grey",
				defaultLabel: "—",
				defaultIcon: "mdi-help",
			};
		case "alert":
			// No fixed `icon` - Vuetify's own v-alert already picks an icon per `severity` (its `type`
			// prop) when icon is left unset. A fixed default here would permanently defeat that and
			// show the same icon regardless of severity, exactly like themeToggle's old fixed label did.
			return {
				type: "alert",
				omPath: "",
				operator: "truthy",
				severity: "warning",
				message: "Alert",
			};
		case "webcam":
			return { type: "webcam", url: "", refreshMs: 1000, fit: "contain", fullscreen: true };
		case "toolAlign":
			return {
				type: "toolAlign", url: "", refreshMs: 0, fit: "contain",
				overlay: "crosshair", overlayColor: "#39FF14", overlayX: 50, overlayY: 50, overlaySize: 60,
				jogStep: 0.1, jogFeed: 6000,
				enableZ: false, useG53: true, travelFeed: 6000, saveCommand: "M500",
			};
		case "macros":
			// No default folder: baking in the literal "0:/macros" here permanently overrode
			// MacrosWidget's own OM-aware fallback (machineStore.model.directories.macros) for every
			// widget instance, even on a firmware that reports a different macros directory (RRF's
			// M505 lets it be customised) - the widget silently queried the wrong path and showed
			// "empty". Leaving it blank lets that live fallback actually take effect.
			return { type: "macros", folder: "", columns: 2, color: "primary" };
		case "console":
			return { type: "console", placeholder: "Send code…", showInput: true };
		case "consoleInput":
			return { type: "consoleInput", placeholder: "Send code…" };
		case "heater":
			return {
				type: "heater",
				label: "Bed",
				omPath: "heat.heaters[0]",
				setCommand: "M140 S{value}",
				offCommand: "M140 S-273.15",
				presets: [0, 60, 100],
				color: "primary",
			};
		case "clock":
			return { type: "clock", label: "", mode: "time", format: "24" };
		case "thumbnail":
			return { type: "thumbnail", title: "", fit: "contain", source: "job" };
		case "table":
			return {
				type: "table",
				title: "Status",
				rows: [
					{ label: "Bed", omPath: "heat.heaters[0].current", unit: "°C", precision: 1 },
					{ label: "Tool", omPath: "heat.heaters[1].current", unit: "°C", precision: 1 },
				],
			};
		case "extruder":
			// No default label: the chrome title bar already reads "Extruder" (widgets.extruder), and
			// this widget's own internal label used to default to the identical string, rendering the
			// same word twice, stacked directly on top of each other. Leaving it blank matches Fan's/
			// Heater's/Spindle's own defaults, which are deliberately distinct from their chrome titles.
			return { type: "extruder", label: "", amounts: [1, 5, 10, 50], mode: "length", feedrate: 300, flowRate: 5, filamentDiameter: 1.75, tool: null, color: "primary" };
		case "wcs":
			return { type: "wcs", label: "Work offsets", axes: ["X", "Y", "Z"], color: "primary", showMachine: true, goto: true, precision: 2 };
		case "wcsTable":
			return {
				type: "wcsTable", label: "WCS table", color: "primary", axes: ["X", "Y", "Z"], precision: 2,
				names: [], showCopy: true, showRotation: true,
			};
		case "toolpath":
			return { type: "toolpath", label: "Toolpath", color: "primary", defaultFile: "" };
		case "firmwareUpdate":
			return { type: "firmwareUpdate", label: "Firmware update", color: "primary" };
		case "preflight":
			return { type: "preflight", label: "Preflight", color: "primary", defaultFile: "", rapidRate: 3000 };
		case "probeRoutines":
			return { type: "probeRoutines", label: "Probe routines", color: "primary", feedFast: 300, feedSlow: 60, searchDistance: 10, backoff: 1 };
		case "probe":
			// Command templates left unset → ProbeWidget falls back to DEFAULT_PROBE_COMMANDS (editable in properties).
			return { type: "probe", label: "Touch probe", color: "primary", diameter: 6, corner: "FL", confirm: true, ops: ["z", "x", "y", "corner"] };
		case "bedMesh":
			// probeCmd left unset → BedMeshWidget falls back to DEFAULT_BED_MESH_PROBE_COMMAND (editable in properties).
			return { type: "bedMesh", label: "Bed mesh", color: "primary", confirm: true, probeIndex: 0 };
		case "bedTram":
			return { type: "bedTram", label: "Bed tram", color: "primary", confirm: true, command: "G32" };
		case "xyzProbe":
			return {
				type: "xyzProbe", label: "XYZ probe", color: "primary", confirm: true,
				endmillDiameter: 6.35, plateWidth: 60, plateHeight: 60, plateThickness: 5,
				xOffset: 10, yOffset: 10, feedrate: 500, searchMargin: 10, probeIndex: 0,
			};
		case "surfacing":
			return {
				type: "surfacing", label: "Surfacing", color: "primary",
				width: 100, height: 100, toolDiameter: 6, stepoverPercent: 40,
				depthPerPass: 0.5, totalDepth: 0.5, clearance: 5, feed: 1000,
				direction: "x", spindleRpm: 0, confirm: true,
			};
		case "machineHealth":
			return {
				type: "machineHealth", title: "Machine health",
				showPower: true, showRam: true, showUptime: true, showNetwork: true, showProbes: true,
			};
		case "maintenanceWidget":
			return { type: "maintenanceWidget", label: "Maintenance", color: "primary" };
		case "toolSelect":
			return { type: "toolSelect", label: "Tools", color: "primary" };
		case "fan":
			return { type: "fan", label: "Fan", fanIndex: 0, color: "primary" };
		case "files":
			return { type: "files", folder: "0:/gcodes", columns: 1, startCommand: "M32 \"{path}\"", thumbnails: true, color: "primary" };
		case "gaugeCluster":
			return {
				type: "gaugeCluster",
				title: "Temperatures",
				gauges: [
					{ label: "Bed", omPath: "heat.heaters[0].current", min: 0, max: 120, unit: "°C", color: "primary" },
					{ label: "Tool", omPath: "heat.heaters[1].current", min: 0, max: 300, unit: "°C", color: "error" },
				],
			};
		case "indicators":
			return {
				type: "indicators",
				title: "Sensors",
				columns: 2,
				items: [
					{ label: "Z probe", omPath: "sensors.probes[0].value[0]", trueColor: "success", falseColor: "grey", trueIcon: "mdi-circle", falseIcon: "mdi-circle-outline" },
				],
			};
		case "hotspot":
			return { type: "hotspot", url: "", regions: [] };
		case "note":
			return { type: "note", content: "# Note\n\nEdit in the widget settings. Supports **bold**, *italic*, `code`, lists and [links](https://duet3d.com)." };
		case "http":
			return { type: "http", label: "Endpoint", url: "", pollMs: 5000, jsonPath: "", prefix: "", suffix: "" };
		case "eventLog":
			return { type: "eventLog", rows: 8 };
		case "sparkline":
			return {
				type: "sparkline",
				title: "Trend",
				series: [{ omPath: "heat.heaters[1].current", color: "primary" }],
				windowSeconds: 120,
				intervalMs: 1000,
			};
		case "dro":
			return { type: "dro", title: "Position", axes: [], coord: "work", precision: 2 };
		case "spindle":
			return { type: "spindle", label: "Spindle", spindleIndex: 0, color: "primary" };
		case "messageBox":
			return { type: "messageBox", title: "" };
		case "profileSwitch":
			return { type: "profileSwitch", label: "Profile", variant: "select" };
		case "themeToggle":
			// No fixed `label` - ThemeToggleWidget falls back to a Light/Dark caption that tracks the
			// current theme itself when label is unset. A fixed default here would permanently defeat
			// that dynamic fallback, showing "Dark" forever regardless of the actual theme.
			return { type: "themeToggle", variant: "switch" };
		case "codeInput":
			return { type: "codeInput" };
		case "editModeToggle":
			return { type: "editModeToggle" };
		case "uploadButton":
			return { type: "uploadButton" };
		case "accessChip":
			return { type: "accessChip" };
		case "emergencyStop":
			return { type: "emergencyStop" };
		case "fullscreen":
			return { type: "fullscreen" };
		case "filamentMonitor":
			return { type: "filamentMonitor" };
		case "group":
			return { type: "group", title: "Custom panel", items: [], cols: 12, rowHeight: 30 };
		case "tabs":
			return {
				type: "tabs", title: "", cols: 12, rowHeight: 30,
				tabs: [
					{ id: newItemId(), title: "Tab 1", items: [] },
					{ id: newItemId(), title: "Tab 2", items: [] },
				],
			};
		case "builtinPanel":
		default:
			return { type: "builtinPanel", component: "MovementPanel" };
	}
}

/** Per-panel colour overrides, applied as scoped CSS variables on the item wrapper. */
export interface PanelColors {
	background?: string;
	header?: string;
	text?: string;
	accent?: string;
}

/**
 * Send-time transform for the Input widget — the inverse companion to the value widget's display
 * modifiers. The entered value is converted before it is substituted into a `{value}` command (or
 * written to a global): the `map` is checked first (exact text match → its raw replacement),
 * otherwise a numeric value is transformed by `value*scale+offset` and then the optional `x`-based
 * `expression`. Mirrors the output formatting so the two read the same. (Slider/stepper deliberately
 * stay on their own scale/offset — a second transform there would just be confusing.)
 */
export interface InputModifier {
	/** Linear gain applied to the entered number. */
	scale?: number;
	/** Linear offset added after scaling. */
	offset?: number;
	/** Arithmetic with `x` = the entered value after scale/offset, e.g. "x * 60" (see util/mathExpr). */
	expression?: string;
	/** Exact entered-text → sent-text mapping, checked before the numeric path. */
	map?: Array<{ from: string; to: string }>;
}

/** Per-widget typography overrides. */
export interface Typography {
	/** Base font size in px. */
	fontSize?: number;
	/**
	 * Scale the font size down on smaller viewports instead of keeping it fixed in px. `fontSize`
	 * becomes the maximum; the text shrinks (to a sensible floor) as the screen narrows, so it stays
	 * legible on phones/tablets. Applied via CSS clamp() in FlexGridItem.
	 */
	responsive?: boolean;
	/** CSS font-family stack. */
	fontFamily?: string;
	/** Font size (px) for labels — field/section labels, captions — independent of the value text. */
	labelFontSize?: number;
	/** CSS font-family stack for labels. */
	labelFontFamily?: string;
}

/** Comparison operators for object-model-driven conditional rules. */
export type ConditionOperator =
	"eq" | "ne" | "gt" | "lt" | "gte" | "lte" | "contains" | "truthy" | "falsy";

/**
 * One conditional rule: when the value at `omPath` satisfies `operator`/`value`, apply the listed
 * effects (recolour, hide and/or disable the widget). Multiple rules are evaluated in order; later
 * matching colours win, and hide/disable latch if any matching rule sets them.
 */
export interface ConditionRule {
	omPath: string;
	operator: ConditionOperator;
	/** Compared against the live value (ignored for truthy/falsy). */
	value?: string | number;
	/** Vuetify colour token to apply while this rule matches. */
	color?: string;
	/** Hide the widget while this rule matches. */
	hide?: boolean;
	/** Disable the widget (buttons/inputs) while this rule matches. */
	disable?: boolean;
	/** Play this cue (`chime`, `double`, `alarm`, `error`) when the rule BECOMES true - see util/sound.ts. */
	sound?: string;
	/** Repeat the cue every N seconds while the rule stays true (>= 5, capped). Unset = once. */
	soundRepeat?: number;
}

/** One tab of a `tabs` container. */
export interface TabDef {
	/** Unique within its widget; remembered per device as "the tab that was showing". */
	id: string;
	title: string;
	icon?: string;
	items: Array<GridItemModel>;
	/** Show the tab only while this rule holds (same rules as conditions), e.g. a "Probing" tab in CNC mode only. */
	showWhen?: ConditionRule;
}

/** One placed widget: grid geometry (x/y/w/h in grid units) + the widget descriptor + extras. */
export interface GridItemModel {
	/** Stable unique id. Also used as the useComponentSettings id so panel settings follow moves. */
	i: string;
	x: number;
	y: number;
	w: number;
	h: number;
	widget: Widget;
	/** Optional title shown in the edit-mode header; falls back to the widget's catalog label. */
	title?: string;
	/**
	 * Icon (an `mdi-*` name) for this panel's header, replacing the widget type's default - so several
	 * panels of the same type (e.g. three Macro lists) can be told apart at a glance.
	 */
	icon?: string;
	/** Hover tooltip (native title attribute) shown over the whole panel in view mode. */
	tooltip?: string;
	colors?: PanelColors;
	typography?: Typography;
	/**
	 * Scale the widget's content down uniformly to fit the cell instead of showing inner
	 * scrollbars. Defaults to on for built-in panels (see FlexGridItem).
	 */
	fit?: boolean;
	/** Locked items can't be dragged or resized (but can still be configured). */
	locked?: boolean;
	/**
	 * Block interaction with this widget while the printer is printing (so it can't move the machine
	 * unexpectedly). Undefined = use the per-widget-type default (see util/printLock): on for motion /
	 * tool-change / extrusion controls, off for safe ones like pause/resume.
	 */
	lockWhilePrinting?: boolean;
	/**
	 * Wrap this widget in DWC's own panel chrome (a v-card + icon/title header bar, identical to a
	 * built-in panel). Undefined = use the per-widget-type default (see util/panelChrome): on for
	 * panel-like widgets, off for compact controls and decorative/shape/embed widgets.
	 */
	panelChrome?: boolean;
	/**
	 * Size the cell to the panel's natural content height (and reflow the panels below it) instead of
	 * a fixed height - so dynamic panels like Movement grow/shrink as their content changes, the way
	 * the stock DWC dashboard does. Best for content-sized panels; not charts (which need a fixed box).
	 */
	autoHeight?: boolean;
	/** Object-model-driven rules that recolour / hide / disable this widget at runtime. */
	conditions?: Array<ConditionRule>;
	/**
	 * Rotation in degrees applied to this item when it is placed inside a free-mode group.
	 * Ignored in normal grid layout. The codeButton widget's own `rotation` field drives the
	 * shape rotation separately; this one positions the whole item box.
	 */
	freeRotation?: number;
	/**
	 * Z-order when placed inside a free-mode group (higher = rendered in front).
	 * Separate from the codeButton widget's own `z` field which controls z in a normal grid.
	 */
	freeZ?: number;
}

/** Layout of a single page. */
export interface PageLayout {
	/** `override` = an editable copy of a built-in page; `custom` = a brand-new user page. */
	kind: "override" | "custom";
	title?: string;
	icon?: string;
	/** Navigation category key for custom pages (control/job/files/preferences/plugins). */
	category?: string;
	/** Hide this page from navigation entirely. */
	hidden?: boolean;
	/**
	 * Custom pages only: earlier addresses of this page. A page used to be named by a random id; when it was given a
	 * readable one (`model/pageSlug.ts`) the old path stayed here, and still opens the page (redirecting to the new one).
	 */
	legacyPaths?: Array<string>;
	/**
	 * Page backdrop shown behind all widgets. `color` is a Vuetify theme token or a literal CSS colour
	 * (resolved via util/color). `image` is either a web URL (`imageSource` "url"/undefined) or a path
	 * on the printer's SD card (`imageSource` "sd"), which is fetched and shown as an object URL.
	 */
	background?: { color?: string; image?: string; imageSource?: "url" | "sd"; size?: "cover" | "contain" | "auto" };
	/** Show this page in navigation only while this object-model rule matches. */
	showWhen?: ConditionRule;
	/** Lock every interactive widget on this page while the printer is printing (page-wide override). */
	lockWhilePrinting?: boolean;
	/**
	 * "Full page": the page fills the viewport below the app bar and opens scrolled flush with the
	 * status region off the top - the way DWC's own Explorer / G-code viewer pages behave.
	 */
	fullPage?: boolean;
	grid: { cols: number; rowHeight: number; /** Gap (px) between panels. Default 8. */ gap?: number };
	/** Base (desktop / lg) layout. */
	items: Array<GridItemModel>;
	/**
	 * Optional per-breakpoint overrides. `md` = tablet (600-959px), `sm` = phone (<600px). When a
	 * breakpoint has no override the next-larger layout is used (sm -> md -> base).
	 */
	variants?: { md?: Array<GridItemModel>; sm?: Array<GridItemModel> };
}

/** Responsive breakpoint id. `lg` is the base/desktop layout. */
export type Breakpoint = "lg" | "md" | "sm";

/** Resolve the effective items for a breakpoint, falling back to larger layouts. */
export function resolveBreakpointItems(page: PageLayout, bp: Breakpoint): Array<GridItemModel> {
	if (bp === "sm") {
		return page.variants?.sm ?? page.variants?.md ?? page.items;
	}
	if (bp === "md") {
		return page.variants?.md ?? page.items;
	}
	return page.items;
}

/** A plugin this layout depends on (recorded on export, checked on import). */
export interface LayoutDependency {
	pluginId: string;
	name: string;
	reason: string;
}

/**
 * When THIS profile should take over on its own (MISSING-FEATURES-PLAN §B5). Evaluated only on an edge - the machine
 * mode changing, a print starting or ending, a condition flipping - never as a level, so a manual switch made afterwards
 * sticks until the next edge. With several profiles the first matching one, in profile order, wins.
 */
export type AutoSwitchRule =
	| { on: "machineMode"; value: "FFF" | "CNC" | "Laser"; returnWhenEnds?: boolean }
	| { on: "printing"; returnWhenEnds?: boolean }
	| { on: "condition"; rule: ConditionRule; returnWhenEnds?: boolean };

/** The full persisted document. */
export interface LayoutDocument {
	schemaVersion: number;
	meta: {
		name: string;
		author?: string;
		dwcVersion?: string;
		machineMode?: string;
		/** Take over automatically when this holds. Used only on devices that have turned automatic switching on. */
		autoSwitch?: AutoSwitchRule;
	};
	theme: {
		enabled: boolean;
		/** Use a dark base (drives Vuetify's default contrasts for unset tokens). */
		dark?: boolean;
		colors: Record<string, string>;
		variables?: Record<string, unknown>;
		/**
		 * User-defined named colours. Their literal value is what gets stored on a widget/panel (so
		 * they work whether or not the global theme is enabled); the name is shown in colour pickers
		 * so a palette can be reused across the layout.
		 */
		customColors?: Array<{ name: string; value: string }>;
		/** Font for the whole interface (a family name or CSS stack); unset = DWC's own. Works with `enabled` off. */
		fontFamily?: string;
		/** Font for code: the G-code editor, console and numeric read-outs. */
		monoFontFamily?: string;
	};
	/** Keyed by route path (`/`, `/Console`, …) or a generated id for custom pages. */
	pages: Record<string, PageLayout>;
	/**
	 * Route to open on startup when this layout/profile is active (e.g. `/Console` or a custom page
	 * path). Empty/omitted = the normal landing page (Dashboard). Applied once per page load.
	 */
	startupPath?: string;
	/**
	 * Route to jump to when a print/job starts (e.g. a custom job-overview page). Empty/omitted = no
	 * jump. Supplements DWC's own "switch to Job page on print start" — set DWC's off and pick any page
	 * here. Not applied while editing.
	 */
	jobStartPath?: string;
	/** Top app-bar customisation: pinned mini widgets + styling. */
	header?: { items: Array<GridItemModel>; color?: string; title?: string; logo?: string };
	/** Hide the persistent status panel region in the custom shell. */
	statusHidden?: boolean;
	nav: {
		order: Array<string>;
		hidden: Array<string>;
		/** User-created navigation sections (beyond the built-in control/job/files/preferences/plugins). */
		customCategories?: Array<{ key: string; name: string; icon?: string }>;
	};
	dependencies: Array<LayoutDependency>;
	/** One-time flag: legacy global hides have been migrated into nav.hidden (see pageManager). */
	migratedGlobalHides?: boolean;
}

/** Default grid geometry for a fresh page. */
export const DEFAULT_GRID = { cols: 12, rowHeight: 30 } as const;

/**
 * The top-bar chrome a new, editable profile should start with: access chip, code input, edit-mode
 * toggle, upload button. Shared by createProfile() (a brand-new profile made from the UI) and the
 * v3->v4 migration step (an old document catching up) so both end up with the same starting header.
 * Deliberately NOT part of createEmptyDocument() itself - that function's "nothing in it" meaning is
 * relied on elsewhere (e.g. sdBackup's layoutHasContent(), which treats a populated header as content).
 */
export function defaultHeaderSeed(): Array<GridItemModel> {
	// accessChip is deliberately NOT seeded: it renders completely empty until access-lock is enabled
	// (see AccessChipWidget.vue's accessEnabledNow guard), so by default it was just a mystery blank
	// box with edit-mode controls and nothing in it. A user who enables access-lock can add it from
	// the palette themselves. Widths below are sized to their actual content ("Done"/"Edit" is a much
	// shorter label than DWC's own "Upload & Start" button) rather than split evenly.
	const seed: Array<{ widget: Widget; x: number; y: number; w: number; h: number }> = [
		{ widget: { type: "codeInput" }, x: 2, y: 15, w: 36, h: 70 },
		{ widget: { type: "editModeToggle" }, x: 82, y: 15, w: 7, h: 70 },
		{ widget: { type: "uploadButton" }, x: 90, y: 15, w: 10, h: 70 },
	];
	return seed.map((s) => ({ i: newItemId(), x: s.x, y: s.y, w: s.w, h: s.h, widget: s.widget }));
}

export function createEmptyDocument(): LayoutDocument {
	return {
		schemaVersion: DOCUMENT_SCHEMA_VERSION,
		meta: { name: "My Layout" },
		theme: { enabled: false, colors: {} },
		pages: {},
		nav: { order: [], hidden: [] },
		dependencies: [],
	};
}

export function createEmptyPage(kind: PageLayout["kind"]): PageLayout {
	return {
		kind,
		grid: { ...DEFAULT_GRID },
		items: [],
	};
}

/** A single structural upgrade step. `up` mutates the document in place to reach version `to`. */
interface DocMigration {
	to: number;
	up: (doc: LayoutDocument) => void;
}

/**
 * Stepwise structural migrations, applied in order to any document whose schemaVersion is behind the
 * current one. Add an entry here AND bump DOCUMENT_SCHEMA_VERSION only for changes that can't be
 * handled by reading a sensible default at runtime: renaming/moving/removing a field, changing its
 * type, or deliberately materialising new parameters. Use forEachWidget()/backfillWidgetDefaults()
 * to reach every widget. This mirrors btncmd's checkDataVersion (merge old config against a current
 * reference on version change) but keeps each change explicit and reviewable. Example:
 *
 *   { to: 2, up: (doc) => forEachWidget(doc, (w) => { if (w.type === "jog" && "speed" in w) {
 *       (w as Record<string, unknown>).feedrate = (w as Record<string, unknown>).speed;
 *       delete (w as Record<string, unknown>).speed; } }) },
 */
const DOC_MIGRATIONS: Array<DocMigration> = [
	// v1 → v2: codeButton gains optional `shape`, `stroke`, `fillOpacity`, `rotation`, `z` fields.
	// These are all optional with no required backfill — existing buttons continue to render as a
	// plain v-btn (shape absent / kind "rect"). A no-op migration is registered so the version
	// stamp is bumped on load and re-saved documents carry the current version.
	{ to: 2, up: (_doc) => { /* new fields are all optional, nothing to rewrite */ } },
	// v2 → v3: group widget gains optional `layoutMode` ("grid"|"free"). All existing groups stay
	// as "grid" mode — the field is absent/undefined which the runtime treats as "grid". No data
	// change needed; the migration just bumps the version stamp so re-saved documents carry v3.
	{ to: 3, up: (_doc) => { /* layoutMode is optional; existing groups unaffected */ } },
	// v3 → v4: the shell's top-bar chrome (access chip, code input, edit button, upload button) moved
	// from hard-coded FlexShell elements to ordinary, removable header widgets. Seed one of each into
	// `header.items` (as free x/y/w/h positions - see v4→v5 below for why) so an existing layout
	// doesn't lose the controls it already had; a user who deliberately removes one later never gets
	// it re-added (this only ever runs once, when the document is still below v4). The e-stop and
	// profile-switcher stay hard-coded shell chrome (safety/visibility reasons - see FlexShell.vue).
	{ to: 4, up: (doc) => {
		if (!doc.header) {
			doc.header = { items: [] };
		}
		const existingTypes = new Set(doc.header.items.map((it) => it.widget.type));
		for (const item of defaultHeaderSeed()) {
			if (existingTypes.has(item.widget.type)) {
				continue;
			}
			doc.header.items.push(item);
		}
	} },
	// v4 → v5: header items moved from a linear reorder-only strip (headerWidth px + headerAlign
	// start/end) to a free x/y/w/h canvas matching how custom-panel groups already work - free
	// placement anywhere, resize from a corner grip, no dead space forced by a fixed-side layout, and
	// no scrollbar (items are clamped to the canvas). v1.4.0 already shipped documents with
	// headerWidth/headerAlign (from the original v3→v4 step above); this converts THOSE into a
	// starting free layout, proportional to each item's old width, in its old left-to-right order
	// (start-aligned items first, then end-aligned ones) - the admin can freely rearrange from there.
	// A v4 item seeded fresh by the step above already has sensible x/y/w/h and no legacy fields, so
	// it passes through this step unchanged.
	{ to: 5, up: (doc) => {
		if (!doc.header || doc.header.items.length === 0) {
			return;
		}
		type LegacyHeaderFields = { headerWidth?: number; headerAlign?: "start" | "end" };
		const items = doc.header.items as Array<GridItemModel & LegacyHeaderFields>;
		if (!items.some((it) => it.headerWidth !== undefined || it.headerAlign !== undefined)) {
			return;
		}
		const ordered = [...items].sort((a, b) => {
			const aEnd = a.headerAlign === "end" ? 1 : 0;
			const bEnd = b.headerAlign === "end" ? 1 : 0;
			return aEnd - bEnd;
		});
		const totalWidth = ordered.reduce((sum, it) => sum + (it.headerWidth ?? 110), 0) || 1;
		let x = 0;
		const converted = new Map<string, GridItemModel>();
		for (const it of ordered) {
			const wPct = Math.max(4, ((it.headerWidth ?? 110) / totalWidth) * 100);
			const { headerWidth: _hw, headerAlign: _ha, ...rest } = it;
			converted.set(it.i, { ...rest, x: Math.min(100 - wPct, x), y: 15, w: wPct, h: 70 });
			x += wPct;
		}
		doc.header.items = items.map((it) => converted.get(it.i) ?? it);
	} },
	// v5 → v6: jog/octopusJog's single shared `xyFeedrate` splits into independent `xFeedrate` and
	// `yFeedrate` - a diagonal arm on the octopus jog moves both axes at once, but each should still
	// be settable to its own rate. Existing widgets carry the old combined value into BOTH new fields
	// (matching current behaviour exactly - nothing moves at a different speed than before until the
	// user deliberately splits them).
	{ to: 6, up: (doc) => forEachWidget(doc, (w) => {
		if (w.type !== "jog" && w.type !== "octopusJog") return;
		const legacy = w as unknown as { xyFeedrate?: number; xFeedrate?: number; yFeedrate?: number };
		if (legacy.xyFeedrate === undefined) return;
		if (legacy.xFeedrate === undefined) legacy.xFeedrate = legacy.xyFeedrate;
		if (legacy.yFeedrate === undefined) legacy.yFeedrate = legacy.xyFeedrate;
		delete legacy.xyFeedrate;
	}) },
	// v6 → v7: the freeform `jobControl` widget is retired in favour of DWC's own built-in Job Control
	// panel (already available as a builtinPanel entry - same underlying component DWC's stock
	// dashboard uses, so nothing is lost, just no longer duplicated). An existing placement converts
	// in place to that builtin panel, keeping its grid position/size exactly as it was; its own
	// `showProgress`/`color` settings have no equivalent on the builtin panel and are dropped.
	{ to: 7, up: (doc) => forEachWidget(doc, (w) => {
		const legacy = w as unknown as Record<string, unknown>;
		if (legacy.type !== "jobControl") return;
		delete legacy.showProgress;
		delete legacy.color;
		legacy.type = "builtinPanel";
		legacy.component = "JobControlPanel";
	}) },
	// v7 → v8: `consoleOutput` (a strict subset of `console` - the reply log with no input row) is
	// retired into `console` with `showInput: false`, keeping its `color`. `rows` is dropped from both
	// - it capped the log to the last N entries client-side even though DWC's own shared log
	// (uiStore.logMessages) is itself unbounded, so the "mini console" widget was silently hiding
	// scrollback that genuinely existed. The log now renders everything available (bounded only by an
	// internal, generous DOM-safety cap - see MAX_RENDERED_ENTRIES in consoleLog.ts), so a `rows` cap
	// no longer has a job to do.
	{ to: 8, up: (doc) => forEachWidget(doc, (w) => {
		const legacy = w as unknown as Record<string, unknown>;
		if (legacy.type === "consoleOutput") {
			delete legacy.rows;
			legacy.type = "console";
			legacy.showInput = false;
			return;
		}
		if (legacy.type === "console") {
			delete legacy.rows;
		}
	}) },
	// v8 → v9: the macros widget's default `folder` used to be hard-coded to the literal string
	// "0:/macros" (see createDefaultWidget's "macros" case) - any widget saved under that default now
	// has that literal permanently baked in, which takes priority over the widget's own OM-aware
	// fallback (machineStore.model.directories.macros) and so never benefits from it, even on a
	// machine whose macros folder has since been moved via M505. Clearing exactly that one known-stale
	// literal (never a folder a user deliberately typed themselves - only this exact string) lets the
	// live fallback take over, matching what a freshly-created widget already gets.
	{ to: 9, up: (doc) => forEachWidget(doc, (w) => {
		const legacy = w as unknown as Record<string, unknown>;
		if (legacy.type === "macros" && legacy.folder === "0:/macros") {
			legacy.folder = "";
		}
	}) },
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Recursively add keys present in `defaults` but absent from `target`; never change an existing
 * value (so user choices and intentionally-set fields are preserved). Arrays are taken whole.
 */
function fillMissingDefaults(target: Record<string, unknown>, defaults: Record<string, unknown>): void {
	for (const key of Object.keys(defaults)) {
		const dv = defaults[key];
		if (!(key in target) || target[key] === undefined) {
			target[key] = (isPlainObject(dv) || Array.isArray(dv)) ? JSON.parse(JSON.stringify(dv)) : dv;
		} else if (isPlainObject(target[key]) && isPlainObject(dv)) {
			fillMissingDefaults(target[key] as Record<string, unknown>, dv);
		}
	}
}

/**
 * Backfill any parameters added to a widget's default template since it was saved - the migration
 * building block for "a new parameter was added to an existing widget". Only fills gaps; never
 * overwrites. Use from a DOC_MIGRATIONS step when you want old widgets brought up to the template.
 */
export function backfillWidgetDefaults(widget: Widget): void {
	const defaults = createDefaultWidget(widget.type);
	// createDefaultWidget falls back to a builtinPanel for types it doesn't own (e.g. pluginPage);
	// only backfill when the template genuinely matches, so we never inject foreign keys.
	if (defaults.type !== widget.type) {
		return;
	}
	fillMissingDefaults(widget as unknown as Record<string, unknown>, defaults as unknown as Record<string, unknown>);
}

/**
 * Every list of child grid items a container widget owns - the ONE place that knows which widget types nest
 * other items (today `group`). Walkers (visiting, id regeneration, runtime-field stripping, dependency capture,
 * Explorer-session pruning) go through this or `mapChildItemLists`, so a new container type only has to be
 * taught here. Returns the live arrays, not copies.
 */
export function childItemLists(widget: Widget | undefined): Array<Array<GridItemModel>> {
	if (widget?.type === "group") {
		return Array.isArray(widget.items) ? [widget.items] : [];
	}
	if (widget?.type === "tabs") {
		return (Array.isArray(widget.tabs) ? widget.tabs : []).map((tab) => tab?.items).filter((items): items is Array<GridItemModel> => Array.isArray(items));
	}
	return [];
}

/** Replace every child item list of a container widget with `fn(list)`. Mutates `widget` in place. */
export function mapChildItemLists(widget: Widget | undefined, fn: (items: Array<GridItemModel>) => Array<GridItemModel>): void {
	if (widget?.type === "group") {
		widget.items = fn(Array.isArray(widget.items) ? widget.items : []);
	} else if (widget?.type === "tabs" && Array.isArray(widget.tabs)) {
		for (const tab of widget.tabs) {
			if (tab) {
				tab.items = fn(Array.isArray(tab.items) ? tab.items : []);
			}
		}
	}
}

/** Visit the widget of every item in a list, and of every item nested inside a container widget. */
export function forEachItemWidget(items: Array<GridItemModel> | undefined, visit: (widget: Widget) => void): void {
	if (!Array.isArray(items)) {
		return;
	}
	for (const item of items) {
		if (!item || !item.widget) {
			continue;
		}
		visit(item.widget);
		for (const children of childItemLists(item.widget)) {
			forEachItemWidget(children, visit);
		}
	}
}

/** Visit every widget: page items (+ responsive variants), nested container children, and header items. */
export function forEachWidget(doc: LayoutDocument, visit: (widget: Widget) => void): void {
	const visitItems = (items?: Array<GridItemModel>): void => forEachItemWidget(items, visit);
	for (const page of Object.values(doc.pages ?? {})) {
		if (!page) {
			continue;
		}
		visitItems(page.items);
		visitItems(page.variants?.md);
		visitItems(page.variants?.sm);
	}
	visitItems(doc.header?.items);
}

/**
 * Runtime-only keys that grid-layout-plus writes onto the layout item objects it manages (it mutates
 * the same objects we persist). They're never part of the saved schema, so we strip them from items
 * before they reach a backup/export and clean them out of stored documents on load.
 */
const TRANSIENT_ITEM_KEYS = ["moved"] as const;

/** Remove transient/runtime fields from one grid item (recursing into group children). Mutates in place. */
export function stripItemRuntimeFields(item: GridItemModel): void {
	if (!item) {
		return;
	}
	for (const key of TRANSIENT_ITEM_KEYS) {
		delete (item as unknown as Record<string, unknown>)[key];
	}
	for (const children of childItemLists(item.widget)) {
		for (const child of children) {
			stripItemRuntimeFields(child);
		}
	}
}

/** Strip transient fields from every item in a document (pages + responsive variants + header). */
export function sanitizeRuntimeFields(doc: LayoutDocument): void {
	const visit = (items?: Array<GridItemModel>): void => {
		if (Array.isArray(items)) {
			for (const item of items) {
				stripItemRuntimeFields(item);
			}
		}
	};
	for (const page of Object.values(doc.pages ?? {})) {
		if (!page) {
			continue;
		}
		visit(page.items);
		visit(page.variants?.md);
		visit(page.variants?.sm);
	}
	visit(doc.header?.items);
}

/**
 * Bring a persisted document up to the current schema. Total by contract - never throws; on an
 * unrecognised/corrupt shape it returns a fresh empty document so the UI always has something valid
 * to render. Normalises the top-level shape (preserving every existing field), then runs any
 * stepwise structural migrations the stored schemaVersion is behind on.
 */
export function migrateDocument(raw: unknown): LayoutDocument {
	if (!raw || typeof raw !== "object") {
		return createEmptyDocument();
	}
	const doc = raw as Partial<LayoutDocument> & { schemaVersion?: number };
	const base = createEmptyDocument();
	const next: LayoutDocument = {
		schemaVersion: typeof doc.schemaVersion === "number" ? doc.schemaVersion : 0,
		meta: { ...base.meta, ...(doc.meta ?? {}) },
		theme: { ...base.theme, ...(doc.theme ?? {}) },
		pages: (doc.pages && typeof doc.pages === "object") ? doc.pages as Record<string, PageLayout> : {},
		nav: { ...base.nav, ...(doc.nav ?? {}) },
		dependencies: Array.isArray(doc.dependencies) ? doc.dependencies : [],
		...(doc.header ? { header: doc.header } : {}),
		...(doc.statusHidden !== undefined ? { statusHidden: doc.statusHidden } : {}),
		...(doc.startupPath ? { startupPath: doc.startupPath } : {}),
		...(doc.jobStartPath ? { jobStartPath: doc.jobStartPath } : {}),
		...(doc.migratedGlobalHides ? { migratedGlobalHides: true } : {}),
	};
	for (const migration of DOC_MIGRATIONS) {
		if (next.schemaVersion < migration.to) {
			migration.up(next);
			next.schemaVersion = migration.to;
		}
	}
	next.schemaVersion = DOCUMENT_SCHEMA_VERSION;
	return next;
}

/** Deep-clone a grid item with fresh ids (recursing into container children). */
export function reidItem(item: GridItemModel): GridItemModel {
	const clone: GridItemModel = JSON.parse(JSON.stringify(item));
	clone.i = newItemId();
	mapChildItemLists(clone.widget, (items) => items.map(reidItem));
	if (clone.widget.type === "tabs") {
		// Tab ids only have to be unique within their widget, but a copy should not share them with its source.
		for (const tab of clone.widget.tabs) {
			tab.id = newItemId();
		}
	}
	return clone;
}

/** Browser-native uuid for new grid items; falls back for very old runtimes. */
export function newItemId(): string {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
		return crypto.randomUUID();
	}
	return `flx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
