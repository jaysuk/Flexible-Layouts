<template>
	<!-- Stock Macros page content -->
	<div class="fb-macros fill-height">
		<AccessMacroList />
	</div>
</template>

<script setup lang="ts">
import AccessMacroList from "../../widgets/AccessMacroList.vue";
</script>

<style scoped>
.fb-macros { min-height: 0; }
</style>
