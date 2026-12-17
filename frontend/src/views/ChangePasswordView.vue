<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { z } from "zod";
import { Check } from "lucide-vue-next";
import { ApiError } from "../api/client";
import { useAuthStore } from "../stores/auth";
import { useToast } from "../composables/useToast";
import AppLogo from "../components/layout/AppLogo.vue";
import AppearanceToggle from "../components/ui/AppearanceToggle.vue";
import BaseButton from "../components/ui/BaseButton.vue";
import BaseInput from "../components/ui/BaseInput.vue";

const auth = useAuthStore();
const router = useRouter();
const toast = useToast();
const currentPassword = ref("");
const newPassword = ref("");
const confirmation = ref("");
const loading = ref(false);
const error = ref("");

const passwordSchema = z
  .string()
  .min(8)
  .refine((value) => /\p{L}/u.test(value))
  .refine((value) => /\d/.test(value));
const checks = computed(() => [
  { label: "8 caractères minimum", ok: newPassword.value.length >= 8 },
  { label: "Au moins une lettre", ok: /\p{L}/u.test(newPassword.value) },
  { label: "Au moins un chiffre", ok: /\d/.test(newPassword.value) },
]);

async function submit(): Promise<void> {
  error.value = "";
  const parsed = passwordSchema.safeParse(newPassword.value);
  if (!parsed.success) {
    error.value = "Le nouveau mot de passe doit respecter les règles affichées.";
    return;
  }
  if (newPassword.value !== confirmation.value) {
    error.value = "Les mots de passe ne correspondent pas.";
    return;
  }
  loading.value = true;
  try {
    await auth.updatePassword(currentPassword.value, newPassword.value);
    toast.success("Mot de passe modifié.");
    await router.replace("/");
  } catch (cause) {
    error.value = cause instanceof ApiError ? cause.message : "Modification impossible.";
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <main class="relative flex min-h-screen flex-col items-center justify-center px-5 py-10">
    <div class="absolute right-4 top-4">
      <AppearanceToggle />
    </div>
    <section class="w-full max-w-[380px]">
      <AppLogo size="lg" />
      <h1 class="mt-10 text-2xl font-semibold tracking-[-0.02em]">
        Choisissez votre mot de passe
      </h1>
      <p class="mt-1.5 text-[0.9375rem] text-fg-muted">
        Pour sécuriser votre compte, remplacez le mot de passe temporaire avant de continuer.
      </p>
      <form
        class="mt-8 space-y-4"
        @submit.prevent="submit"
      >
        <BaseInput
          v-model="currentPassword"
          label="Mot de passe actuel"
          type="password"
          autocomplete="current-password"
          required
          enterkeyhint="next"
        />
        <BaseInput
          v-model="newPassword"
          label="Nouveau mot de passe"
          type="password"
          autocomplete="new-password"
          required
          enterkeyhint="next"
        />
        <ul class="grid gap-1.5 text-sm">
          <li
            v-for="check in checks"
            :key="check.label"
            class="flex items-center gap-2 transition-colors"
            :class="check.ok ? 'text-ok-ink' : 'text-fg-muted'"
          >
            <span
              class="grid h-4 w-4 place-items-center rounded-full border transition-colors"
              :class="check.ok ? 'border-ok bg-ok text-white' : 'border-line-strong'"
            >
              <Check
                v-if="check.ok"
                :size="11"
                :stroke-width="3"
              />
            </span>
            {{ check.label }}
          </li>
        </ul>
        <BaseInput
          v-model="confirmation"
          label="Confirmer le nouveau mot de passe"
          type="password"
          autocomplete="new-password"
          required
          enterkeyhint="done"
        />
        <p
          v-if="error"
          class="rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger-ink"
          role="alert"
        >
          {{ error }}
        </p>
        <BaseButton
          type="submit"
          size="lg"
          block
          :loading="loading"
          class="!mt-6"
        >
          Enregistrer le mot de passe
        </BaseButton>
      </form>
    </section>
  </main>
</template>
