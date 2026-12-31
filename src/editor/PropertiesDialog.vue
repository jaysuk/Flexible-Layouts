<template>
	<v-dialog :model-value="modelValue" max-width="520" scrollable :attach="props.attach"
			  :aria-label="$t('plugins.flexibleLayouts.properties.title')"
			  @update:model-value="emit('update:modelValue', $event)">
		<v-card v-if="draft">
			<v-card-title class="d-flex align-center">
				<v-icon class="me-2">{{ icon || described.icon }}</v-icon>
				{{ $t("plugins.flexibleLayouts.properties.title") }}
				<span class="text-medium-emphasis text-truncate ms-2">— {{ described.title }}</span>
				<v-chip size="x-small" label class="ms-2 flex-type-chip" :title="$t('plugins.flexibleLayouts.properties.widgetType')">{{ typeLabel }}</v-chip>
				<v-spacer />
				<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.close')" icon="mdi-close" variant="text" density="comfortable"
					   @click="emit('update:modelValue', false)" />
			</v-card-title>

			<v-card-text style="max-height: 70vh;">
				<!-- Live preview of the widget as configured -->
				<div class="text-caption text-medium-emphasis mb-1">{{ $t("plugins.flexibleLayouts.properties.preview") }}</div>
				<v-sheet border rounded class="flex-preview mb-3" :style="previewStyle">
					<WidgetView :key="previewKey" :widget="(draft as Widget)" />
					<!-- Inert shield: a preview must never actuate the widget (e.g. fire G-code). This overlay sits
						 above the rendered widget and swallows all pointer events, so the preview is look-only. -->
					<div class="flex-preview-shield" />
				</v-sheet>

				<!-- Position & size — always visible (no click to expand) for quick precise placement. -->
				<div class="d-flex align-center mb-1">
					<v-icon size="small" class="me-1">mdi-arrow-all</v-icon>
					<span class="text-title-small">{{ $t("plugins.flexibleLayouts.properties.geometry") }}</span>
					<HelpTip class="ms-1" :text="$t('plugins.flexibleLayouts.properties.geometryHelp')" />
				</div>
				<v-row dense class="mb-3">
					<v-col cols="3"><v-text-field persistent-placeholder v-model.number="geom.x" type="number" density="compact" variant="outlined" hide-details label="X" :title="$t('plugins.flexibleLayouts.properties.geomX')" /></v-col>
					<v-col cols="3"><v-text-field persistent-placeholder v-model.number="geom.y" type="number" density="compact" variant="outlined" hide-details label="Y" :title="$t('plugins.flexibleLayouts.properties.geomY')" /></v-col>
					<v-col cols="3"><v-text-field persistent-placeholder v-model.number="geom.w" type="number" density="compact" variant="outlined" hide-details label="W" :title="$t('plugins.flexibleLayouts.properties.geomW')" /></v-col>
					<v-col cols="3"><v-text-field persistent-placeholder v-model.number="geom.h" type="number" density="compact" variant="outlined" hide-details label="H" :title="$t('plugins.flexibleLayouts.properties.geomH')" /></v-col>
				</v-row>

				<!-- Command button -->
				<template v-if="draft.type === 'codeButton'">
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined"
								  hide-details :label="$t('plugins.flexibleLayouts.properties.label')" />
					<v-select persistent-placeholder v-model="draft.action" :items="actionOptions" class="mb-2" density="compact"
							  variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.action')" />
					<v-textarea persistent-placeholder v-if="(draft.action ?? 'gcode') === 'gcode'" v-model="draft.code" class="mb-2"
								density="compact" variant="outlined" hide-details rows="3" auto-grow
								:label="$t('plugins.flexibleLayouts.properties.code')"
								:hint="$t('plugins.flexibleLayouts.properties.codeHint')" persistent-hint />
					<v-text-field persistent-placeholder v-else v-model="draft.url" class="mb-2" density="compact" variant="outlined"
								  hide-details :label="$t('plugins.flexibleLayouts.properties.url')"
								  placeholder="https://…" />
					<div class="text-caption text-medium-emphasis mb-1">
						{{ $t("plugins.flexibleLayouts.pages.icon") }}
					</div>
					<v-row dense class="mb-2">
						<v-col cols="6"><IconPicker v-model="draft.icon" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.iconSize" type="number" :min="0" density="compact"
									  variant="outlined" hide-details clearable suffix="px"
									  :label="$t('plugins.flexibleLayouts.properties.iconSize')"
									  :placeholder="$t('plugins.flexibleLayouts.properties.iconSizeAuto')" /></v-col>
					</v-row>
					<v-select persistent-placeholder v-if="draft.icon" v-model="iconPos" :items="iconPositionOptions" class="mb-2"
							  density="compact" variant="outlined" hide-details
							  :label="$t('plugins.flexibleLayouts.properties.iconPosition')" />
					<ColorSelect v-model="draft.color" class="mb-2" density="compact"
							  variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" />
					<v-switch v-model="draft.confirm" color="primary" hide-details density="compact"
							  :label="$t('plugins.flexibleLayouts.properties.confirm')" />
					<v-text-field persistent-placeholder v-model.number="draft.debounceMs" type="number" :min="0" density="compact"
								  variant="outlined" hide-details clearable class="mt-2" suffix="ms"
								  :label="$t('plugins.flexibleLayouts.properties.debounce')"
								  :hint="$t('plugins.flexibleLayouts.properties.debounceHint')" persistent-hint />
					<v-select persistent-placeholder v-if="(draft.action ?? 'gcode') === 'gcode' && !draft.confirm" :model-value="draft.repeatPerSec ?? 0"
							  :items="repeatItems" density="compact" variant="outlined" class="mt-2" :label="$t('plugins.flexibleLayouts.properties.repeat')"
							  :hint="$t('plugins.flexibleLayouts.properties.repeatHint')" persistent-hint
							  @update:model-value="draft.repeatPerSec = $event || undefined" />
					<HotkeyField v-model="draft.hotkey" :taken="takenHotkeys" class="mt-3" />
					<v-switch v-if="draft.hotkey" v-model="draft.hotkeyBadge" color="primary" hide-details density="compact"
							  :label="$t('plugins.flexibleLayouts.hotkey.badge')" />
					<v-switch v-if="hapticsAvailable" v-model="draft.haptic" color="primary" hide-details density="compact"
							  :label="$t('plugins.flexibleLayouts.sound.hapticTap')" />

					<!-- Shape options -->
					<v-expansion-panels class="mt-3" variant="accordion">
						<v-expansion-panel :title="$t('plugins.flexibleLayouts.shape.heading')">
							<v-expansion-panel-text>
								<v-select persistent-placeholder v-model="shapeKind" :items="shapeKindOptions" density="compact"
										  variant="outlined" hide-details class="mb-2"
										  :label="$t('plugins.flexibleLayouts.shape.kind')" />
								<template v-if="draft.shape && draft.shape.kind !== 'rect'">
									<v-row v-if="draft.shape.kind === 'polygon'" dense class="mb-2">
										<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.shape.sides" type="number" :min="3" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.shape.sides')" /></v-col>
										<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.shape.shapeRotation" type="number" density="compact" variant="outlined" hide-details suffix="°" :label="$t('plugins.flexibleLayouts.shape.rotation')" /></v-col>
									</v-row>
									<v-row v-if="draft.shape.kind === 'star'" dense class="mb-2">
										<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.shape.points" type="number" :min="3" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.shape.points')" /></v-col>
										<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.shape.innerRatio" type="number" step="0.05" :min="0" :max="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.shape.innerRatio')" /></v-col>
										<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.shape.shapeRotation" type="number" density="compact" variant="outlined" hide-details suffix="°" :label="$t('plugins.flexibleLayouts.shape.rotation')" /></v-col>
									</v-row>
									<v-row v-if="draft.shape.kind === 'wedge'" dense class="mb-2">
										<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.shape.startAngle" type="number" density="compact" variant="outlined" hide-details suffix="°" :label="$t('plugins.flexibleLayouts.shape.startAngle')" /></v-col>
										<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.shape.sweepAngle" type="number" density="compact" variant="outlined" hide-details suffix="°" :label="$t('plugins.flexibleLayouts.shape.sweepAngle')" /></v-col>
										<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.shape.innerRadius" type="number" step="0.05" :min="0" :max="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.shape.innerRadius')" /></v-col>
										<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.shape.outerRadius" type="number" step="0.05" :min="0" :max="2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.shape.outerRadius')" /></v-col>
									</v-row>
									<v-row v-if="draft.shape.kind === 'chevron' || draft.shape.kind === 'arrow'" dense class="mb-2">
										<v-col cols="6"><v-select persistent-placeholder v-model="draft.shape.direction" :items="directionOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.shape.direction')" /></v-col>
										<v-col cols="6" v-if="draft.shape.kind === 'chevron'"><v-text-field persistent-placeholder v-model.number="draft.shape.indent" type="number" step="0.05" :min="0" :max="0.9" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.shape.indent')" /></v-col>
										<v-col cols="6" v-if="draft.shape.kind === 'arrow'"><v-text-field persistent-placeholder v-model.number="draft.shape.headRatio" type="number" step="0.05" :min="0" :max="0.9" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.shape.headRatio')" /></v-col>
									</v-row>
									<v-row v-if="draft.shape.kind === 'trapezoid'" dense class="mb-2">
										<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.shape.topRatio" type="number" step="0.05" :min="0" :max="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.shape.topRatio')" /></v-col>
									</v-row>
									<v-row v-if="draft.shape.kind === 'path'" dense class="mb-2">
										<v-col cols="12"><v-textarea persistent-placeholder v-model="draft.shape.d" density="compact" variant="outlined" hide-details rows="2" auto-grow :label="$t('plugins.flexibleLayouts.shape.pathD')" /></v-col>
									</v-row>
									<!-- Stroke, fill opacity, rotation (for all non-rect shapes) -->
									<v-row dense class="mb-2">
										<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.fillOpacity" type="number" step="0.05" :min="0" :max="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.shape.fillOpacity')" /></v-col>
										<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.rotation" type="number" density="compact" variant="outlined" hide-details suffix="°" :label="$t('plugins.flexibleLayouts.shape.itemRotation')" /></v-col>
										<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.z" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.shape.zOrder')" /></v-col>
									</v-row>
									<v-row dense>
										<v-col cols="4"><v-text-field persistent-placeholder v-model.number="shapeStroke.width" type="number" :min="0" density="compact" variant="outlined" hide-details suffix="px" :label="$t('plugins.flexibleLayouts.shape.strokeWidth')" /></v-col>
										<v-col cols="4"><v-text-field persistent-placeholder v-model="shapeStroke.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.shape.strokeColor')" placeholder="#fff" /></v-col>
										<v-col cols="4"><v-text-field persistent-placeholder v-model="shapeStroke.dash" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.shape.strokeDash')" placeholder="4 2" /></v-col>
									</v-row>
								</template>
							</v-expansion-panel-text>
						</v-expansion-panel>
					</v-expansion-panels>
				</template>

				<!-- Object-model value -->
				<template v-else-if="draft.type === 'value'">
					<v-select persistent-placeholder :model-value="null" :items="presetItems" class="mb-2" density="compact"
							  variant="outlined" hide-details clearable
							  :label="$t('plugins.flexibleLayouts.properties.quickPick')"
							  @update:model-value="(v: unknown) => applyPreset(v as string | null)" />
					<OmPathField v-model="draft.omPath" class="mb-2"
								 :label="$t('plugins.flexibleLayouts.properties.omPath')" />
					<div class="text-caption mt-2 mb-2">
						{{ $t("plugins.flexibleLayouts.properties.preview") }}:
						<span class="font-weight-medium">{{ preview }}</span>
					</div>
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined"
								  hide-details :label="$t('plugins.flexibleLayouts.properties.label')" />
					<v-select persistent-placeholder v-model="draft.display" :items="displayOptions" class="mb-2" density="compact"
							  variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.display')" />
					<v-select v-if="draft.display !== 'label'" persistent-placeholder v-model="draft.labelPosition"
							  :items="labelPositionOptions" class="mb-2" density="compact" variant="outlined" hide-details
							  :label="$t('plugins.flexibleLayouts.properties.labelPosition')" />
					<v-row dense>
						<v-col cols="6">
							<v-text-field persistent-placeholder v-model="draft.unit" density="compact" variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.properties.unit')" />
						</v-col>
						<v-col cols="6">
							<v-text-field persistent-placeholder v-model.number="draft.precision" type="number" :min="0" density="compact"
										  variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.properties.precision')">
								<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.properties.precisionHelp')" /></template>
							</v-text-field>
						</v-col>
					</v-row>
					<v-switch v-model="draft.lengthMm" color="primary" density="compact" hide-details class="mt-1"
							  :label="$t('plugins.flexibleLayouts.properties.lengthMm')"
							  :title="$t('plugins.flexibleLayouts.properties.lengthMmHint')" />
					<v-row v-if="draft.display === 'gauge'" dense class="mt-1">
						<v-col cols="6">
							<v-text-field persistent-placeholder v-model.number="draft.min" type="number" density="compact"
										  variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.properties.min')" />
						</v-col>
						<v-col cols="6">
							<v-text-field persistent-placeholder v-model.number="draft.max" type="number" density="compact"
										  variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.properties.max')" />
						</v-col>
					</v-row>
					<ColorSelect v-model="draft.color" class="mt-2" density="compact"
							  variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" />

					<v-expansion-panels class="mt-3" variant="accordion">
						<v-expansion-panel :title="$t('plugins.flexibleLayouts.properties.formatting')">
							<v-expansion-panel-text>
								<v-row dense>
									<v-col cols="6">
										<v-text-field persistent-placeholder v-model.number="draft.scale" type="number" density="compact"
													  variant="outlined" hide-details
													  :label="$t('plugins.flexibleLayouts.properties.scale')" />
									</v-col>
									<v-col cols="6">
										<v-text-field persistent-placeholder v-model.number="draft.offset" type="number" density="compact"
													  variant="outlined" hide-details
													  :label="$t('plugins.flexibleLayouts.properties.offset')" />
									</v-col>
									<v-col cols="12">
										<v-text-field persistent-placeholder v-model="draft.expression" density="compact" variant="outlined"
													  hide-details clearable placeholder="x / 60"
													  :label="$t('plugins.flexibleLayouts.properties.expression')" />
										<div class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.properties.expressionHint") }}</div>
									</v-col>
									<v-col cols="6">
										<v-text-field persistent-placeholder v-model="draft.boolOn" density="compact" variant="outlined"
													  hide-details :label="$t('plugins.flexibleLayouts.properties.boolOn')" />
									</v-col>
									<v-col cols="6">
										<v-text-field persistent-placeholder v-model="draft.boolOff" density="compact" variant="outlined"
													  hide-details :label="$t('plugins.flexibleLayouts.properties.boolOff')" />
									</v-col>
								</v-row>
								<div class="d-flex align-center mt-2 mb-1">
									<span class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.properties.valueMap") }}</span>
									<v-spacer />
									<v-btn size="x-small" variant="tonal" prepend-icon="mdi-plus" @click="addMapping">
										{{ $t("plugins.flexibleLayouts.conditions.add") }}
									</v-btn>
								</div>
								<div v-for="(m, mi) in (draft.map ?? [])" :key="mi" class="d-flex ga-2 mb-1 align-center">
									<v-text-field persistent-placeholder v-model="m.value" density="compact" variant="outlined" hide-details
												  :label="$t('plugins.flexibleLayouts.properties.mapValue')" />
									<v-text-field persistent-placeholder v-model="m.text" density="compact" variant="outlined" hide-details
												  :label="$t('plugins.flexibleLayouts.properties.mapText')" />
									<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.delete')" icon="mdi-delete" size="x-small" variant="text" color="error" @click="draft.map.splice(mi, 1)" />
								</div>
							</v-expansion-panel-text>
						</v-expansion-panel>
					</v-expansion-panels>
				</template>

				<!-- Text / image / spacer -->
				<template v-else-if="draft.type === 'label'">
					<v-select persistent-placeholder v-model="draft.variant" :items="variantOptions" class="mb-2" density="compact"
							  variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.variant')" />
					<v-textarea persistent-placeholder v-if="draft.variant === 'text' || draft.variant === 'heading'"
								v-model="draft.content" class="mb-2" density="compact" variant="outlined"
								hide-details rows="2" auto-grow
								:label="$t('plugins.flexibleLayouts.properties.text')" />
					<template v-else-if="draft.variant === 'image'">
						<v-btn-toggle :model-value="draft.imageSource ?? 'url'" density="compact" variant="outlined" divided
									  mandatory class="mb-2 d-flex" @update:model-value="onLabelImageSourceChange">
							<v-btn value="url" size="small" class="flex-grow-1" prepend-icon="mdi-web">
								{{ $t("plugins.flexibleLayouts.background.sourceUrl") }}
							</v-btn>
							<v-btn value="sd" size="small" class="flex-grow-1" prepend-icon="mdi-sd">
								{{ $t("plugins.flexibleLayouts.background.sourceSd") }}
							</v-btn>
						</v-btn-toggle>
						<v-text-field persistent-placeholder v-if="(draft.imageSource ?? 'url') === 'url'" v-model="draft.content"
									  class="mb-2" density="compact" variant="outlined" hide-details
									  :label="$t('plugins.flexibleLayouts.properties.imageUrl')" />
						<div v-else class="d-flex ga-1 align-center mb-2">
							<v-text-field :model-value="draft.imagePath" class="flex-grow-1" density="compact" variant="outlined"
										  hide-details readonly :label="$t('plugins.flexibleLayouts.properties.imagePath')"
										  :placeholder="$t('plugins.flexibleLayouts.sdImage.none')" />
							<v-btn size="small" variant="tonal" prepend-icon="mdi-folder-image" @click="labelImagePickerOpen = true">
								{{ $t("plugins.flexibleLayouts.sdImage.choose") }}
							</v-btn>
						</div>
						<SdImagePicker v-model="labelImagePickerOpen" @pick="onLabelImagePicked" />
					</template>
					<v-select persistent-placeholder v-if="draft.variant !== 'spacer'" v-model="draft.align" :items="alignOptions"
							  class="mb-2" density="compact" variant="outlined" hide-details
							  :label="$t('plugins.flexibleLayouts.properties.align')" />
					<ColorSelect v-if="draft.variant === 'text' || draft.variant === 'heading'"
							  v-model="draft.color" density="compact" variant="outlined"
							  hide-details :label="$t('plugins.flexibleLayouts.properties.color')" />
				</template>

				<!-- Input / variable -->
				<template v-else-if="draft.type === 'input'">
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined"
								  hide-details :label="$t('plugins.flexibleLayouts.properties.label')" />
					<v-select persistent-placeholder v-model="draft.mode" :items="inputModeOptions" class="mb-2" density="compact"
							  variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.inputMode')" />
					<v-text-field persistent-placeholder v-if="draft.mode === 'command'" v-model="draft.commandTemplate" class="mb-2"
								  density="compact" variant="outlined" hide-details
								  :label="$t('plugins.flexibleLayouts.properties.commandTemplate')"
								  :hint="$t('plugins.flexibleLayouts.properties.commandTemplateHint')" persistent-hint />
					<v-combobox persistent-placeholder v-else v-model="draft.globalName" :items="liveGlobalNames" class="mb-2"
								density="compact" variant="outlined" hide-details prefix="global."
								:label="$t('plugins.flexibleLayouts.properties.globalName')"
								@update:model-value="onInputGlobalPicked" />
					<v-select persistent-placeholder v-model="draft.inputKind" :items="inputKindOptions" class="mb-2" density="compact"
							  variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.inputKind')" />
					<ColorSelect v-model="draft.color" density="compact" variant="outlined"
							  hide-details :label="$t('plugins.flexibleLayouts.properties.color')" />
				</template>

				<!-- Live chart -->
				<template v-else-if="draft.type === 'chart'">
					<v-text-field persistent-placeholder v-model="draft.title" class="mb-2" density="compact" variant="outlined"
								  hide-details :label="$t('plugins.flexibleLayouts.properties.label')" />
					<div class="d-flex align-center mb-1">
						<span class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.properties.series") }}</span>
						<v-spacer />
						<v-btn size="x-small" variant="tonal" prepend-icon="mdi-plus" @click="addSeries">
							{{ $t("plugins.flexibleLayouts.conditions.add") }}
						</v-btn>
					</div>
					<v-sheet v-for="(s, i) in draft.series" :key="i" border rounded class="pa-2 mb-2">
						<div class="d-flex ga-2 align-center">
							<OmPathField v-model="s.omPath" class="flex-grow-1"
										 :label="$t('plugins.flexibleLayouts.properties.omPath')" />
							<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.delete')" icon="mdi-delete" size="small" variant="text" color="error" @click="draft.series.splice(i, 1)" />
						</div>
						<div class="d-flex ga-2 mt-2">
							<v-text-field persistent-placeholder v-model="s.label" density="compact" variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.properties.label')" />
							<ColorSelect v-model="s.color" density="compact" variant="outlined"
									  hide-details style="max-width: 180px"
									  :label="$t('plugins.flexibleLayouts.properties.color')" />
						</div>
						<v-btn-toggle :model-value="s.axis ?? 'left'" mandatory density="compact" variant="outlined" divided class="mt-2"
									  :aria-label="$t('plugins.flexibleLayouts.properties.seriesAxis')"
									  @update:model-value="(v: string) => { s.axis = v === 'right' ? 'right' : undefined; }">
							<v-btn value="left" size="small">{{ $t("plugins.flexibleLayouts.properties.axisLeft") }}</v-btn>
							<v-btn value="right" size="small">{{ $t("plugins.flexibleLayouts.properties.axisRight") }}</v-btn>
						</v-btn-toggle>
					</v-sheet>
					<v-row dense>
						<v-col cols="6">
							<v-text-field persistent-placeholder v-model.number="draft.windowSeconds" type="number" density="compact"
										  variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.properties.windowSeconds')" />
						</v-col>
						<v-col cols="6">
							<v-text-field persistent-placeholder v-model.number="draft.intervalMs" type="number" density="compact"
										  variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.properties.intervalMs')" />
						</v-col>
						<v-col cols="6">
							<v-text-field persistent-placeholder v-model.number="draft.min" type="number" density="compact" variant="outlined"
										  hide-details :label="$t('plugins.flexibleLayouts.properties.min')" />
						</v-col>
						<v-col cols="6">
							<v-text-field persistent-placeholder v-model.number="draft.max" type="number" density="compact" variant="outlined"
										  hide-details :label="$t('plugins.flexibleLayouts.properties.max')" />
						</v-col>
						<template v-if="chartHasRightAxis">
							<v-col cols="6">
								<v-text-field persistent-placeholder v-model.number="draft.rightMin" type="number" density="compact" variant="outlined"
											  hide-details :label="$t('plugins.flexibleLayouts.properties.rightMin')" />
							</v-col>
							<v-col cols="6">
								<v-text-field persistent-placeholder v-model.number="draft.rightMax" type="number" density="compact" variant="outlined"
											  hide-details :label="$t('plugins.flexibleLayouts.properties.rightMax')" />
							</v-col>
							<v-col cols="12">
								<v-text-field persistent-placeholder v-model="draft.rightLabel" density="compact" variant="outlined" hide-details
											  :label="$t('plugins.flexibleLayouts.properties.rightLabel')" />
							</v-col>
						</template>
						<v-col cols="6">
							<v-text-field persistent-placeholder v-model="draft.xLabel" density="compact" variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.properties.xLabel')" />
						</v-col>
						<v-col cols="6">
							<v-text-field persistent-placeholder v-model="draft.yLabel" density="compact" variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.properties.yLabel')" />
						</v-col>
					</v-row>
					<div class="text-caption text-medium-emphasis mt-1">
						{{ $t("plugins.flexibleLayouts.properties.autoScaleHint") }}
					</div>
				</template>

				<!-- Web embed -->
				<template v-else-if="draft.type === 'web'">
					<v-text-field persistent-placeholder v-model="draft.url" density="compact" variant="outlined" hide-details
								  :label="$t('plugins.flexibleLayouts.properties.url')" placeholder="https://…" />
					<v-alert type="info" variant="tonal" density="compact" class="mt-2">
						<div class="text-caption" v-html="urlFormatsHtml" />
						<div class="text-caption mt-1">{{ $t("plugins.flexibleLayouts.properties.webEmbedNote") }}</div>
					</v-alert>
				</template>

				<!-- Pronterface-style jog control -->
				<template v-else-if="draft.type === 'jog'">
					<div class="text-caption text-medium-emphasis mb-2">
						{{ $t("plugins.flexibleLayouts.jog.configHint") }}
					</div>
					<v-text-field persistent-placeholder v-model="draft.title" class="mb-2" density="compact" variant="outlined" hide-details
								  clearable :label="$t('plugins.flexibleLayouts.jog.titleField')" />
					<v-row dense>
						<v-col cols="4">
							<v-text-field persistent-placeholder v-model="draft.xAxis" density="compact" variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.jog.xAxis')" />
						</v-col>
						<v-col cols="4">
							<v-text-field persistent-placeholder v-model="draft.yAxis" density="compact" variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.jog.yAxis')" />
						</v-col>
						<v-col cols="4">
							<v-text-field persistent-placeholder v-model="draft.zAxis" density="compact" variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.jog.zAxis')" />
						</v-col>
					</v-row>
					<v-select v-model="draft.layout" class="mt-2" :items="jogLayoutItems" item-title="title" item-value="value" density="compact" variant="outlined"
							  hide-details :label="$t('plugins.flexibleLayouts.jog.layout')" />
					<template v-if="draft.layout === 'pad'">
						<v-text-field persistent-placeholder v-model="padStepsText" class="mt-2" density="compact" variant="outlined" hide-details
									  :label="$t('plugins.flexibleLayouts.jog.padSteps')" :hint="$t('plugins.flexibleLayouts.jog.padStepsHint')" persistent-hint />
					</template>
					<template v-else>
						<v-text-field persistent-placeholder v-model="xyStepsText" class="mt-2" density="compact" variant="outlined" hide-details
									  :label="$t('plugins.flexibleLayouts.jog.xySteps')"
									  :hint="$t('plugins.flexibleLayouts.jog.stepsHint')" persistent-hint />
						<v-text-field persistent-placeholder v-model="zStepsText" class="mt-2" density="compact" variant="outlined" hide-details
									  :label="$t('plugins.flexibleLayouts.jog.zSteps')" />
					</template>
					<v-row dense class="mt-1">
						<v-col cols="4">
							<v-text-field persistent-placeholder v-model.number="draft.xFeedrate" type="number" density="compact"
										  variant="outlined" hide-details suffix="mm/min"
										  :label="$t('plugins.flexibleLayouts.jog.axisFeed', { axis: draft.xAxis || 'X' })" />
						</v-col>
						<v-col cols="4">
							<v-text-field persistent-placeholder v-model.number="draft.yFeedrate" type="number" density="compact"
										  variant="outlined" hide-details suffix="mm/min"
										  :label="$t('plugins.flexibleLayouts.jog.axisFeed', { axis: draft.yAxis || 'Y' })" />
						</v-col>
						<v-col cols="4">
							<v-text-field persistent-placeholder v-model.number="draft.zFeedrate" type="number" density="compact"
										  variant="outlined" hide-details suffix="mm/min"
										  :label="$t('plugins.flexibleLayouts.jog.axisFeed', { axis: draft.zAxis || 'Z' })" />
						</v-col>
					</v-row>
					<ColorSelect v-model="draft.color" class="mt-2" density="compact"
							  variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" />
					<v-row dense class="mt-1">
						<v-col cols="6"><v-switch v-model="draft.showZ" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.showZ')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.showHome" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.showHome')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.showFeedrate" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.showFeedrate')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.showMotorsOff" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.showMotorsOff')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.invertX" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.invertX')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.invertY" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.invertY')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.invertZ" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.invertZ')" /></v-col>
					</v-row>
				</template>

				<!-- 8-arm octopus jog control -->
				<template v-else-if="draft.type === 'octopusJog'">
					<div class="text-caption text-medium-emphasis mb-2">
						{{ $t("plugins.flexibleLayouts.jog.configHint") }}
					</div>
					<v-text-field persistent-placeholder v-model="draft.title" class="mb-2" density="compact" variant="outlined" hide-details
								  clearable :label="$t('plugins.flexibleLayouts.jog.titleField')" />
					<v-row dense>
						<v-col cols="4">
							<v-text-field persistent-placeholder v-model="draft.xAxis" density="compact" variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.jog.xAxis')" />
						</v-col>
						<v-col cols="4">
							<v-text-field persistent-placeholder v-model="draft.yAxis" density="compact" variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.jog.yAxis')" />
						</v-col>
						<v-col cols="4">
							<v-text-field persistent-placeholder v-model="draft.zAxis" density="compact" variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.jog.zAxis')" />
						</v-col>
					</v-row>
					<v-text-field persistent-placeholder v-model="xyStepsText" class="mt-2" density="compact" variant="outlined" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.xySteps')"
								  :hint="$t('plugins.flexibleLayouts.jog.stepsHint')" persistent-hint />
					<v-text-field persistent-placeholder v-model="zStepsText" class="mt-2" density="compact" variant="outlined" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.zSteps')" />
					<v-row dense class="mt-1">
						<v-col cols="4">
							<v-text-field persistent-placeholder v-model.number="draft.xFeedrate" type="number" density="compact"
										  variant="outlined" hide-details suffix="mm/min"
										  :label="$t('plugins.flexibleLayouts.jog.axisFeed', { axis: draft.xAxis || 'X' })" />
						</v-col>
						<v-col cols="4">
							<v-text-field persistent-placeholder v-model.number="draft.yFeedrate" type="number" density="compact"
										  variant="outlined" hide-details suffix="mm/min"
										  :label="$t('plugins.flexibleLayouts.jog.axisFeed', { axis: draft.yAxis || 'Y' })" />
						</v-col>
						<v-col cols="4">
							<v-text-field persistent-placeholder v-model.number="draft.zFeedrate" type="number" density="compact"
										  variant="outlined" hide-details suffix="mm/min"
										  :label="$t('plugins.flexibleLayouts.jog.axisFeed', { axis: draft.zAxis || 'Z' })" />
						</v-col>
					</v-row>
					<ColorSelect v-model="draft.color" class="mt-2" density="compact"
							  variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" />
					<v-row dense class="mt-1">
						<v-col cols="6"><v-switch v-model="draft.showZ" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.showZ')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.showHome" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.showHome')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.showFeedrate" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.showFeedrate')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.showMotorsOff" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.showMotorsOff')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.showDiagonals" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.octopusJog.showDiagonals')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.showDistanceBullets" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.octopusJog.showDistanceBullets')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.showDro" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.octopusJog.showDro')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.invertX" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.invertX')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.invertY" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.invertY')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.invertZ" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.jog.invertZ')" /></v-col>
					</v-row>
				</template>

				<!-- NeoPixel / LED strip -->
				<template v-else-if="draft.type === 'neopixel'">
					<v-text-field persistent-placeholder v-model="draft.title" class="mb-2" density="compact" variant="outlined" hide-details
								  clearable :label="$t('plugins.flexibleLayouts.neopixel.titleField')" />
					<v-select persistent-placeholder v-model="draft.stripMode" :items="stripModeOptions" class="mb-2" density="compact"
							  variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.neopixel.stripMode')" />
					<v-select persistent-placeholder v-if="draft.stripMode === 'fixed'" v-model.number="draft.stripIndex" :items="stripIndexItems"
							  class="mb-2" density="compact" variant="outlined" hide-details
							  :label="$t('plugins.flexibleLayouts.neopixel.stripIndex')" />
					<v-row dense>
						<v-col cols="6">
							<v-text-field persistent-placeholder v-model.number="draft.ledCount" type="number" :min="1" density="compact"
										  variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.neopixel.count')" />
						</v-col>
						<v-col cols="6">
							<ColorSelect v-model="draft.color" density="compact" variant="outlined"
									  hide-details :label="$t('plugins.flexibleLayouts.properties.color')" />
						</v-col>
					</v-row>
					<div class="d-flex flex-wrap ga-x-4 mt-1">
						<v-switch v-model="draft.showPerLed" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.neopixel.showPerLed')" />
						<v-switch v-model="draft.showCount" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.neopixel.showCount')" />
					</div>
				</template>

				<!-- Globals -->
				<template v-else-if="draft.type === 'globals'">
					<v-text-field persistent-placeholder v-model="draft.title" class="mb-2" density="compact" variant="outlined" hide-details
								  clearable :label="$t('plugins.flexibleLayouts.globals.titleField')" />
					<v-select persistent-placeholder v-model="draft.mode" :items="globalsModeOptions" class="mb-2" density="compact"
							  variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.globals.mode')" />
					<v-combobox persistent-placeholder v-if="draft.mode === 'list'" v-model="draft.names" :items="liveGlobalNames" multiple
								chips closable-chips clearable density="compact" variant="outlined" hide-details
								class="mb-2" :label="$t('plugins.flexibleLayouts.globals.names')"
								:hint="$t('plugins.flexibleLayouts.globals.namesHint')" persistent-hint />
					<div class="d-flex flex-wrap ga-x-4 mt-1">
						<v-switch v-model="draft.allowEdit" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.globals.allowEdit')" />
						<v-switch v-if="draft.mode !== 'list'" v-model="draft.showSearch" color="primary" density="compact"
								  hide-details :label="$t('plugins.flexibleLayouts.globals.showSearch')" />
					</div>
				</template>

				<!-- Slider -->
				<template v-else-if="draft.type === 'slider'">
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined" hide-details
								  :label="$t('plugins.flexibleLayouts.properties.label')" />
					<v-text-field persistent-placeholder v-model="draft.command" class="mb-2" density="compact" variant="outlined" hide-details
								  label="Command" placeholder="M106 P0 S{value}"
								  :hint="$t('plugins.flexibleLayouts.properties.codeHint')" />
					<OmPathField v-model="draft.omPath" class="mb-2"
								 :label="$t('plugins.flexibleLayouts.slider.omPath')" />
					<v-row dense>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.min" type="number" density="compact" variant="outlined" hide-details label="Min" /></v-col>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.max" type="number" density="compact" variant="outlined" hide-details label="Max" /></v-col>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.step" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.slider.step')" /></v-col>
						<v-col cols="3"><v-text-field v-model.number="draft.precision" type="number" :min="0" density="compact" variant="outlined" hide-details persistent-placeholder :label="$t('plugins.flexibleLayouts.properties.precision')">
							<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.properties.precisionHelp')" /></template>
						</v-text-field></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.scale" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.slider.scale')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.offset" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.slider.offset')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model="draft.unit" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.unit')" /></v-col>
					</v-row>
					<ColorSelect v-model="draft.color" class="mt-2" density="compact" variant="outlined"
							  hide-details :label="$t('plugins.flexibleLayouts.properties.color')" />
					<v-switch v-model="draft.live" color="primary" density="compact" hide-details class="mt-1"
							  :label="$t('plugins.flexibleLayouts.slider.live')" />
				</template>

				<!-- Toggle -->
				<template v-else-if="draft.type === 'toggle'">
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined" hide-details
								  :label="$t('plugins.flexibleLayouts.properties.label')" />
					<v-text-field persistent-placeholder v-model="draft.onCommand" class="mb-2" density="compact" variant="outlined" hide-details
								  :label="$t('plugins.flexibleLayouts.toggle.onCommand')" placeholder="M80" />
					<v-text-field persistent-placeholder v-model="draft.offCommand" class="mb-2" density="compact" variant="outlined" hide-details
								  :label="$t('plugins.flexibleLayouts.toggle.offCommand')" placeholder="M81" />
					<OmPathField v-model="draft.omPath" class="mb-2"
								 :label="$t('plugins.flexibleLayouts.toggle.omPath')" />
					<v-row dense>
						<v-col cols="6"><v-select persistent-placeholder v-model="draft.variant" :items="toggleVariantOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.toggle.variant')" /></v-col>
						<v-col cols="6"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-row v-if="draft.variant === 'button'" dense class="mt-1">
						<v-col cols="12">
							<v-select persistent-placeholder v-model="iconPos" :items="iconPositionOptions" density="compact" variant="outlined" hide-details
									  :label="$t('plugins.flexibleLayouts.properties.iconPosition')" />
						</v-col>
					</v-row>
					<v-row v-else dense class="mt-1">
						<v-col cols="6"><ColorSelect v-model="draft.offColor" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.toggle.offColor')" /></v-col>
						<v-col cols="6">
							<v-select persistent-placeholder v-model="draft.labelPosition" :items="toggleLabelPositionOptions" density="compact" variant="outlined" hide-details
									  :label="$t('plugins.flexibleLayouts.toggle.labelPosition')" />
						</v-col>
					</v-row>
					<v-select persistent-placeholder v-if="(draft.action ?? 'gcode') === 'gcode' && !draft.confirm" :model-value="draft.repeatPerSec ?? 0"
							  :items="repeatItems" density="compact" variant="outlined" class="mt-2" :label="$t('plugins.flexibleLayouts.properties.repeat')"
							  :hint="$t('plugins.flexibleLayouts.properties.repeatHint')" persistent-hint
							  @update:model-value="draft.repeatPerSec = $event || undefined" />
					<HotkeyField v-model="draft.hotkey" :taken="takenHotkeys" class="mt-3" />
					<v-switch v-if="draft.hotkey" v-model="draft.hotkeyBadge" color="primary" hide-details density="compact"
							  :label="$t('plugins.flexibleLayouts.hotkey.badge')" />
					<v-switch v-if="hapticsAvailable" v-model="draft.haptic" color="primary" hide-details density="compact"
							  :label="$t('plugins.flexibleLayouts.sound.hapticTap')" />
				</template>

				<!-- Stepper -->
				<template v-else-if="draft.type === 'stepper'">
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined" hide-details
								  :label="$t('plugins.flexibleLayouts.properties.label')" />
					<v-select persistent-placeholder v-model="draft.mode" :items="stepperModeOptions" class="mb-2" density="compact" variant="outlined"
							  hide-details :label="$t('plugins.flexibleLayouts.stepper.mode')" />
					<v-text-field persistent-placeholder v-model="draft.command" class="mb-2" density="compact" variant="outlined" hide-details
								  label="Command" placeholder="M290 Z{value}"
								  :hint="$t('plugins.flexibleLayouts.stepper.commandHint')" persistent-hint />
					<OmPathField v-model="draft.omPath" class="mb-2"
								 :label="$t('plugins.flexibleLayouts.stepper.omPath')" />
					<v-row dense>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.step" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.slider.step')" /></v-col>
						<!-- persistent-placeholder: min/max have no default value (unlike step/precision, which
							 always start pre-filled), so without this their labels sit in the "resting" centred
							 position instead of floating - a visibly shorter, mismatched row height next to their
							 siblings, which is what actually caused the "breaks into the row above" report. -->
						<v-col cols="3"><v-text-field v-model.number="draft.min" type="number" density="compact" variant="outlined" hide-details persistent-placeholder label="Min" /></v-col>
						<v-col cols="3"><v-text-field v-model.number="draft.max" type="number" density="compact" variant="outlined" hide-details persistent-placeholder label="Max" /></v-col>
						<v-col cols="3"><v-text-field v-model.number="draft.precision" type="number" :min="0" density="compact" variant="outlined" hide-details persistent-placeholder :label="$t('plugins.flexibleLayouts.stepper.precision')">
							<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.properties.precisionHelp')" /></template>
						</v-text-field></v-col>
					</v-row>
					<v-row dense class="mt-2">
						<v-col cols="6"><v-text-field persistent-placeholder v-model="draft.unit" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.unit')" /></v-col>
						<v-col cols="6"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-row dense class="mt-2">
						<v-col cols="6">
							<v-text-field persistent-placeholder v-model="draft.plusIcon" density="compact" variant="outlined" hide-details
										  prepend-inner-icon="mdi-plus" :label="$t('plugins.flexibleLayouts.stepper.plusIcon')"
										  placeholder="mdi-plus" />
						</v-col>
						<v-col cols="6">
							<v-text-field persistent-placeholder v-model="draft.minusIcon" density="compact" variant="outlined" hide-details
										  prepend-inner-icon="mdi-minus" :label="$t('plugins.flexibleLayouts.stepper.minusIcon')"
										  placeholder="mdi-minus" />
						</v-col>
					</v-row>
					<v-switch v-model="draft.showValue" color="primary" density="compact" hide-details class="mt-2"
							  :label="$t('plugins.flexibleLayouts.stepper.showValue')" />
				</template>

				<!-- Progress bar -->
				<template v-else-if="draft.type === 'progress'">
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined" hide-details
								  :label="$t('plugins.flexibleLayouts.properties.label')" />
					<OmPathField v-model="draft.omPath" class="mb-2" :label="$t('plugins.flexibleLayouts.progress.omPath')" />
					<OmPathField v-model="draft.maxPath" class="mb-2" :label="$t('plugins.flexibleLayouts.progress.maxPath')" />
					<v-row dense>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.min" type="number" density="compact" variant="outlined" hide-details label="Min" /></v-col>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.max" type="number" density="compact" variant="outlined" hide-details label="Max" /></v-col>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.scale" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.slider.scale')" /></v-col>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.precision" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.precision')">
							<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.properties.precisionHelp')" /></template>
						</v-text-field></v-col>
					</v-row>
					<div class="d-flex flex-wrap ga-x-4 mt-1 align-center">
						<v-switch v-model="draft.showValue" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.progress.showValue')" />
						<ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details style="max-width:11rem" :label="$t('plugins.flexibleLayouts.properties.color')" />
					</div>
				</template>

				<!-- Status indicator -->
				<template v-else-if="draft.type === 'status'">
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" />
					<OmPathField v-model="draft.omPath" class="mb-2" :label="$t('plugins.flexibleLayouts.status.omPath')" />
					<div class="d-flex align-center mb-1">
						<span class="text-title-small">{{ $t("plugins.flexibleLayouts.status.states") }}</span>
						<v-spacer />
						<v-btn size="x-small" variant="tonal" prepend-icon="mdi-plus" @click="addStatusState">{{ $t("plugins.flexibleLayouts.conditions.add") }}</v-btn>
					</div>
					<v-sheet v-for="(s, i) in draft.states" :key="i" border rounded class="pa-2 mb-2">
						<div class="d-flex ga-2">
							<v-select persistent-placeholder v-model="s.operator" :items="operatorOptions" density="compact" variant="outlined" hide-details style="max-width:130px" :label="$t('plugins.flexibleLayouts.conditions.operator')" />
							<v-text-field persistent-placeholder v-if="needsValue(s.operator)" v-model="s.value" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.conditions.value')" />
							<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.delete')" icon="mdi-delete" size="small" variant="text" color="error" @click="draft.states.splice(i, 1)" />
						</div>
						<div class="d-flex ga-2 mt-2">
							<v-text-field persistent-placeholder v-model="s.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" />
							<v-text-field persistent-placeholder v-model="s.icon" density="compact" variant="outlined" hide-details label="mdi-…" style="max-width:9rem" />
							<ColorSelect v-model="s.color" density="compact" variant="outlined" hide-details style="max-width:9rem" :label="$t('plugins.flexibleLayouts.properties.color')" />
						</div>
					</v-sheet>
					<v-row dense>
						<v-col cols="6"><v-text-field persistent-placeholder v-model="draft.defaultLabel" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.status.defaultLabel')" /></v-col>
						<v-col cols="6"><ColorSelect v-model="draft.defaultColor" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.status.defaultColor')" /></v-col>
					</v-row>
				</template>

				<!-- Alert banner -->
				<template v-else-if="draft.type === 'alert'">
					<v-text-field persistent-placeholder v-model="draft.message" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.alert.message')" />
					<OmPathField v-model="draft.omPath" class="mb-2" :label="$t('plugins.flexibleLayouts.alert.omPath')" />
					<div class="d-flex ga-2 mb-2">
						<v-select persistent-placeholder v-model="draft.operator" :items="operatorOptions" density="compact" variant="outlined" hide-details style="max-width:150px" :label="$t('plugins.flexibleLayouts.conditions.operator')" />
						<v-text-field persistent-placeholder v-if="needsValue(draft.operator)" v-model="draft.value" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.conditions.value')" />
					</div>
					<v-row dense>
						<v-col cols="6"><v-select persistent-placeholder v-model="draft.severity" :items="severityOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.alert.severity')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model="draft.icon" density="compact" variant="outlined" hide-details label="mdi-…" /></v-col>
					</v-row>
					<CueSelect v-model:cue="draft.sound" v-model:repeat="draft.soundRepeat" show-repeat class="mt-2"
							   :label="$t('plugins.flexibleLayouts.alert.sound')" />
				</template>

				<!-- Webcam -->
				<template v-else-if="draft.type === 'webcam'">
					<v-text-field persistent-placeholder v-model="draft.url" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.webcam.url')" placeholder="http://…/webcam/?action=snapshot" />
					<v-row dense>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.refreshMs" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.webcam.refreshMs')" /></v-col>
						<v-col cols="4"><v-select persistent-placeholder v-model="draft.fit" :items="fitOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.webcam.fit')" /></v-col>
						<v-col cols="4" class="d-flex align-center"><v-switch v-model="draft.fullscreen" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.webcam.fullscreen')" /></v-col>
					</v-row>
				</template>

				<!-- Tool alignment -->
				<template v-else-if="draft.type === 'toolAlign'">
					<v-text-field persistent-placeholder v-model="draft.url" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.webcam.url')" placeholder="http://…/webcam/?action=stream" />
					<v-row dense>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.refreshMs" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.webcam.refreshMs')" /></v-col>
						<v-col cols="6"><v-select persistent-placeholder v-model="draft.fit" :items="fitOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.webcam.fit')" /></v-col>
					</v-row>
					<div class="text-caption text-medium-emphasis mb-1 mt-2">{{ $t("plugins.flexibleLayouts.toolAlign.overlayHeading") }}</div>
					<v-row dense>
						<v-col cols="6"><v-select persistent-placeholder v-model="draft.overlay" :items="overlayOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.toolAlign.overlay')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model="draft.overlayColor" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.toolAlign.overlayColor')" placeholder="#39FF14" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.overlayX" type="number" density="compact" variant="outlined" hide-details suffix="%" :label="$t('plugins.flexibleLayouts.toolAlign.centreX')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.overlayY" type="number" density="compact" variant="outlined" hide-details suffix="%" :label="$t('plugins.flexibleLayouts.toolAlign.centreY')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.overlaySize" type="number" density="compact" variant="outlined" hide-details suffix="px" :label="$t('plugins.flexibleLayouts.toolAlign.ringSize')" /></v-col>
					</v-row>
					<div class="text-caption text-medium-emphasis mb-1 mt-2">{{ $t("plugins.flexibleLayouts.toolAlign.jogHeading") }}</div>
					<v-row dense>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.jogStep" type="number" step="0.01" density="compact" variant="outlined" hide-details suffix="mm" :label="$t('plugins.flexibleLayouts.toolAlign.jogStep')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.jogFeed" type="number" density="compact" variant="outlined" hide-details suffix="mm/min" :label="$t('plugins.flexibleLayouts.toolAlign.jogFeed')" /></v-col>
					</v-row>

					<div class="text-caption text-medium-emphasis mb-1 mt-2">{{ $t("plugins.flexibleLayouts.toolAlign.zHeading") }}</div>
					<v-switch v-model="draft.enableZ" color="primary" density="compact" hide-details
							  :label="$t('plugins.flexibleLayouts.toolAlign.enableZ')" />
					<v-text-field persistent-placeholder v-if="draft.enableZ" v-model="draft.zProbeCommand" class="mt-1" density="compact" variant="outlined"
								  hide-details clearable :label="$t('plugins.flexibleLayouts.toolAlign.zProbeCommand')"
								  placeholder="G30 S-1" :hint="$t('plugins.flexibleLayouts.toolAlign.zProbeHint')" persistent-hint />

					<div class="text-caption text-medium-emphasis mb-1 mt-3">{{ $t("plugins.flexibleLayouts.toolAlign.cameraHeading") }}</div>
					<div class="text-caption text-medium-emphasis mb-1">{{ $t("plugins.flexibleLayouts.toolAlign.cameraConfigHint") }}</div>
					<v-row dense>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.cameraX" type="number" density="compact" variant="outlined" hide-details clearable label="X" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.cameraY" type="number" density="compact" variant="outlined" hide-details clearable label="Y" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.cameraZ" type="number" density="compact" variant="outlined" hide-details clearable label="Z" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.travelFeed" type="number" density="compact" variant="outlined" hide-details suffix="mm/min" :label="$t('plugins.flexibleLayouts.toolAlign.travelFeed')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.safeZ" type="number" density="compact" variant="outlined" hide-details clearable suffix="mm" :label="$t('plugins.flexibleLayouts.toolAlign.safeZ')" /></v-col>
					</v-row>
					<v-switch v-model="draft.useG53" color="primary" density="compact" hide-details
							  :label="$t('plugins.flexibleLayouts.toolAlign.useG53')" />
					<div class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.toolAlign.useG53Hint") }}</div>

					<div class="text-caption text-medium-emphasis mb-1 mt-3">{{ $t("plugins.flexibleLayouts.toolAlign.hooksHeading") }}</div>
					<v-text-field persistent-placeholder v-model="draft.startCommand" class="mb-2" density="compact" variant="outlined" hide-details clearable
								  :label="$t('plugins.flexibleLayouts.toolAlign.startCommand')" placeholder="G28" />
					<v-text-field persistent-placeholder v-model="draft.finishCommand" class="mb-2" density="compact" variant="outlined" hide-details clearable
								  :label="$t('plugins.flexibleLayouts.toolAlign.finishCommand')" placeholder="T-1" />
					<v-text-field persistent-placeholder v-model="draft.saveCommand" density="compact" variant="outlined" hide-details clearable
								  :label="$t('plugins.flexibleLayouts.toolAlign.saveCommand')" placeholder="M500"
								  :hint="$t('plugins.flexibleLayouts.toolAlign.saveHint')" persistent-hint />
				</template>

				<!-- Macro grid -->
				<template v-else-if="draft.type === 'macros'">
					<v-text-field persistent-placeholder v-model="draft.folder" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.macros.folder')" placeholder="0:/macros" />
					<v-row dense>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.columns" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.macros.columns')" /></v-col>
						<v-col cols="6"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-switch v-model="draft.confirm" color="primary" density="compact" hide-details class="mt-1" :label="$t('plugins.flexibleLayouts.macros.confirm')" />
					<v-switch v-model="draft.hideBak" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.macros.hideBak')" />
					<v-row dense class="mt-1">
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.rowHeight" type="number" :min="0" density="compact" variant="outlined" hide-details clearable suffix="px" :label="$t('plugins.flexibleLayouts.macros.rowHeight')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.textSize" type="number" :min="0" density="compact" variant="outlined" hide-details clearable suffix="px" :label="$t('plugins.flexibleLayouts.macros.textSize')" /></v-col>
					</v-row>
				</template>

				<!-- Mini console -->
				<template v-else-if="draft.type === 'console'">
					<div class="d-flex align-center mb-2">
						<v-switch v-model="draft.showInput" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.console.showInput')" />
					</div>
					<v-text-field v-if="draft.showInput !== false" persistent-placeholder v-model="draft.placeholder" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.console.placeholderLabel')" />
					<ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" />
				</template>

				<!-- Console input (split) -->
				<template v-else-if="draft.type === 'consoleInput'">
					<v-text-field persistent-placeholder v-model="draft.placeholder" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.console.placeholderLabel')" />
				</template>

				<!-- Heater -->
				<template v-else-if="draft.type === 'heater'">
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" />
					<OmPathField v-model="draft.omPath" class="mb-2" :label="$t('plugins.flexibleLayouts.heater.omPath')" />
					<v-text-field persistent-placeholder v-model="draft.setCommand" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.heater.setCommand')" placeholder="M140 S{value}" />
					<v-text-field persistent-placeholder v-model="draft.offCommand" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.heater.offCommand')" placeholder="M140 S-273.15" />
					<v-row dense>
						<v-col cols="6"><v-text-field persistent-placeholder v-model="heaterPresetsText" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.heater.presets')" :hint="$t('plugins.flexibleLayouts.jog.stepsHint')" /></v-col>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.precision" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.precision')">
							<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.properties.precisionHelp')" /></template>
						</v-text-field></v-col>
						<v-col cols="3"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
				</template>

				<!-- Clock -->
				<template v-else-if="draft.type === 'clock'">
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" />
					<v-select persistent-placeholder v-model="draft.labelPosition" :items="labelPositionOptions" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.labelPosition')" />
					<v-row dense>
						<v-col cols="6"><v-select persistent-placeholder v-model="draft.mode" :items="clockModeOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.clock.mode')" /></v-col>
						<v-col cols="6"><v-select persistent-placeholder v-if="draft.mode === 'time'" v-model="draft.format" :items="clockFormatOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.clock.format')" /></v-col>
					</v-row>
				</template>

				<!-- Job thumbnail -->
				<template v-else-if="draft.type === 'thumbnail'">
					<v-text-field persistent-placeholder v-model="draft.title" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.jog.titleField')" />
					<v-row dense>
						<v-col cols="6"><v-select persistent-placeholder v-model="draft.source" :items="thumbnailSourceOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.thumbnail.source')" /></v-col>
						<v-col cols="6"><v-select persistent-placeholder v-model="draft.fit" :items="thumbnailFitOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.thumbnail.fit')" /></v-col>
					</v-row>
					<div v-if="draft.source === 'file'" class="d-flex ga-1 align-center mt-2">
						<v-text-field persistent-placeholder v-model="draft.path" class="flex-grow-1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.thumbnail.path')" placeholder="0:/gcodes/benchy.gcode" />
						<v-btn icon="mdi-file-find-outline" size="small" variant="tonal" density="comfortable" :title="$t('plugins.flexibleLayouts.filePicker.title')" @click="thumbnailPickerOpen = true" />
					</div>
					<GcodeFilePickerDialog v-model="thumbnailPickerOpen" @select="onThumbnailFileSelected" />
				</template>

				<!-- Multi-value table -->
				<template v-else-if="draft.type === 'table'">
					<v-text-field persistent-placeholder v-model="draft.title" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.jog.titleField')" />
					<div class="d-flex align-center mb-1">
						<span class="text-title-small">{{ $t("plugins.flexibleLayouts.table.rows") }}</span>
						<v-spacer />
						<v-btn size="x-small" variant="tonal" prepend-icon="mdi-plus" @click="addTableRow">{{ $t("plugins.flexibleLayouts.conditions.add") }}</v-btn>
					</div>
					<v-sheet v-for="(r, i) in draft.rows" :key="i" border rounded class="pa-2 mb-2">
						<div class="d-flex ga-2">
							<v-text-field persistent-placeholder v-model="r.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" style="max-width:9rem" />
							<OmPathField v-model="r.omPath" class="flex-grow-1" :label="$t('plugins.flexibleLayouts.conditions.omPath')" />
							<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.delete')" icon="mdi-delete" size="small" variant="text" color="error" @click="draft.rows.splice(i, 1)" />
						</div>
						<div class="d-flex ga-2 mt-2">
							<v-text-field persistent-placeholder v-model="r.unit" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.unit')" style="max-width:8rem" />
							<v-text-field persistent-placeholder v-model.number="r.precision" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.stepper.precision')" style="max-width:8rem">
								<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.properties.precisionHelp')" /></template>
							</v-text-field>
						</div>
					</v-sheet>
				</template>

				<!-- Extruder -->
				<template v-else-if="draft.type === 'extruder'">
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" />
					<v-text-field persistent-placeholder v-model="extruderAmountsText" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.extruder.amounts')" :hint="$t('plugins.flexibleLayouts.jog.stepsHint')" />
					<v-row dense>
						<v-col cols="6"><v-select persistent-placeholder v-model="draft.mode" :items="extruderModeOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.extruder.speedBy')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.tool" type="number" density="compact" variant="outlined" hide-details clearable :label="$t('plugins.flexibleLayouts.extruder.tool')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.feedrate" type="number" density="compact" variant="outlined" hide-details suffix="mm/min" :label="$t('plugins.flexibleLayouts.extruder.speed')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.flowRate" type="number" step="0.1" density="compact" variant="outlined" hide-details suffix="mm³/s" :label="$t('plugins.flexibleLayouts.extruder.flow')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.filamentDiameter" type="number" step="0.05" density="compact" variant="outlined" hide-details suffix="mm" :label="$t('plugins.flexibleLayouts.extruder.filamentDiameter')" /></v-col>
					</v-row>
					<ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details class="mt-1" :label="$t('plugins.flexibleLayouts.properties.color')" />
				</template>

				<!-- WCS -->
				<template v-else-if="draft.type === 'wcs'">
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" />
					<v-row dense>
						<v-col cols="6"><v-text-field persistent-placeholder v-model="wcsAxesText" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.wcs.axes')" /></v-col>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.precision" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.precision')" /></v-col>
						<v-col cols="3"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-switch v-model="draft.showMachine" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.wcs.showMachine')" />
					<v-switch v-model="draft.goto" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.wcs.showGoto')" />
				</template>

				<!-- WCS table -->
				<template v-else-if="draft.type === 'wcsTable'">
					<v-row dense>
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="4"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="8"><v-text-field persistent-placeholder v-model="wcsAxesText" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.wcs.axes')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.precision" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.precision')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="6" class="d-flex align-center"><v-switch v-model="draft.showCopy" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.wcsTable.showCopy')" /></v-col>
						<v-col cols="6" class="d-flex align-center"><v-switch v-model="draft.showRotation" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.wcsTable.showRotation')" /></v-col>
					</v-row>
					<div class="text-caption text-medium-emphasis mt-2 mb-1">{{ $t('plugins.flexibleLayouts.wcsTable.namesHelp') }}</div>
					<v-row dense>
						<v-col v-for="(code, i) in WCS_CODES" :key="code" cols="4">
							<v-text-field persistent-placeholder v-model="wcsNames[i].value" density="compact" variant="outlined" hide-details :label="code" />
						</v-col>
					</v-row>
				</template>

				<!-- Touch probe -->
				<template v-else-if="draft.type === 'probe'">
					<v-row dense>
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="4"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.diameter" type="number" :min="0.01" :step="0.01" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.probe.diameter')" /></v-col>
						<v-col cols="6" class="d-flex align-center"><v-switch v-model="draft.confirm" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.probe.confirmOpt')" /></v-col>
					</v-row>
					<v-select persistent-placeholder v-model="draft.ops" :items="probeOpsItems" multiple chips density="compact" variant="outlined" hide-details class="mt-2" :label="$t('plugins.flexibleLayouts.probe.opsLabel')" />
					<div class="text-caption text-medium-emphasis mt-2 mb-1">{{ $t('plugins.flexibleLayouts.probe.cmdHelp') }}</div>
					<v-text-field persistent-placeholder v-model="draft.zCmd" class="mb-1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.probe.opZ')" :placeholder="probeDefaults.z" />
					<v-text-field persistent-placeholder v-model="draft.xCmd" class="mb-1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.probe.opX')" :placeholder="probeDefaults.x" />
					<v-text-field persistent-placeholder v-model="draft.yCmd" class="mb-1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.probe.opY')" :placeholder="probeDefaults.y" />
					<v-text-field persistent-placeholder v-model="draft.cornerCmd" class="mb-1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.probe.opCorner')" :placeholder="probeDefaults.corner" />
					<v-text-field persistent-placeholder v-model="draft.centreCmd" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.probe.opCentre')" :placeholder="probeDefaults.centre" />
				</template>

				<!-- Bed mesh -->
				<template v-else-if="draft.type === 'bedMesh'">
					<v-row dense>
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="4"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="6"><v-text-field persistent-placeholder v-model="draft.fileName" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.bedMesh.file')" :placeholder="DEFAULT_HEIGHTMAP_FILE" /></v-col>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.probeIndex" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.bedMesh.probeIndex')" /></v-col>
						<v-col cols="3" class="d-flex align-center"><v-switch v-model="draft.confirm" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.probe.confirmOpt')" /></v-col>
					</v-row>
					<div class="text-caption text-medium-emphasis mt-2 mb-1">{{ $t('plugins.flexibleLayouts.bedMesh.cmdHelp') }}</div>
					<v-text-field persistent-placeholder v-model="draft.probeCmd" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.bedMesh.probeCmd')" :placeholder="DEFAULT_BED_MESH_PROBE_COMMAND" />
				</template>

				<!-- Bed tram -->
				<template v-else-if="draft.type === 'bedTram'">
					<v-row dense>
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="4"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.command" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.bedTram.command')" placeholder="G32" /></v-col>
						<v-col cols="4" class="d-flex align-center"><v-switch v-model="draft.confirm" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.probe.confirmOpt')" /></v-col>
					</v-row>
				</template>

				<!-- XYZ probe -->
				<template v-else-if="draft.type === 'xyzProbe'">
					<v-row dense>
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="4"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.endmillDiameter" type="number" :min="0.01" :step="0.01" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.xyzProbe.endmillDiameter')" /></v-col>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.probeIndex" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.bedMesh.probeIndex')" /></v-col>
						<v-col cols="3" class="d-flex align-center"><v-switch v-model="draft.confirm" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.probe.confirmOpt')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.plateWidth" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.xyzProbe.plateWidth')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.plateHeight" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.xyzProbe.plateHeight')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.plateThickness" type="number" :min="0.01" :step="0.01" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.xyzProbe.plateThickness')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.xOffset" type="number" :step="0.01" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.xyzProbe.xOffset')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.yOffset" type="number" :step="0.01" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.xyzProbe.yOffset')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.feedrate" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.xyzProbe.feedrate')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.searchMargin" type="number" :min="0.1" :step="0.5" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.xyzProbe.searchMargin')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model="draft.macroFolder" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.xyzProbe.macroFolder')" :placeholder="XYZ_PROBE_MACRO_FOLDER" /></v-col>
					</v-row>
					<div class="text-caption text-medium-emphasis mt-2">{{ $t('plugins.flexibleLayouts.xyzProbe.requirementsNote') }}</div>
				</template>

				<!-- Surfacing wizard: label/color/confirm here; the dimension fields are edited inline on
					 the widget itself per run (see SurfacingWidget.vue), these are just its starting defaults. -->
				<template v-else-if="draft.type === 'surfacing'">
					<v-row dense>
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="4"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.width" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.surfacing.width')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.height" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.surfacing.height')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.toolDiameter" type="number" :min="0.1" :step="0.1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.surfacing.toolDiameter')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.stepoverPercent" type="number" :min="1" :max="100" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.surfacing.stepover')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.depthPerPass" type="number" :min="0.01" :step="0.01" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.surfacing.depthPerPass')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.totalDepth" type="number" :min="0.01" :step="0.01" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.surfacing.totalDepth')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.clearance" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.surfacing.clearance')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.feed" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.surfacing.feed')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="6"><v-select persistent-placeholder v-model="draft.direction" :items="surfacingDirectionItems" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.surfacing.direction')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.spindleRpm" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.surfacing.spindleRpm')" /></v-col>
					</v-row>
					<v-switch v-model="draft.confirm" color="primary" density="compact" hide-details class="mt-1" :label="$t('plugins.flexibleLayouts.probe.confirmOpt')" />
				</template>

				<!-- Firmware update -->
				<template v-else-if="draft.type === 'firmwareUpdate'">
					<v-row dense>
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="4"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
				</template>

				<!-- Maintenance widget -->
				<template v-else-if="draft.type === 'maintenanceWidget'">
					<v-row dense>
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="4"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
				</template>

				<!-- Toolpath -->
				<template v-else-if="draft.type === 'toolpath'">
					<v-row dense>
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="4"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="12"><v-text-field persistent-placeholder v-model="draft.defaultFile" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.toolpath.file')" placeholder="0:/gcodes/part.gcode" /></v-col>
					</v-row>
				</template>

				<!-- Preflight -->
				<template v-else-if="draft.type === 'preflight'">
					<v-row dense>
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="4"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.defaultFile" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.preflight.file')" placeholder="0:/gcodes/part.gcode" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.rapidRate" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.preflight.rapidRate')" /></v-col>
					</v-row>
				</template>

				<!-- Probe routines -->
				<template v-else-if="draft.type === 'probeRoutines'">
					<v-row dense>
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="4"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.feedFast" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.probeRoutines.feedFast')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.feedSlow" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.probeRoutines.feedSlow')" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.searchDistance" type="number" :min="0.1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.probeRoutines.searchDistance')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.backoff" type="number" :min="0.01" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.probeRoutines.backoff')" /></v-col>
					</v-row>
				</template>

				<!-- Machine health -->
				<template v-else-if="draft.type === 'machineHealth'">
					<v-text-field persistent-placeholder v-model="draft.title" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.jog.titleField')" />
					<v-row dense>
						<v-col cols="6"><v-switch v-model="draft.showPower" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.machineHealth.showPower')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.showRam" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.machineHealth.showRam')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.showUptime" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.machineHealth.showUptime')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.showNetwork" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.machineHealth.showNetwork')" /></v-col>
						<v-col cols="6"><v-switch v-model="draft.showProbes" color="primary" density="compact" hide-details :label="$t('plugins.flexibleLayouts.machineHealth.showProbes')" /></v-col>
					</v-row>
				</template>

				<!-- Tool selector -->
				<template v-else-if="draft.type === 'toolSelect'">
					<v-row dense>
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="4"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
				</template>

				<!-- Fan -->
				<template v-else-if="draft.type === 'fan'">
					<v-row dense>
						<v-col cols="6"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.fanIndex" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.fan.index')" /></v-col>
					</v-row>
					<!-- Was crammed into a 4-across row with label/index above (2 cols each for precision's
						 help icon and the colour swatch+dropdown) - too narrow for either's content, per the
						 "colour box is clipped, same with the decimal box" report. Own row, 6/6 split. -->
					<v-row dense class="mt-2">
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.precision" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.precision')">
							<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.properties.precisionHelp')" /></template>
						</v-text-field></v-col>
						<v-col cols="6"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
				</template>

				<!-- Files -->
				<template v-else-if="draft.type === 'files'">
					<v-text-field persistent-placeholder v-model="draft.folder" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.files.folder')" placeholder="0:/gcodes" />
					<v-text-field persistent-placeholder v-model="draft.startCommand" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.files.startCommand')" placeholder='M32 "{path}"' />
					<v-row dense>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.columns" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.macros.columns')" /></v-col>
						<v-col cols="6"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
					<v-switch v-model="draft.thumbnails" color="primary" density="compact" hide-details class="mt-1" :label="$t('plugins.flexibleLayouts.files.thumbnails')" />
				</template>

				<!-- Gauge cluster -->
				<template v-else-if="draft.type === 'gaugeCluster'">
					<v-row dense class="mb-2">
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.title" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.jog.titleField')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.precision" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.precision')">
							<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.properties.precisionHelp')" /></template>
						</v-text-field></v-col>
					</v-row>
					<v-row dense class="mb-2">
						<v-col cols="6"><v-select persistent-placeholder v-model="draft.variant" :items="gaugeVariantOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.gaugeCluster.style')" /></v-col>
						<v-col cols="6"><v-select persistent-placeholder v-model="draft.labelPosition" :items="labelPositionOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.labelPosition')" /></v-col>
					</v-row>
					<div class="d-flex align-center mb-1">
						<span class="text-title-small">{{ $t("plugins.flexibleLayouts.gaugeCluster.gauges") }}</span>
						<v-spacer />
						<v-btn size="x-small" variant="tonal" prepend-icon="mdi-plus" @click="addGauge">{{ $t("plugins.flexibleLayouts.conditions.add") }}</v-btn>
					</div>
					<v-sheet v-for="(g, i) in draft.gauges" :key="i" border rounded class="pa-2 mb-2">
						<div class="d-flex ga-2">
							<v-text-field persistent-placeholder v-model="g.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" style="max-width:8rem" />
							<OmPathField v-model="g.omPath" class="flex-grow-1" :label="$t('plugins.flexibleLayouts.conditions.omPath')" />
							<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.delete')" icon="mdi-delete" size="small" variant="text" color="error" @click="draft.gauges.splice(i, 1)" />
						</div>
						<div class="d-flex ga-2 mt-2">
							<v-text-field persistent-placeholder v-model.number="g.min" type="number" density="compact" variant="outlined" hide-details label="Min" style="max-width:5rem" />
							<v-text-field persistent-placeholder v-model.number="g.max" type="number" density="compact" variant="outlined" hide-details label="Max" style="max-width:5rem" />
							<v-text-field persistent-placeholder v-model="g.unit" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.unit')" style="max-width:5rem" />
							<ColorSelect v-model="g.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" />
						</div>
					</v-sheet>
				</template>

				<!-- Embeddable plugin widget: render the plugin's published config schema (if any) -->
				<template v-else-if="draft.type === 'embeddable'">
					<PluginWidgetConfigForm v-if="embeddableSchema" :schema="embeddableSchema"
						:model-value="draft.config || {}" @update:model-value="(v) => (draft.config = v)" />
					<div v-else class="text-medium-emphasis text-body-2">
						{{ $t("plugins.flexibleLayouts.properties.embeddableNoSchema") }}
					</div>
				</template>

				<!-- Indicators -->
				<template v-else-if="draft.type === 'indicators'">
					<v-row dense class="mb-1">
						<v-col cols="8"><v-text-field persistent-placeholder v-model="draft.title" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.jog.titleField')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.columns" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.macros.columns')" /></v-col>
					</v-row>
					<div class="d-flex align-center mb-1">
						<span class="text-title-small">{{ $t("plugins.flexibleLayouts.indicators.items") }}</span>
						<v-spacer />
						<v-btn size="x-small" variant="tonal" prepend-icon="mdi-plus" @click="addIndicator">{{ $t("plugins.flexibleLayouts.conditions.add") }}</v-btn>
					</div>
					<v-sheet v-for="(it, i) in draft.items" :key="i" border rounded class="pa-2 mb-2">
						<div class="d-flex ga-2">
							<v-text-field persistent-placeholder v-model="it.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" style="max-width:8rem" />
							<OmPathField v-model="it.omPath" class="flex-grow-1" :label="$t('plugins.flexibleLayouts.conditions.omPath')" />
							<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.delete')" icon="mdi-delete" size="small" variant="text" color="error" @click="draft.items.splice(i, 1)" />
						</div>
						<div class="d-flex ga-2 mt-2">
							<v-select persistent-placeholder v-model="it.operator" :items="operatorOptions" clearable density="compact"
									  variant="outlined" hide-details style="max-width: 170px"
									  :label="$t('plugins.flexibleLayouts.conditions.operator')" />
							<v-text-field persistent-placeholder v-if="it.operator && needsValue(it.operator)" v-model="it.value" density="compact"
										  variant="outlined" hide-details
										  :label="$t('plugins.flexibleLayouts.conditions.value')" />
						</div>
						<div class="text-caption text-medium-emphasis mt-1">
							{{ $t("plugins.flexibleLayouts.indicators.operatorHint") }}
						</div>
						<div class="d-flex ga-2 mt-2">
							<ColorSelect v-model="it.trueColor" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.indicators.onColor')" />
							<ColorSelect v-model="it.falseColor" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.indicators.offColor')" />
						</div>
					</v-sheet>
				</template>

				<!-- Sparkline -->
				<template v-else-if="draft.type === 'sparkline'">
					<v-text-field persistent-placeholder v-model="draft.title" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.jog.titleField')" />
					<div class="d-flex align-center mb-1">
						<span class="text-title-small">{{ $t("plugins.flexibleLayouts.sparkline.series") }}</span>
						<v-spacer />
						<v-btn size="x-small" variant="tonal" prepend-icon="mdi-plus" @click="addSparkSeries">{{ $t("plugins.flexibleLayouts.conditions.add") }}</v-btn>
					</div>
					<v-sheet v-for="(s, i) in draft.series" :key="i" border rounded class="pa-2 mb-2">
						<div class="d-flex ga-2">
							<OmPathField v-model="s.omPath" class="flex-grow-1" :label="$t('plugins.flexibleLayouts.conditions.omPath')" />
							<ColorSelect v-model="s.color" density="compact" variant="outlined" hide-details style="max-width:8rem" :label="$t('plugins.flexibleLayouts.properties.color')" />
							<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.delete')" icon="mdi-delete" size="small" variant="text" color="error" @click="draft.series.splice(i, 1)" />
						</div>
					</v-sheet>
					<v-row dense>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.windowSeconds" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.windowSeconds')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.intervalMs" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.intervalMs')" /></v-col>
						<v-col cols="4"><v-text-field persistent-placeholder v-model.number="draft.precision" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.precision')">
							<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.properties.precisionHelp')" /></template>
						</v-text-field></v-col>
					</v-row>
				</template>

				<!-- Note -->
				<template v-else-if="draft.type === 'note'">
					<v-textarea persistent-placeholder v-model="draft.content" density="compact" variant="outlined" auto-grow rows="6"
								:label="$t('plugins.flexibleLayouts.note.content')" :hint="$t('plugins.flexibleLayouts.note.hint')" persistent-hint />
				</template>

				<!-- HTTP / REST -->
				<template v-else-if="draft.type === 'http'">
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" />
					<v-text-field persistent-placeholder v-model="draft.url" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.http.url')" placeholder="https://…" />
					<v-row dense>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.pollMs" type="number" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.http.pollMs')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model="draft.jsonPath" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.http.jsonPath')" placeholder="data.value" /></v-col>
					</v-row>
					<v-row dense class="mt-1">
						<v-col cols="6"><v-text-field persistent-placeholder v-model="draft.prefix" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.http.prefix')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model="draft.suffix" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.http.suffix')" /></v-col>
					</v-row>
					<v-alert type="info" variant="tonal" density="compact" class="mt-2">
						<div class="text-caption" v-html="urlFormatsHtml" />
						<div class="text-caption mt-1">{{ $t("plugins.flexibleLayouts.properties.httpCorsNote") }}</div>
					</v-alert>
				</template>

				<!-- Event log -->
				<template v-else-if="draft.type === 'eventLog'">
					<v-text-field persistent-placeholder v-model.number="draft.rows" type="number" :min="1" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.console.rows')" />
				</template>

				<!-- Hotspot image -->
				<template v-else-if="draft.type === 'hotspot'">
					<v-text-field persistent-placeholder v-model="draft.url" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.hotspot.url')" placeholder="https://…" />
					<div class="d-flex align-center mb-1">
						<span class="text-title-small">{{ $t("plugins.flexibleLayouts.hotspot.regions") }}</span>
						<v-spacer />
						<v-btn size="x-small" variant="tonal" prepend-icon="mdi-plus" @click="addRegion">{{ $t("plugins.flexibleLayouts.conditions.add") }}</v-btn>
					</div>
					<div class="text-caption text-medium-emphasis mb-2">{{ $t("plugins.flexibleLayouts.hotspot.hint") }}</div>
					<HotspotRegionEditor v-if="draft.regions.length" :url="draft.url" :regions="draft.regions" class="mb-3" />
					<v-sheet v-for="(r, i) in draft.regions" :key="i" border rounded class="pa-2 mb-2">
						<div class="d-flex ga-2">
							<v-text-field persistent-placeholder v-model="r.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" style="max-width:8rem" />
							<v-text-field persistent-placeholder v-model="r.command" density="compact" variant="outlined" hide-details label="Command" class="flex-grow-1" />
							<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.delete')" icon="mdi-delete" size="small" variant="text" color="error" @click="draft.regions.splice(i, 1)" />
						</div>
						<div class="d-flex ga-2 mt-2">
							<v-text-field persistent-placeholder v-model.number="r.x" type="number" density="compact" variant="outlined" hide-details label="X%" style="max-width:5rem" />
							<v-text-field persistent-placeholder v-model.number="r.y" type="number" density="compact" variant="outlined" hide-details label="Y%" style="max-width:5rem" />
							<v-text-field persistent-placeholder v-model.number="r.w" type="number" density="compact" variant="outlined" hide-details label="W%" style="max-width:5rem" />
							<v-text-field persistent-placeholder v-model.number="r.h" type="number" density="compact" variant="outlined" hide-details label="H%" style="max-width:5rem" />
							<v-select persistent-placeholder :model-value="r.shape?.kind ?? 'rect'" :items="shapeKindOptions"
									  density="compact" variant="outlined" hide-details class="flex-grow-1"
									  :label="$t('plugins.flexibleLayouts.shape.kind')"
									  @update:model-value="(v) => setRegionShapeKind(r, v)" />
						</div>
					</v-sheet>
				</template>

				<!-- DRO -->
				<template v-else-if="draft.type === 'dro'">
					<v-text-field persistent-placeholder v-model="draft.title" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.jog.titleField')" />
					<v-text-field persistent-placeholder v-model="droAxesText" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.dro.axes')" :hint="$t('plugins.flexibleLayouts.dro.axesHint')" persistent-hint />
					<v-row dense>
						<v-col cols="6"><v-select persistent-placeholder v-model="draft.coord" :items="droCoordOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.dro.coord')" /></v-col>
						<v-col cols="6"><v-text-field persistent-placeholder v-model.number="draft.precision" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.stepper.precision')">
							<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.properties.precisionHelp')" /></template>
						</v-text-field></v-col>
					</v-row>
				</template>

				<!-- Spindle -->
				<template v-else-if="draft.type === 'spindle'">
					<v-text-field persistent-placeholder v-model="draft.label" class="mb-2" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" />
					<v-row dense>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.spindleIndex" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.spindle.index')" /></v-col>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.min" type="number" density="compact" variant="outlined" hide-details label="Min RPM" /></v-col>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.max" type="number" density="compact" variant="outlined" hide-details label="Max RPM" /></v-col>
						<v-col cols="3"><v-text-field persistent-placeholder v-model.number="draft.precision" type="number" :min="0" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.precision')">
							<template #append-inner><HelpTip :text="$t('plugins.flexibleLayouts.properties.precisionHelp')" /></template>
						</v-text-field></v-col>
						<v-col cols="3"><ColorSelect v-model="draft.color" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.color')" /></v-col>
					</v-row>
				</template>

				<!-- Message box -->
				<template v-else-if="draft.type === 'messageBox'">
					<div class="text-body-2 text-medium-emphasis">{{ $t("plugins.flexibleLayouts.messageBox.note") }}</div>
				</template>

				<!-- Profile switcher -->
				<template v-else-if="draft.type === 'profileSwitch'">
					<v-row dense>
						<v-col cols="7"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="5"><v-select persistent-placeholder v-model="draft.variant" :items="selectButtonsOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.toggle.variant')" /></v-col>
					</v-row>
				</template>

				<!-- Theme toggle -->
				<template v-else-if="draft.type === 'themeToggle'">
					<v-row dense>
						<v-col cols="7"><v-text-field persistent-placeholder v-model="draft.label" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.properties.label')" /></v-col>
						<v-col cols="5"><v-select persistent-placeholder v-model="draft.variant" :items="toggleVariantOptions" density="compact" variant="outlined" hide-details :label="$t('plugins.flexibleLayouts.toggle.variant')" /></v-col>
					</v-row>
				</template>

				<!-- Fullscreen / kiosk / keep awake -->
				<template v-else-if="draft.type === 'fullscreen'">
					<div class="text-body-2 text-medium-emphasis mb-2">{{ $t("plugins.flexibleLayouts.screen.note") }}</div>
					<v-switch :model-value="draft.showFullscreen !== false" color="primary" density="compact" hide-details
							  :label="$t('plugins.flexibleLayouts.screen.showFullscreen')" @update:model-value="draft.showFullscreen = $event === true" />
					<v-switch :model-value="draft.showKiosk !== false" color="primary" density="compact" hide-details
							  :label="$t('plugins.flexibleLayouts.screen.showKiosk')" @update:model-value="draft.showKiosk = $event === true" />
					<v-switch :model-value="draft.kioskFullscreen !== false" color="primary" density="compact" hide-details
							  :disabled="draft.showKiosk === false"
							  :label="$t('plugins.flexibleLayouts.screen.kioskFullscreen')" @update:model-value="draft.kioskFullscreen = $event === true" />
					<v-switch :model-value="draft.showKeepAwake !== false" color="primary" density="compact" hide-details
							  :label="$t('plugins.flexibleLayouts.screen.showKeepAwake')" @update:model-value="draft.showKeepAwake = $event === true" />
				</template>

				<!-- Built-in panel: optional title override -->
				<template v-else-if="draft.type === 'builtinPanel'">
					<div class="text-body-2 text-medium-emphasis">
						{{ $t("plugins.flexibleLayouts.properties.builtinNote", { name: draft.component }) }}
					</div>
				</template>

				<!-- Input modifier (value-entry widgets): transform the entered value before it is sent.
					 The input-side mirror of the value widget's display formatting. -->
				<template v-if="showInputModifier && draft.modifier">
					<v-expansion-panels class="mt-3" variant="accordion">
						<v-expansion-panel :title="$t('plugins.flexibleLayouts.inputModifier.title')">
							<v-expansion-panel-text>
								<div class="text-caption text-medium-emphasis mb-2">{{ $t("plugins.flexibleLayouts.inputModifier.help") }}</div>
								<v-row dense>
									<v-col cols="6">
										<v-text-field persistent-placeholder v-model.number="draft.modifier.scale" type="number" density="compact"
													  variant="outlined" hide-details clearable
													  :label="$t('plugins.flexibleLayouts.properties.scale')" />
									</v-col>
									<v-col cols="6">
										<v-text-field persistent-placeholder v-model.number="draft.modifier.offset" type="number" density="compact"
													  variant="outlined" hide-details clearable
													  :label="$t('plugins.flexibleLayouts.properties.offset')" />
									</v-col>
									<v-col cols="12">
										<v-text-field persistent-placeholder v-model="draft.modifier.expression" density="compact" variant="outlined"
													  hide-details clearable placeholder="x * 60"
													  :label="$t('plugins.flexibleLayouts.properties.expression')" />
										<div class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.inputModifier.expressionHint") }}</div>
									</v-col>
								</v-row>
								<div class="d-flex align-center mt-2 mb-1">
									<span class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.inputModifier.map") }}</span>
									<v-spacer />
									<v-btn size="x-small" variant="tonal" prepend-icon="mdi-plus" @click="addInputMap">
										{{ $t("plugins.flexibleLayouts.conditions.add") }}
									</v-btn>
								</div>
								<div v-for="(m, mi) in (draft.modifier.map ?? [])" :key="mi" class="d-flex ga-2 mb-1 align-center">
									<v-text-field persistent-placeholder v-model="m.from" density="compact" variant="outlined" hide-details
												  :label="$t('plugins.flexibleLayouts.inputModifier.from')" />
									<v-text-field persistent-placeholder v-model="m.to" density="compact" variant="outlined" hide-details
												  :label="$t('plugins.flexibleLayouts.inputModifier.to')" />
									<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.delete')" icon="mdi-delete" size="x-small" variant="text" color="error" @click="draft.modifier.map.splice(mi, 1)" />
								</div>
							</v-expansion-panel-text>
						</v-expansion-panel>
					</v-expansion-panels>
				</template>

				<!-- Conditional behaviour (applies to any widget type) -->
				<v-divider class="my-4" />
				<div class="d-flex align-center mb-1">
					<v-icon size="small" class="me-1">mdi-state-machine</v-icon>
					<span class="text-title-small">{{ $t("plugins.flexibleLayouts.conditions.title") }}</span>
					<HelpTip class="ms-1" :text="$t('plugins.flexibleLayouts.conditions.help')" />
					<v-spacer />
					<v-btn size="x-small" variant="tonal" prepend-icon="mdi-plus" @click="addRule">
						{{ $t("plugins.flexibleLayouts.conditions.add") }}
					</v-btn>
				</div>
				<div class="text-caption text-medium-emphasis mb-2">
					{{ $t("plugins.flexibleLayouts.conditions.help") }}
				</div>

				<v-sheet v-for="(rule, i) in conditions" :key="i" border rounded class="pa-2 mb-2">
					<div class="d-flex ga-2 align-center">
						<OmPathField v-model="rule.omPath" class="flex-grow-1"
									 :label="$t('plugins.flexibleLayouts.conditions.omPath')" />
						<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.delete')" icon="mdi-delete" size="small" variant="text" color="error"
							   @click="removeRule(i)" />
					</div>
					<div class="d-flex ga-2 mt-2">
						<v-select persistent-placeholder v-model="rule.operator" :items="operatorOptions" density="compact"
								  variant="outlined" hide-details style="max-width: 170px"
								  :label="$t('plugins.flexibleLayouts.conditions.operator')" />
						<v-text-field persistent-placeholder v-if="needsValue(rule.operator)" v-model="rule.value" density="compact"
									  variant="outlined" hide-details
									  :label="$t('plugins.flexibleLayouts.conditions.value')" />
					</div>
					<div class="d-flex ga-3 mt-2 align-center flex-wrap">
						<ColorSelect v-model="rule.color" density="compact" variant="outlined"
								  hide-details clearable style="max-width: 190px"
								  :label="$t('plugins.flexibleLayouts.conditions.thenColor')" />
						<v-switch v-model="rule.hide" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.conditions.thenHide')" />
						<v-switch v-model="rule.disable" color="primary" density="compact" hide-details
								  :label="$t('plugins.flexibleLayouts.conditions.thenDisable')" />
					</div>
					<CueSelect v-model:cue="rule.sound" v-model:repeat="rule.soundRepeat" show-repeat class="mt-2"
							   :label="$t('plugins.flexibleLayouts.conditions.thenSound')" />
				</v-sheet>

				<!-- Per-panel colour overrides -->
				<v-divider class="my-4" />
				<div class="d-flex align-center mb-2">
					<v-icon size="small" class="me-1">mdi-palette</v-icon>
					<span class="text-title-small">{{ $t("plugins.flexibleLayouts.panelColors.title") }}</span>
					<HelpTip class="ms-1" :text="$t('plugins.flexibleLayouts.panelColors.help')" />
				</div>
				<v-alert v-if="lowContrastText" type="warning" variant="tonal" density="compact" class="mb-2 contrast-warning">
					{{ $t("plugins.flexibleLayouts.panelColors.lowContrast", { ratio: contrastText }) }}
				</v-alert>
				<div v-for="field in colorFields" :key="field.key" class="d-flex align-center mb-2 ga-3">
					<input type="color" class="flex-color-input" :aria-label="$t(`plugins.flexibleLayouts.${field.labelKey}`)" :value="colors[field.key] || '#888888'"
						   @input="setPanelColor(field.key, ($event.target as HTMLInputElement).value)" />
					<span class="text-body-2 flex-grow-1">{{ $t(`plugins.flexibleLayouts.${field.labelKey}`) }}</span>
					<v-btn :aria-label="$t('plugins.flexibleLayouts.a11y.clear')" v-if="colors[field.key]" icon="mdi-close" size="x-small" variant="text"
						   @click="clearPanelColor(field.key)" />
				</div>

				<!-- Typography + fit -->
				<v-divider class="my-4" />
				<div class="d-flex align-center mb-2">
					<v-icon size="small" class="me-1">mdi-format-size</v-icon>
					<span class="text-title-small">{{ $t("plugins.flexibleLayouts.typography.title") }}</span>
					<HelpTip class="ms-1" :text="$t('plugins.flexibleLayouts.typography.help')" />
				</div>
				<v-row dense>
					<v-col cols="6">
						<v-text-field persistent-placeholder v-model.number="typography.fontSize" type="number" density="compact"
									  variant="outlined" hide-details clearable
									  :label="$t('plugins.flexibleLayouts.typography.fontSize')" suffix="px" />
					</v-col>
					<v-col cols="6">
						<v-select persistent-placeholder v-model="typography.fontFamily" :items="fontOptions" density="compact"
								  variant="outlined" hide-details clearable
								  :label="$t('plugins.flexibleLayouts.typography.fontFamily')" />
					</v-col>
				</v-row>
				<v-switch v-model="typography.responsive" color="primary" density="compact" hide-details class="mt-1"
						  :label="$t('plugins.flexibleLayouts.typography.responsive')" />
				<div class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.typography.responsiveHint") }}</div>
				<div class="text-caption text-medium-emphasis mb-1 mt-2">{{ $t("plugins.flexibleLayouts.typography.labelFont") }}</div>
				<v-row dense>
					<v-col cols="6"><v-text-field persistent-placeholder v-model.number="typography.labelFontSize" type="number" density="compact" variant="outlined" hide-details clearable :label="$t('plugins.flexibleLayouts.typography.fontSize')" suffix="px" /></v-col>
					<v-col cols="6"><v-select persistent-placeholder v-model="typography.labelFontFamily" :items="fontOptions" density="compact" variant="outlined" hide-details clearable :label="$t('plugins.flexibleLayouts.typography.fontFamily')" /></v-col>
				</v-row>
				<v-switch v-model="fit" color="primary" density="compact" hide-details class="mt-1"
						  :label="$t('plugins.flexibleLayouts.typography.fit')" />
				<div class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.typography.fitHint") }}</div>
				<v-switch v-model="autoHeight" color="primary" density="compact" hide-details class="mt-1"
						  :label="$t('plugins.flexibleLayouts.typography.autoHeight')" />
				<div class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.typography.autoHeightHint") }}</div>
				<!-- Per-panel icon override: tell apart several panels of the same type at a glance. -->
				<div class="text-caption text-medium-emphasis mt-3 mb-1">{{ $t("plugins.flexibleLayouts.properties.icon") }}</div>
				<IconPicker v-model="icon" :fallback="described.icon" :label="described.icon" />
				<div class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.properties.iconHint") }}</div>
				<v-text-field persistent-placeholder v-model="tooltip" class="mt-3" density="compact" variant="outlined" hide-details clearable
							  :label="$t('plugins.flexibleLayouts.properties.tooltip')" />
				<div class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.properties.tooltipHint") }}</div>

				<v-switch v-model="lockWhilePrinting" color="primary" density="compact" hide-details class="mt-2"
						  :label="$t('plugins.flexibleLayouts.printLock.widgetLabel')" />
				<div class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.printLock.widgetHint") }}</div>

				<template v-if="draft.type !== 'builtinPanel'">
					<v-switch v-model="panelChrome" color="primary" density="compact" hide-details class="mt-2"
							  :label="$t('plugins.flexibleLayouts.panelChrome.label')" />
					<div class="text-caption text-medium-emphasis">{{ $t("plugins.flexibleLayouts.panelChrome.hint") }}</div>
				</template>
			</v-card-text>

			<v-card-actions>
				<v-spacer />
				<v-btn variant="text" @click="emit('update:modelValue', false)">{{ $t("generic.cancel") }}</v-btn>
				<v-btn color="card-actions" @click="save">{{ $t("generic.ok") }}</v-btn>
			</v-card-actions>
		</v-card>
	</v-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";

import { getWidgetConfig, HelpTip, PluginWidgetConfigForm } from "dwc-plugin-runtime";

import i18n from "@/i18n";
import { useMachineStore } from "@/stores/machine";

import { DEFAULT_GRID, type ButtonShape, type ConditionOperator, type ConditionRule, type GridItemModel, type PanelColors, type Typography, type Widget } from "../model/document";
import { hasInputModifier } from "../util/inputModifier";
import { DEFAULT_BED_MESH_PROBE_COMMAND, DEFAULT_PROBE_COMMANDS } from "../util/probe";
import { DEFAULT_HEIGHTMAP_FILE } from "../model/bedMesh/store";
import { XYZ_PROBE_MACRO_FOLDER } from "../util/xyzProbe";
import { OM_VALUE_PRESETS, type OmPreset, resolveOmPath } from "../util/omPath";
import { defaultLockForWidget } from "../util/printLock";
import { defaultChromeForWidget } from "../util/panelChrome";
import { contrastRatio, lowContrast } from "../util/color";
import { describeWidget } from "../widgets/registry";
import ColorSelect from "./ColorSelect.vue";
import HotkeyField from "./HotkeyField.vue";
import CueSelect from "./CueSelect.vue";
import { hapticsSupported } from "../util/sound";
import HotspotRegionEditor from "./HotspotRegionEditor.vue";
import IconPicker from "./IconPicker.vue";
import OmPathField from "./OmPathField.vue";
import SdImagePicker from "./SdImagePicker.vue";
import GcodeFilePickerDialog from "../widgets/GcodeFilePickerDialog.vue";
import WidgetView from "../widgets/WidgetView.vue";

// `attach` is a plain pass-through to v-dialog's own prop, left unset in real use; tests pass `attach: true` to
// keep the dialog in the local DOM tree where the wrapper can see it (see GcodeFilePickerDialog.vue).
const props = defineProps<{ modelValue: boolean; item: GridItemModel | null; attach?: boolean | string; takenHotkeys?: Array<string> }>();
const emit = defineEmits<{
	"update:modelValue": [boolean];
	save: [{ widget: Widget; conditions: Array<ConditionRule>; colors: PanelColors; typography: Typography; fit: boolean | undefined; autoHeight: boolean | undefined; icon: string | undefined; tooltip: string | undefined; lockWhilePrinting: boolean | undefined; panelChrome: boolean | undefined; geometry: { x: number; y: number; w: number; h: number } }];
}>();

const machineStore = useMachineStore();

// A loosely-typed working copy avoids fighting the discriminated union in the template; the value
// is cast back to Widget on save. Re-cloned every time the dialog opens.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const draft = ref<any>(null);

// Declared here (not down near showInputModifier, where it's also used) because the immediate-fired
// watch below reads it synchronously as part of THIS component's very first setup() run whenever the
// dialog is lazy-mounted already open (see useLazyDialog.ts) - a `const` declared later in the script
// is still in the temporal dead zone at that point, which crashed every "add widget" with "Cannot
// access 'MODIFIER_TYPES' before initialization" once PropertiesDialog stopped being eagerly mounted.
const MODIFIER_TYPES = new Set(["input"]);

// Job thumbnail's "file" source path - same picker component ToolpathWidget/PreflightWidget use
// inline in the live widget, opened from here instead since Thumbnail's own path field lives in
// this dialog, not on the widget itself.
const thumbnailPickerOpen = ref(false);
function onThumbnailFileSelected(path: string): void {
	if (draft.value) draft.value.path = path;
}

// Label widget's "sd" image source - same SdImagePicker + imageSource convention already used by
// PageLayout.background (FlexPage.vue), just scoped to one widget's fields instead of the page's.
const labelImagePickerOpen = ref(false);
function onLabelImageSourceChange(v: "url" | "sd"): void {
	if (draft.value) { draft.value.imageSource = v; }
}
function onLabelImagePicked(path: string): void {
	if (draft.value) {
		draft.value.imagePath = path;
		draft.value.imageSource = "sd";
	}
}

// Config schema a plugin published for an embedded widget (dwc-plugin-runtime widget-config registry).
// When present, the properties dialog renders the shared schema-driven form so the user can configure
// the third-party widget per instance.
const embeddableSchema = computed(() =>
	draft.value?.type === "embeddable" ? (getWidgetConfig(draft.value.id)?.schema ?? null) : null);
// Name + icon of the panel being edited, shown in the dialog header.
const described = computed(() => draft.value ? describeWidget(draft.value as Widget) : { title: "", icon: "mdi-cog" });

// Raw widget type shown as a chip in the header — handy for support/troubleshooting from screenshots.
const typeLabel = computed(() => {
	const w = draft.value;
	if (!w) return "";
	if (w.type === "builtinPanel") return `builtinPanel · ${w.component}`;
	if (w.type === "pluginPage") return `pluginPage · ${w.source ?? "page"}`;
	if (w.type === "embeddable") return `embeddable · ${w.id}`;
	return w.type as string;
});

// Icon position for the command button (shows "top" by default until explicitly changed).
const iconPos = computed<string>({
	get: () => draft.value?.iconPosition ?? "top",
	set: (v) => { if (draft.value) { draft.value.iconPosition = v; } },
});

// Shared "how URLs are interpreted" help for the web + http widgets.
const urlFormatsHtml = computed(() =>
	`<strong>${t("properties.urlFormatsTitle")}</strong><br>`
	+ `<code>https://host</code> — ${t("properties.urlFull")}<br>`
	+ `<code>host</code> — ${t("properties.urlBare")}<br>`
	+ `<code>//host</code> — ${t("properties.urlProtoRel")}<br>`
	+ `<code>/path</code> — ${t("properties.urlRootRel")}`);
const conditions = ref<Array<ConditionRule>>([]);
const colors = ref<PanelColors>({});
const typography = ref<Typography>({});
const fit = ref<boolean | undefined>(undefined);
const autoHeight = ref<boolean | undefined>(undefined);
const tooltip = ref<string>("");
const icon = ref<string>("");
const repeatItems = computed(() => [0, 1, 2, 3].map((n) => ({
	value: n,
	title: n ? i18n.global.t("plugins.flexibleLayouts.properties.repeatRate", { n }) : i18n.global.t("plugins.flexibleLayouts.properties.repeatOff"),
})));
const lockWhilePrinting = ref<boolean>(false);
const panelChrome = ref<boolean>(true);
const geom = ref({ x: 0, y: 0, w: 2, h: 2 });
watch(
	() => props.modelValue,
	(open) => {
		if (open && props.item) {
			draft.value = JSON.parse(JSON.stringify(props.item.widget));
			// Value-entry widgets get a (possibly empty) modifier object so the editor can bind to it;
			// an unused one is stripped again on save.
			if (MODIFIER_TYPES.has(draft.value.type) && !draft.value.modifier) {
				draft.value.modifier = {};
			}
			conditions.value = JSON.parse(JSON.stringify(props.item.conditions ?? []));
			colors.value = JSON.parse(JSON.stringify(props.item.colors ?? {}));
			typography.value = JSON.parse(JSON.stringify(props.item.typography ?? {}));
			geom.value = { x: props.item.x, y: props.item.y, w: props.item.w, h: props.item.h };
			// Match the runtime default: scale-to-fit is OFF unless explicitly enabled (so opening +
			// saving a panel's properties doesn't silently turn fit on and change how it renders).
			fit.value = props.item.fit ?? false;
			autoHeight.value = props.item.autoHeight ?? false;
			tooltip.value = props.item.tooltip ?? "";
			icon.value = props.item.icon ?? "";
			// Default reflects the widget-type policy (motion/tool widgets default on) until set explicitly.
			lockWhilePrinting.value = props.item.lockWhilePrinting ?? defaultLockForWidget(props.item.widget);
			panelChrome.value = props.item.panelChrome ?? defaultChromeForWidget(props.item.widget);
		}
	},
	{ immediate: true },
);

// Remount the preview whenever the widget config changes, so widgets that read their props once (into
// local refs) still reflect edits live — not only the ones using reactive computeds. Debounced: a
// native colour-picker drag (or a slider) fires dozens of raw input events per second, and computing
// this from a JSON.stringify of the whole draft on every one of them - forcing a full preview
// unmount/remount each time - was pegging the main thread badly enough to get the tab killed as
// unresponsive. Settling briefly after the last change keeps the "always reflects edits" behaviour
// without remounting on every intermediate tick.
const previewKey = ref("");
let previewKeyTimer: ReturnType<typeof setTimeout> | undefined;
watch(
	draft,
	(value) => {
		if (previewKeyTimer !== undefined) {
			clearTimeout(previewKeyTimer);
		}
		previewKeyTimer = setTimeout(() => {
			previewKey.value = value ? JSON.stringify(value) : "";
		}, 200);
	},
	{ deep: true, immediate: true },
);
onBeforeUnmount(() => {
	if (previewKeyTimer !== undefined) {
		clearTimeout(previewKeyTimer);
	}
});

// Reflect the edited panel colours + typography in the preview container (these are applied by the
// grid wrapper at runtime, not by WidgetView itself), so colour/font changes show without saving.
//
// Height tracks the widget's own placed size (geom.h rows, same rowHeight the real grid uses)
// instead of a fixed box: a fixed height forced every widget's real aspect ratio into the same
// small box, which either squeezed a tall/complex widget (rings, Z bar and home buttons all fighting
// for ~130px on the jog control) into looking squashed, or triggered `.flex-preview`'s scrollbar for
// content that only overflowed because the box was too short to begin with. Clamped so a very tall
// widget still gets a scrollbar (better than an enormous dialog) and a very short one doesn't render
// as an oddly tall empty box.
const previewStyle = computed(() => {
	const s: Record<string, string> = {};
	if (typography.value.fontSize) s.fontSize = `${typography.value.fontSize}px`;
	if (typography.value.fontFamily) s.fontFamily = typography.value.fontFamily;
	if (colors.value.background) s.background = colors.value.background;
	if (colors.value.text) s.color = colors.value.text;
	const naturalHeight = (geom.value.h || 4) * DEFAULT_GRID.rowHeight;
	s.height = `${Math.max(140, Math.min(320, naturalHeight))}px`;
	return s;
});

const fontOptions = [
	{ title: "Default", value: undefined },
	{ title: "Sans-serif", value: "sans-serif" },
	{ title: "Serif", value: "serif" },
	{ title: "Monospace", value: "monospace" },
	{ title: "Roboto", value: "Roboto, sans-serif" },
	{ title: "Arial", value: "Arial, sans-serif" },
	{ title: "Verdana", value: "Verdana, sans-serif" },
	{ title: "Georgia", value: "Georgia, serif" },
	{ title: "Courier New", value: "'Courier New', monospace" },
];

const colorFields: Array<{ key: keyof PanelColors; labelKey: string }> = [
	{ key: "background", labelKey: "panelColors.background" },
	{ key: "header", labelKey: "panelColors.header" },
	{ key: "text", labelKey: "panelColors.text" },
];
// Text on background: warn under WCAG AA (4.5:1) - only when both are literal colours we can measure.
const lowContrastText = computed(() => lowContrast(colors.value.text, colors.value.background));
const contrastText = computed(() => (contrastRatio(colors.value.text, colors.value.background) ?? 0).toFixed(1));
function setPanelColor(key: keyof PanelColors, value: string) {
	colors.value[key] = value;
}
function clearPanelColor(key: keyof PanelColors) {
	delete colors.value[key];
}

// Comma-separated editors for the jog step rings (right-click on the widget also edits them).
function parseSteps(text: string): Array<number> {
	return text.split(",").map((s) => Number(s.trim())).filter((n) => !Number.isNaN(n) && n > 0);
}
const xyStepsText = computed({
	get: () => (draft.value?.xySteps ?? []).join(", "),
	set: (text: string) => { if (draft.value) { draft.value.xySteps = parseSteps(text); } },
});
const padStepsText = computed({
	get: () => (draft.value?.padSteps ?? [0.1, 1, 10, 25, 50, 100]).join(", "),
	set: (text: string) => { if (draft.value) { draft.value.padSteps = parseSteps(text); } },
});
const jogLayoutItems = computed(() => [
	{ title: i18n.global.t("plugins.flexibleLayouts.jog.layoutRings"), value: "rings" },
	{ title: i18n.global.t("plugins.flexibleLayouts.jog.layoutPad"), value: "pad" },
]);
const zStepsText = computed({
	get: () => (draft.value?.zSteps ?? []).join(", "),
	set: (text: string) => { if (draft.value) { draft.value.zSteps = parseSteps(text); } },
});

const t = (k: string) => i18n.global.t(`plugins.flexibleLayouts.${k}`);

// ---- Shape configuration for codeButton widgets --------------------------------

const shapeKindOptions = [
	{ title: t("shape.kindRect"),          value: "rect" },
	{ title: t("shape.kindRounded"),       value: "rounded" },
	{ title: t("shape.kindPill"),          value: "pill" },
	{ title: t("shape.kindCircle"),        value: "circle" },
	{ title: t("shape.kindEllipse"),       value: "ellipse" },
	{ title: t("shape.kindPolygon"),       value: "polygon" },
	{ title: t("shape.kindStar"),          value: "star" },
	{ title: t("shape.kindWedge"),         value: "wedge" },
	{ title: t("shape.kindChevron"),       value: "chevron" },
	{ title: t("shape.kindArrow"),         value: "arrow" },
	{ title: t("shape.kindDiamond"),       value: "diamond" },
	{ title: t("shape.kindTrapezoid"),     value: "trapezoid" },
	{ title: t("shape.kindPath"),          value: "path" },
];

const directionOptions = [
	{ title: "Right", value: "right" },
	{ title: "Left",  value: "left" },
	{ title: "Up",    value: "up" },
	{ title: "Down",  value: "down" },
];

/** Get/set the shape kind on a codeButton draft, creating/removing the shape object as needed. */
const shapeKind = computed<string>({
	get: () => (draft.value?.type === "codeButton" ? (draft.value.shape?.kind ?? "rect") : "rect"),
	set: (kind: string) => {
		if (draft.value?.type !== "codeButton") { return; }
		if (kind === "rect") {
			// Remove shape so existing v-btn path is used
			delete draft.value.shape;
			return;
		}
		// Initialise or update shape
		draft.value.shape = { ...draft.value.shape, kind: kind as ButtonShape["kind"] };
		// Ensure stroke object exists for the stroke fields
		if (!draft.value.stroke) { draft.value.stroke = {}; }
	},
});

/** Proxy for the stroke sub-object, auto-initialising it if absent (avoids template ! assertions). */
const shapeStroke = computed(() => {
	if (draft.value?.type !== "codeButton") { return {} as { width?: number; color?: string; dash?: string }; }
	if (!draft.value.stroke) { draft.value.stroke = {}; }
	return draft.value.stroke;
});

// ---- /Shape configuration --------------------------------------------------

const operatorOptions = computed<Array<{ title: string; value: ConditionOperator }>>(() => [
	{ title: t("conditions.eq"), value: "eq" },
	{ title: t("conditions.ne"), value: "ne" },
	{ title: t("conditions.gt"), value: "gt" },
	{ title: t("conditions.lt"), value: "lt" },
	{ title: t("conditions.gte"), value: "gte" },
	{ title: t("conditions.lte"), value: "lte" },
	{ title: t("conditions.contains"), value: "contains" },
	{ title: t("conditions.truthy"), value: "truthy" },
	{ title: t("conditions.falsy"), value: "falsy" },
]);

function addRule() {
	conditions.value.push({ omPath: "", operator: "eq", value: "" });
}
function addSeries() {
	if (draft.value?.type === "chart") {
		draft.value.series.push({ omPath: "", label: "", color: "secondary" });
	}
}
function addMapping() {
	if (draft.value?.type === "value") {
		if (!draft.value.map) {
			draft.value.map = [];
		}
		draft.value.map.push({ value: "", text: "" });
	}
}

// Only the free-entry Input box offers the modifier — slider/stepper already expose scale/offset for
// their tracked value, so a second transform there would just be confusing. (MODIFIER_TYPES itself is
// declared up near `draft` - see the comment there for why.)
const showInputModifier = computed(() => !!draft.value && MODIFIER_TYPES.has(draft.value.type));
function addInputMap() {
	if (draft.value) {
		(draft.value.modifier ??= {}).map ??= [];
		draft.value.modifier.map.push({ from: "", to: "" });
	}
}
function removeRule(index: number) {
	conditions.value.splice(index, 1);
}
function needsValue(op: ConditionOperator): boolean {
	return op !== "truthy" && op !== "falsy";
}

const displayOptions = computed(() => [
	{ title: t("properties.displayNumber"), value: "number" },
	{ title: t("properties.displayLabel"), value: "label" },
	{ title: t("properties.displayGauge"), value: "gauge" },
]);

const variantOptions = computed(() => [
	{ title: t("properties.variantHeading"), value: "heading" },
	{ title: t("properties.variantText"), value: "text" },
	{ title: t("properties.variantImage"), value: "image" },
	{ title: t("properties.variantSpacer"), value: "spacer" },
]);

const alignOptions = computed(() => [
	{ title: t("properties.alignStart"), value: "start" },
	{ title: t("properties.alignCenter"), value: "center" },
	{ title: t("properties.alignEnd"), value: "end" },
]);

const inputModeOptions = computed(() => [
	{ title: t("properties.inputModeCommand"), value: "command" },
	{ title: t("properties.inputModeGlobal"), value: "global" },
]);

const inputKindOptions = computed(() => [
	{ title: t("properties.inputNumber"), value: "number" },
	{ title: t("properties.inputText"), value: "text" },
]);

// NeoPixel config options
const stripModeOptions = computed(() => [
	{ title: t("neopixel.modeAuto"), value: "auto" },
	{ title: t("neopixel.modeChoose"), value: "choose" },
	{ title: t("neopixel.modeFixed"), value: "fixed" },
]);
const stripIndexItems = computed(() => {
	const arr = (machineStore.model as unknown as { ledStrips?: Array<unknown> }).ledStrips;
	if (!Array.isArray(arr)) return [] as Array<{ title: string; value: number }>;
	return arr.map((s, i) => (s ? { title: `${i}: ${(s as { type?: string }).type ?? "strip"}`, value: i } : null))
		.filter((x): x is { title: string; value: number } => x !== null);
});

// Globals config options
const globalsModeOptions = computed(() => [
	{ title: t("globals.modeAll"), value: "all" },
	{ title: t("globals.modeList"), value: "list" },
]);

// Toggle / stepper config options
// Vibration is feature-detected: the "haptic tap" switch only exists where the device can vibrate.
// A computed (not a bare const): vue-tsc 3.3.14 treats a plain `const x = call()` used in the template as a possible ref and appends `.value` to it.
const hapticsAvailable = computed(() => hapticsSupported());
// The chart's right-hand axis fields only show once a series is on it (typed here: `draft` is `any`, so a callback written in the template has an untyped parameter).
const chartHasRightAxis = computed(() => Array.isArray(draft.value?.series) && draft.value.series.some((s: { axis?: string }) => s.axis === "right"));
const toggleVariantOptions = computed(() => [
	{ title: t("toggle.variantSwitch"), value: "switch" },
	{ title: t("toggle.variantButton"), value: "button" },
]);
const toggleLabelPositionOptions = computed(() => [
	{ title: t("toggle.labelPositionLeft"), value: "left" },
	{ title: t("toggle.labelPositionRight"), value: "right" },
]);
const stepperModeOptions = computed(() => [
	{ title: t("stepper.modeRelative"), value: "relative" },
	{ title: t("stepper.modeAbsolute"), value: "absolute" },
]);

// Tier 2/3 config options
const severityOptions = computed(() => [
	{ title: t("alert.sevInfo"), value: "info" },
	{ title: t("alert.sevSuccess"), value: "success" },
	{ title: t("alert.sevWarning"), value: "warning" },
	{ title: t("alert.sevError"), value: "error" },
]);
const fitOptions = computed(() => [
	{ title: t("webcam.fitContain"), value: "contain" },
	{ title: t("webcam.fitCover"), value: "cover" },
]);
const overlayOptions = computed(() => [
	{ title: t("toolAlign.overlayCrosshair"), value: "crosshair" },
	{ title: t("toolAlign.overlayTarget"), value: "target" },
	{ title: t("toolAlign.overlayNone"), value: "none" },
]);
const thumbnailFitOptions = computed(() => [
	{ title: t("thumbnail.fitContain"), value: "contain" },
	{ title: t("thumbnail.fitCover"), value: "cover" },
]);
const thumbnailSourceOptions = computed(() => [
	{ title: t("thumbnail.sourceJob"), value: "job" },
	{ title: t("thumbnail.sourceFile"), value: "file" },
]);
const extruderModeOptions = computed(() => [
	{ title: t("extruder.byLength"), value: "length" },
	{ title: t("extruder.byFlow"), value: "flow" },
]);
const clockModeOptions = computed(() => [
	{ title: t("clock.modeTime"), value: "time" },
	{ title: t("clock.modeUptime"), value: "uptime" },
	{ title: t("clock.modePrintTime"), value: "printTime" },
	{ title: t("clock.modeTimeLeft"), value: "timeLeft" },
]);
const clockFormatOptions = computed(() => [
	{ title: "24h", value: "24" },
	{ title: "12h", value: "12" },
]);
const heaterPresetsText = computed({
	get: () => (draft.value?.presets ?? []).join(", "),
	set: (text: string) => {
		if (draft.value) {
			draft.value.presets = text.split(",").map((s) => Number(s.trim())).filter((n) => !Number.isNaN(n));
		}
	},
});
function addStatusState(): void {
	if (draft.value?.type === "status") {
		(draft.value.states ??= []).push({ operator: "eq", value: "", color: "primary", label: "", icon: "" });
	}
}
function addTableRow(): void {
	if (draft.value?.type === "table") {
		(draft.value.rows ??= []).push({ label: "", omPath: "", unit: "", precision: 1 });
	}
}

// Comma-separated editors
const extruderAmountsText = computed({
	get: () => (draft.value?.amounts ?? []).join(", "),
	set: (text: string) => { if (draft.value) { draft.value.amounts = text.split(",").map((s) => Number(s.trim())).filter((n) => !Number.isNaN(n) && n > 0); } },
});
const wcsAxesText = computed({
	get: () => (draft.value?.axes ?? []).join(", "),
	set: (text: string) => { if (draft.value) { draft.value.axes = text.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean); } },
});
// Per-system nickname fields (index 0 = G54 … 8 = G59.3) for the WCS table widget - a computed
// per index rather than one joined text field, since a nickname itself may contain commas/spaces.
// The probe-op placeholders in the template (a computed for the same vue-tsc reason as `hapticsAvailable`).
const probeDefaults = computed(() => DEFAULT_PROBE_COMMANDS);
const WCS_CODES = ["G54", "G55", "G56", "G57", "G58", "G59", "G59.1", "G59.2", "G59.3"];
const wcsNames = computed(() => WCS_CODES.map((_, i) => computed({
	get: () => draft.value?.names?.[i] ?? "",
	set: (v: string) => {
		if (!draft.value) { return; }
		const arr: Array<string> = draft.value.names ? [...draft.value.names] : [];
		while (arr.length <= i) { arr.push(""); }
		arr[i] = v;
		draft.value.names = arr;
	},
})));
const probeOpsItems = [
	{ title: i18n.global.t("plugins.flexibleLayouts.probe.opZ"), value: "z" },
	{ title: i18n.global.t("plugins.flexibleLayouts.probe.opX"), value: "x" },
	{ title: i18n.global.t("plugins.flexibleLayouts.probe.opY"), value: "y" },
	{ title: i18n.global.t("plugins.flexibleLayouts.probe.opCorner"), value: "corner" },
	{ title: i18n.global.t("plugins.flexibleLayouts.probe.opCentre"), value: "centre" },
];
const surfacingDirectionItems = [
	{ title: i18n.global.t("plugins.flexibleLayouts.surfacing.directionX"), value: "x" },
	{ title: i18n.global.t("plugins.flexibleLayouts.surfacing.directionY"), value: "y" },
];
function addGauge(): void {
	if (draft.value?.type === "gaugeCluster") { (draft.value.gauges ??= []).push({ label: "", omPath: "", min: 0, max: 100, unit: "", color: "primary" }); }
}
function addIndicator(): void {
	if (draft.value?.type === "indicators") { (draft.value.items ??= []).push({ label: "", omPath: "", trueColor: "success", falseColor: "grey", trueIcon: "mdi-circle", falseIcon: "mdi-circle-outline" }); }
}
function addSparkSeries(): void {
	if (draft.value?.type === "sparkline") { (draft.value.series ??= []).push({ omPath: "", color: "primary" }); }
}
function addRegion(): void {
	if (draft.value?.type === "hotspot") { (draft.value.regions ??= []).push({ x: 10, y: 10, w: 20, h: 20, command: "", label: "" }); }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function setRegionShapeKind(r: any, kind: string): void {
	if (kind === "rect") { delete r.shape; }
	else { r.shape = { kind }; }
}

const droCoordOptions = computed(() => [
	{ title: t("dro.work"), value: "work" },
	{ title: t("dro.machine"), value: "machine" },
]);
const selectButtonsOptions = computed(() => [
	{ title: t("profileSwitch.variantSelect"), value: "select" },
	{ title: t("profileSwitch.variantButtons"), value: "buttons" },
]);
const droAxesText = computed({
	get: () => (draft.value?.axes ?? []).join(", "),
	set: (text: string) => { if (draft.value) { draft.value.axes = text.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean); } },
});
const liveGlobalNames = computed(() => {
	const g = (machineStore.model as unknown as { global?: Map<string, unknown> }).global;
	return g instanceof Map ? Array.from(g.keys()).sort() : [];
});

/**
 * When the "global." combobox picks an EXISTING variable (not freehand text for one not yet
 * declared), default the input widget's inputKind from that variable's own current live type. This
 * doesn't remove manual choice - inferring it can't be done at all for a fresh/undeclared global,
 * and can't be done for command-template mode (there's no OM value to inspect, only whatever the
 * downstream command happens to expect) - but it removes the manual step for the common case of
 * pointing an input at a global that's already there.
 */
function onInputGlobalPicked(name: unknown): void {
	if (typeof name !== "string" || !name || !draft.value || draft.value.type !== "input") return;
	const g = (machineStore.model as unknown as { global?: Map<string, unknown> }).global;
	if (!(g instanceof Map) || !g.has(name)) return;
	const v = g.get(name);
	draft.value.inputKind = typeof v === "number" ? "number" : "text";
}

const iconPositionOptions = computed(() => [
	{ title: t("properties.iconPosTop"), value: "top" },
	{ title: t("properties.iconPosLeft"), value: "left" },
	{ title: t("properties.iconPosRight"), value: "right" },
	{ title: t("properties.iconPosBottom"), value: "bottom" },
]);

const labelPositionOptions = computed(() => [
	{ title: t("properties.labelPosTop"), value: "top" },
	{ title: t("properties.labelPosLeft"), value: "left" },
	{ title: t("properties.labelPosRight"), value: "right" },
	{ title: t("properties.labelPosBottom"), value: "bottom" },
]);

const gaugeVariantOptions = computed(() => [
	{ title: t("gaugeCluster.variantCircular"), value: "circular" },
	{ title: t("gaugeCluster.variantLinear"), value: "linear" },
]);

const actionOptions = computed(() => [
	{ title: t("properties.actionGcode"), value: "gcode" },
	{ title: t("properties.actionHttp"), value: "http" },
	{ title: t("properties.actionUrl"), value: "url" },
]);

const presetItems = computed(() =>
	OM_VALUE_PRESETS.map((p) => ({ title: t(`omPresets.${p.labelKey}`), value: p.path, raw: p })));

function applyPreset(path: string | null) {
	if (!path || !draft.value) {
		return;
	}
	const preset = OM_VALUE_PRESETS.find((p) => p.path === path) as OmPreset | undefined;
	if (!preset) {
		return;
	}
	draft.value.omPath = preset.path;
	draft.value.unit = preset.unit;
	if (!draft.value.label) {
		draft.value.label = t(`omPresets.${preset.labelKey}`);
	}
}

const preview = computed(() => {
	if (!draft.value || draft.value.type !== "value" || !draft.value.omPath) {
		return "—";
	}
	const v = resolveOmPath(machineStore.model, draft.value.omPath);
	return v === undefined || v === null ? "—" : String(v);
});

function save() {
	if (draft.value) {
		// Drop blank map rows, then the whole modifier if it has no effect, so unused config isn't saved.
		if (draft.value.modifier) {
			if (Array.isArray(draft.value.modifier.map)) {
				draft.value.modifier.map = draft.value.modifier.map.filter(
					(m: { from?: string; to?: string }) => (m.from ?? "") !== "" || (m.to ?? "") !== "");
			}
			if (!hasInputModifier(draft.value.modifier)) {
				delete draft.value.modifier;
			}
		}
		emit("save", {
			widget: draft.value as Widget,
			conditions: conditions.value.filter((r) => r.omPath.trim().length > 0),
			colors: colors.value,
			typography: typography.value,
			fit: fit.value,
			autoHeight: autoHeight.value,
			icon: (icon.value ?? "").trim() || undefined,
			tooltip: tooltip.value.trim() || undefined,
			lockWhilePrinting: lockWhilePrinting.value,
			panelChrome: draft.value.type === "builtinPanel" ? undefined : panelChrome.value,
			geometry: {
				x: Math.max(0, Math.round(geom.value.x) || 0),
				y: Math.max(0, Math.round(geom.value.y) || 0),
				w: Math.max(1, Math.round(geom.value.w) || 1),
				h: Math.max(1, Math.round(geom.value.h) || 1),
			},
		});
	}
	emit("update:modelValue", false);
}
</script>

<style scoped>
.flex-preview {
	position: relative;
	/* Default before previewStyle's inline height (computed from the widget's own placed size) applies. */
	height: 140px;
	overflow: auto;
	background: rgba(var(--v-theme-on-surface), 0.03);
}
/* Covers the rendered widget so the preview is non-interactive (sits above the shape's
   pointer-events:fill path, which a parent pointer-events:none can't override). */
.flex-preview-shield {
	position: absolute;
	inset: 0;
	z-index: 2;
}
.flex-color-input {
	width: 40px;
	height: 28px;
	border: 1px solid rgba(var(--v-border-color), 0.4);
	border-radius: 4px;
	background: none;
	cursor: pointer;
	padding: 0;
}
</style>
