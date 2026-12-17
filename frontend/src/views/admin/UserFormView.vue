<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ArrowLeft, Check, Copy, RefreshCw } from "lucide-vue-next";
import { ApiError } from "../../api/client";
import { listEvents } from "../../api/events";
import { createUser, getUser, resetUserPassword, updateUser, type UserRecord } from "../../api/users";
import type { Event, Role } from "../../api/types";
import { useAuthStore } from "../../stores/auth";
import { useToast } from "../../composables/useToast";
import BaseButton from "../../components/ui/BaseButton.vue";
import BaseCard from "../../components/ui/BaseCard.vue";
import BaseInput from "../../components/ui/BaseInput.vue";
import BaseSpinner from "../../components/ui/BaseSpinner.vue";
import BaseModal from "../../components/ui/BaseModal.vue";
import ConfirmDialog from "../../components/ui/ConfirmDialog.vue";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const toast = useToast();
const id = computed(() => typeof route.params.id === "string" ? route.params.id : "");
const isNew = computed(() => !id.value);
const user = ref<UserRecord | null>(null);
const events = ref<Event[]>([]);
const loading = ref(true);
const saving = ref(false);
const email = ref("");
const firstName = ref("");
const lastName = ref("");
const role = ref<Role>("GESTIONNAIRE");
const temporaryPassword = ref("");
const eventIds = ref<string[]>([]);
const recap = ref<{ email: string; password: string } | null>(null);
const resetOpen = ref(false);
const resetPassword = ref("");
const confirmActive = ref(false);
const roles: { value: Role; label: string }[] = [
  { value: "GESTIONNAIRE", label: "Gestionnaire" },
  { value: "AGENT", label: "Agent" },
  { value: "SUPER_ADMIN", label: "Admin" },
];
const manageableEvents = computed(() => events.value);

function generatePassword(): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const numbers = "23456789";
  const all = letters + numbers;
  const randomIndex = (maximum: number) => crypto.getRandomValues(new Uint32Array(1))[0] % maximum;
  const chars = [
    letters[randomIndex(letters.length)],
    numbers[randomIndex(numbers.length)],
  ];
  while (chars.length < 10) chars.push(all[randomIndex(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

function generate(): void {
  temporaryPassword.value = generatePassword();
}

async function copyText(value: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value);
    toast.success("Copié.");
  } catch {
    toast.error("Impossible de copier.");
  }
}

async function save(): Promise<void> {
  saving.value = true;
  try {
    if (isNew.value) {
      if (!temporaryPassword.value) generate();
      const created = await createUser({
        email: email.value.trim(),
        firstName: firstName.value.trim(),
        lastName: lastName.value.trim(),
        role: role.value,
        temporaryPassword: temporaryPassword.value,
        eventIds: role.value === "SUPER_ADMIN" ? [] : eventIds.value,
      });
      recap.value = { email: created.email, password: temporaryPassword.value };
      return;
    }
    await updateUser(id.value, {
      firstName: firstName.value.trim(),
      lastName: lastName.value.trim(),
      role: role.value,
    });
    toast.success("Compte modifié.");
    await router.push("/admin/comptes");
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : "Enregistrement impossible.");
  } finally {
    saving.value = false;
  }
}

async function toggleActive(): Promise<void> {
  if (!user.value) return;
  saving.value = true;
  try {
    user.value = await updateUser(user.value.id, { isActive: !user.value.isActive });
    confirmActive.value = false;
    toast.success(user.value.isActive ? "Compte réactivé." : "Compte désactivé.");
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : "Modification impossible.");
  } finally {
    saving.value = false;
  }
}

async function doResetPassword(): Promise<void> {
  if (!user.value || resetPassword.value.length < 8 || !/\p{L}/u.test(resetPassword.value) || !/\d/.test(resetPassword.value)) {
    toast.error("Le mot de passe doit contenir 8 caractères, une lettre et un chiffre.");
    return;
  }
  saving.value = true;
  try {
    await resetUserPassword(user.value.id, resetPassword.value);
    recap.value = { email: user.value.email, password: resetPassword.value };
    resetOpen.value = false;
    resetPassword.value = "";
    toast.success("Mot de passe réinitialisé.");
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : "Réinitialisation impossible.");
  } finally {
    saving.value = false;
  }
}

async function load(): Promise<void> {
  loading.value = true;
  try {
    events.value = await listEvents();
    if (!isNew.value) {
      user.value = await getUser(id.value);
      email.value = user.value.email;
      firstName.value = user.value.firstName;
      lastName.value = user.value.lastName;
      role.value = user.value.role;
    }
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : "Impossible de charger le compte.");
    if (!isNew.value) await router.replace("/admin/comptes");
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="mx-auto max-w-xl">
    <button
      class="back-link"
      @click="router.push('/admin/comptes')"
    >
      <ArrowLeft :size="16" />Comptes
    </button>
    <h1 class="page-title mt-2">
      {{ isNew ? "Nouveau compte" : `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim() || "Compte" }}
    </h1>
    <p
      v-if="!isNew && user"
      class="mt-1 text-[0.9375rem] text-fg-muted"
    >
      {{ user.email }}
    </p>
    <BaseSpinner v-if="loading" />
    <template v-else>
      <BaseCard
        v-if="recap"
        class="mt-6 space-y-4"
      >
        <div class="flex items-center gap-3">
          <span class="grid h-9 w-9 place-items-center rounded-full bg-ok-soft text-ok-ink"><Check
            :size="18"
            :stroke-width="2.5"
          /></span>
          <div>
            <h2 class="section-title">
              Identifiants à transmettre
            </h2>
            <p class="text-sm text-fg-muted">
              Le mot de passe ne sera plus affiché ensuite.
            </p>
          </div>
        </div>
        <dl class="divide-y divide-line rounded-lg border border-line font-mono text-sm">
          <div class="flex justify-between gap-3 px-3 py-2.5">
            <dt class="font-sans text-fg-muted">
              Email
            </dt><dd class="truncate">
              {{ recap.email }}
            </dd>
          </div>
          <div class="flex justify-between gap-3 px-3 py-2.5">
            <dt class="font-sans text-fg-muted">
              Mot de passe
            </dt><dd>{{ recap.password }}</dd>
          </div>
        </dl>
        <div class="grid gap-2 sm:grid-cols-2">
          <BaseButton
            variant="secondary"
            @click="copyText(`Email : ${recap.email}\nMot de passe temporaire : ${recap.password}`)"
          >
            <Copy :size="17" />Copier
          </BaseButton>
          <BaseButton @click="router.push('/admin/comptes')">
            Terminer
          </BaseButton>
        </div>
      </BaseCard>

      <template v-else>
        <BaseCard class="mt-6">
          <form
            class="space-y-5"
            @submit.prevent="save"
          >
            <BaseInput
              v-if="isNew"
              v-model="email"
              label="Adresse email"
              type="email"
              autocomplete="email"
              required
            />
            <div class="grid gap-4 sm:grid-cols-2">
              <BaseInput
                v-model="firstName"
                label="Prénom"
                autocomplete="given-name"
                required
              />
              <BaseInput
                v-model="lastName"
                label="Nom"
                autocomplete="family-name"
                required
              />
            </div>
            <fieldset>
              <legend class="field-label mb-1.5">
                Rôle
              </legend>
              <div class="grid grid-cols-3 gap-1 rounded-lg bg-surface-2 p-1">
                <button
                  v-for="item in roles"
                  :key="item.value"
                  type="button"
                  class="min-h-10 rounded-md px-2 text-sm font-medium transition-colors"
                  :class="role === item.value ? 'bg-surface text-fg shadow-card' : 'text-fg-muted hover:text-fg'"
                  :aria-pressed="role === item.value"
                  @click="role = item.value; if (item.value === 'SUPER_ADMIN') eventIds = []"
                >
                  {{ item.label }}
                </button>
              </div>
              <p class="mt-1.5 text-xs text-fg-muted">
                {{ role === "GESTIONNAIRE" ? "Crée et envoie les billets de ses événements." : role === "AGENT" ? "Scanne les billets à l'entrée de ses événements." : "Accès complet : comptes, événements, templates." }}
              </p>
            </fieldset>
            <div v-if="isNew">
              <div class="flex items-end gap-2">
                <div class="flex-1">
                  <BaseInput
                    v-model="temporaryPassword"
                    label="Mot de passe temporaire"
                    autocomplete="new-password"
                    hint="8 caractères minimum, une lettre et un chiffre."
                    required
                  />
                </div>
                <BaseButton
                  type="button"
                  variant="secondary"
                  class="mb-[22px]"
                  @click="generate"
                >
                  <RefreshCw :size="16" />Générer
                </BaseButton>
              </div>
            </div>
            <fieldset v-if="isNew && role !== 'SUPER_ADMIN'">
              <legend class="field-label mb-1.5">
                Événements affectés
              </legend>
              <div
                v-if="manageableEvents.length"
                class="max-h-56 divide-y divide-line overflow-y-auto rounded-lg border border-line"
              >
                <label
                  v-for="event in manageableEvents"
                  :key="event.id"
                  class="flex min-h-touch cursor-pointer items-center gap-3 px-3 hover:bg-surface-2"
                >
                  <input
                    v-model="eventIds"
                    type="checkbox"
                    :value="event.id"
                    class="h-[18px] w-[18px] accent-[rgb(var(--primary))]"
                  >
                  <span class="flex-1 truncate">{{ event.name }}</span>
                  <span class="text-xs text-fg-muted">{{ event.status === "OUVERT" ? "Ouvert" : event.status === "BROUILLON" ? "Brouillon" : "Clôturé" }}</span>
                </label>
              </div>
              <p
                v-else
                class="text-sm text-fg-muted"
              >
                Aucun événement pour l'instant.
              </p>
            </fieldset>
            <BaseButton
              type="submit"
              size="lg"
              block
              :loading="saving"
            >
              {{ isNew ? "Créer le compte" : "Enregistrer" }}
            </BaseButton>
          </form>
        </BaseCard>

        <BaseCard
          v-if="!isNew && user"
          class="mt-4 space-y-4"
        >
          <h2 class="section-title">
            Accès
          </h2>
          <dl class="grid grid-cols-2 gap-3 text-sm">
            <div class="rounded-lg bg-surface-2 p-3">
              <dt class="text-fg-muted">
                Billets créés
              </dt><dd class="mt-0.5 text-lg font-semibold tabular">
                {{ user.counts?.ticketsCreated ?? 0 }}
              </dd>
            </div>
            <div class="rounded-lg bg-surface-2 p-3">
              <dt class="text-fg-muted">
                Scans
              </dt><dd class="mt-0.5 text-lg font-semibold tabular">
                {{ user.counts?.scans ?? 0 }}
              </dd>
            </div>
          </dl>
          <p class="text-sm text-fg-muted">
            Événements : {{ user.assignedEvents?.map((item) => item.name).join(", ") || "aucun" }}
          </p>
          <div class="flex flex-wrap gap-2 border-t border-line pt-4">
            <BaseButton
              variant="secondary"
              @click="resetOpen = true"
            >
              Réinitialiser le mot de passe
            </BaseButton>
            <BaseButton
              :variant="user.isActive ? 'ghost' : 'secondary'"
              :class="user.isActive ? '!text-danger-ink hover:!bg-danger-soft' : ''"
              :disabled="user.id === auth.user?.id"
              @click="confirmActive = true"
            >
              {{ user.isActive ? "Désactiver le compte" : "Réactiver le compte" }}
            </BaseButton>
          </div>
        </BaseCard>
      </template>
    </template>
    <BaseModal
      v-model="resetOpen"
      title="Réinitialiser le mot de passe"
      description="L'utilisateur devra le changer à sa prochaine connexion."
    >
      <div class="space-y-4">
        <div class="flex items-end gap-2">
          <div class="flex-1">
            <BaseInput
              v-model="resetPassword"
              label="Mot de passe temporaire"
              autocomplete="new-password"
              required
            />
          </div>
          <BaseButton
            variant="secondary"
            aria-label="Générer un mot de passe"
            @click="resetPassword = generatePassword()"
          >
            <RefreshCw :size="16" />
          </BaseButton>
        </div>
        <BaseButton
          block
          :loading="saving"
          @click="doResetPassword"
        >
          Réinitialiser
        </BaseButton>
      </div>
    </BaseModal>
    <ConfirmDialog
      v-model="confirmActive"
      :title="user?.isActive ? 'Désactiver le compte ?' : 'Réactiver le compte ?'"
      :message="user?.isActive ? 'L’utilisateur ne pourra plus se connecter.' : 'L’utilisateur pourra de nouveau se connecter.'"
      :danger="user?.isActive"
      :loading="saving"
      :confirm-label="user?.isActive ? 'Désactiver' : 'Réactiver'"
      @confirm="toggleActive"
    />
  </div>
</template>
