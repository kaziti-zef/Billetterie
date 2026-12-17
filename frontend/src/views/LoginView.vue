<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Eye, EyeOff } from "lucide-vue-next";
import { ApiError } from "../api/client";
import { useAuthStore } from "../stores/auth";
import { useToast } from "../composables/useToast";
import AppLogo from "../components/layout/AppLogo.vue";
import AppearanceToggle from "../components/ui/AppearanceToggle.vue";
import BaseButton from "../components/ui/BaseButton.vue";
import BaseInput from "../components/ui/BaseInput.vue";

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const toast = useToast();
const email = ref("");
const password = ref("");
const passwordVisible = ref(false);
const loading = ref(false);
const error = ref("");

async function submit(): Promise<void> {
  error.value = "";
  loading.value = true;
  try {
    await auth.signIn(email.value.trim(), password.value);
    const redirect = typeof route.query.redirect === "string" ? route.query.redirect : "/";
    await router.replace(auth.user?.mustChangePassword ? "/mot-de-passe" : redirect);
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) {
      error.value = "Email ou mot de passe incorrect.";
    } else if (cause instanceof ApiError && cause.status === 429) {
      error.value = "Trop de tentatives. Réessayez dans quelques minutes.";
    } else if (cause instanceof ApiError && cause.status === 400) {
      error.value = cause.message;
    } else {
      toast.error(cause instanceof ApiError ? cause.message : "Connexion impossible.");
    }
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
    <section class="w-full max-w-[360px]">
      <AppLogo size="lg" />
      <h1 class="mt-10 text-2xl font-semibold tracking-[-0.02em]">
        Connexion
      </h1>
      <p class="mt-1.5 text-[0.9375rem] text-fg-muted">
        Accédez à votre espace avec les identifiants reçus de l'organisateur.
      </p>

      <form
        class="mt-8 space-y-4"
        @submit.prevent="submit"
      >
        <BaseInput
          v-model="email"
          label="Adresse email"
          type="email"
          autocomplete="username"
          inputmode="email"
          placeholder="nom@exemple.com"
          required
          enterkeyhint="next"
        />
        <div class="relative">
          <BaseInput
            v-model="password"
            label="Mot de passe"
            :type="passwordVisible ? 'text' : 'password'"
            autocomplete="current-password"
            required
            enterkeyhint="go"
          />
          <button
            type="button"
            class="absolute bottom-0 right-0 grid min-h-touch min-w-touch place-items-center rounded-lg text-fg-subtle transition-colors hover:text-fg"
            :aria-label="passwordVisible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
            @click="passwordVisible = !passwordVisible"
          >
            <EyeOff
              v-if="passwordVisible"
              :size="18"
            />
            <Eye
              v-else
              :size="18"
            />
          </button>
        </div>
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
          Se connecter
        </BaseButton>
      </form>

      <p class="mt-10 text-xs text-fg-subtle">
        Mot de passe oublié ? Demandez une réinitialisation à l'administrateur.
      </p>
    </section>
  </main>
</template>
