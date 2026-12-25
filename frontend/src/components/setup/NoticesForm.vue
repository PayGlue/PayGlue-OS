// Copyright (c) 2026 PayGlue by André Nünninghoff
// Licensed under the Business Source License 1.1, see LICENSE.md

<script setup lang="ts">
import { ref, useId } from 'vue'
import FormField from '../ui/FormField.vue'
import FormMessage from './FormMessage.vue'
import RadioChoice from './RadioChoice.vue'
import type { Digest, NoticesPayload, SystemState } from '../../types/api'

const props = defineProps<{ state: SystemState; ownEmail: string; errors?: Record<string, string> }>()
const emit = defineEmits<{ save: [notices: NoticesPayload] }>()

const email = ref(props.state.notices.email || props.ownEmail)
const digest = ref<Digest>(props.state.notices.digest)
const id = useId()
</script>

<template>
  <form novalidate class="space-y-5" @submit.prevent="emit('save', { email: email.trim(), digest })">
    <FormField label="Send notices to" :input-id="id" hint="Can be a shared inbox." :error="errors?.email">
      <input :id="id" v-model="email" type="email" autocomplete="email" class="pg-input" />
    </FormField>
    <RadioChoice
      v-model="digest"
      legend="Daily summary"
      :options="[
        { value: 'off', label: 'Off' },
        { value: 'problems', label: 'Only on days with problems' },
        { value: 'daily', label: 'Every day' },
      ]"
    />
    <FormMessage v-if="state.mail.service === 'log'" tone="plain">There is no mail service yet, so these emails only appear in the log until you set one up.</FormMessage>
    <FormMessage v-if="errors?.form || errors?.digest" tone="bad">{{ errors.form || errors.digest }}</FormMessage>
    <slot />
  </form>
</template>
