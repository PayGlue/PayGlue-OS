// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()

// PG-232: switching publication pushes the same named route with a different
// :tenantSlug. Vue reuses the component for that, so onMounted never runs
// again and every view that loads its data there keeps showing the previous
// publication until a manual reload. Keying the view on the slug remounts it,
// which fixes all of them at once rather than adding a watcher per view.
const tenantViewKey = computed(() => {
  const slug = route.params.tenantSlug
  return typeof slug === 'string' ? `t:${slug}` : 'no-tenant'
})
</script>

<template>
  <RouterView :key="tenantViewKey" />
</template>
