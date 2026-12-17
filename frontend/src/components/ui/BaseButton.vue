<script setup lang="ts">
import { LoaderCircle } from "lucide-vue-next";

withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "danger" | "ghost" | "success";
    size?: "sm" | "md" | "lg";
    loading?: boolean;
    disabled?: boolean;
    block?: boolean;
    type?: "button" | "submit" | "reset";
  }>(),
  { variant: "primary", size: "md", type: "button" },
);
</script>

<template>
  <button
    :type="type"
    :disabled="disabled || loading"
    class="relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50"
    :class="[
      block ? 'w-full' : '',
      {
        'min-h-9 px-3 text-sm': size === 'sm',
        'min-h-touch px-4 text-[0.9375rem]': size === 'md',
        'min-h-[56px] px-5 text-base font-semibold': size === 'lg',
        'bg-primary text-primary-fg hover:bg-primary-hover': variant === 'primary',
        'border border-line-strong bg-surface text-fg hover:border-fg-subtle hover:bg-surface-2': variant === 'secondary',
        'bg-danger text-white hover:bg-danger/90': variant === 'danger',
        'bg-ok text-white hover:bg-ok/90': variant === 'success',
        'text-fg-muted hover:bg-surface-2 hover:text-fg': variant === 'ghost',
      },
    ]"
  >
    <LoaderCircle
      v-if="loading"
      class="animate-spin"
      :size="size === 'sm' ? 15 : 18"
      aria-hidden="true"
    />
    <slot />
  </button>
</template>
