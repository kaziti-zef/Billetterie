<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { ChevronRight, Plus, Search, Users } from "lucide-vue-next";
import { listUsers } from "../../api/users";
import type { UserRecord } from "../../api/users";
import type { Role } from "../../api/types";
import { useToast } from "../../composables/useToast";
import BaseBadge from "../../components/ui/BaseBadge.vue";
import BaseButton from "../../components/ui/BaseButton.vue";
import BaseEmpty from "../../components/ui/BaseEmpty.vue";
import BaseSpinner from "../../components/ui/BaseSpinner.vue";

const toast = useToast();
const users = ref<UserRecord[]>([]);
const search = ref("");
const role = ref("");
const loading = ref(true);
const error = ref(false);
const total = ref(0);
const page = ref(1);
let timer: number | undefined;

const roleOptions = [
  { value: "", label: "Tous" },
  { value: "GESTIONNAIRE", label: "Gestionnaires" },
  { value: "AGENT", label: "Agents" },
  { value: "SUPER_ADMIN", label: "Admins" },
];
const roleName: Record<Role, string> = {
  GESTIONNAIRE: "Gestionnaire",
  AGENT: "Agent",
  SUPER_ADMIN: "Administrateur",
};

async function load(reset = true): Promise<void> {
  if (reset) {
    loading.value = true;
    page.value = 1;
    error.value = false;
  }
  try {
    const result = await listUsers({
      page: page.value,
      pageSize: 20,
      search: search.value.trim() || undefined,
      role: role.value || undefined,
    });
    users.value = reset ? result.data : [...users.value, ...result.data];
    total.value = result.pagination.total;
  } catch {
    error.value = true;
    toast.error("Impossible de charger les comptes.");
  } finally {
    loading.value = false;
  }
}

function scheduleLoad(): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void load(), 300);
}
watch([search, role], scheduleLoad);
onMounted(() => void load());
</script>

<template>
  <div>
    <header class="flex items-end justify-between gap-4">
      <div>
        <h1 class="page-title">
          Comptes
        </h1>
        <p class="mt-1 text-[0.9375rem] text-fg-muted">
          Gestionnaires, agents d'accueil et administrateurs.
        </p>
      </div>
      <BaseButton @click="$router.push('/admin/comptes/nouveau')">
        <Plus :size="18" /><span class="hidden sm:inline">Nouveau compte</span>
      </BaseButton>
    </header>

    <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
      <label class="relative flex-1">
        <Search
          class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-subtle"
          :size="18"
        />
        <input
          v-model="search"
          type="search"
          class="field pl-10"
          placeholder="Rechercher un nom ou un email"
          aria-label="Rechercher un compte"
        >
      </label>
      <div class="flex gap-2 overflow-x-auto [scrollbar-width:none]">
        <button
          v-for="option in roleOptions"
          :key="option.value"
          class="chip"
          :class="{ 'chip-active': role === option.value }"
          @click="role = option.value"
        >
          {{ option.label }}
        </button>
      </div>
    </div>

    <div class="mt-4">
      <BaseSpinner v-if="loading" />
      <BaseEmpty
        v-else-if="error && users.length === 0"
        title="Chargement impossible"
      >
        <BaseButton
          variant="secondary"
          class="mt-3"
          @click="load()"
        >
          Réessayer
        </BaseButton>
      </BaseEmpty>
      <BaseEmpty
        v-else-if="users.length === 0"
        :icon="Users"
        title="Aucun compte trouvé"
      />
      <template v-else>
        <p class="mb-2 text-sm text-fg-muted tabular">
          {{ total }} compte{{ total > 1 ? "s" : "" }}
        </p>
        <ul class="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-card">
          <li
            v-for="user in users"
            :key="user.id"
          >
            <RouterLink
              :to="`/admin/comptes/${user.id}`"
              class="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2/60"
            >
              <span
                class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-fg-muted"
                :class="{ 'opacity-50': !user.isActive }"
              >
                {{ user.firstName[0] }}{{ user.lastName[0] }}
              </span>
              <div
                class="min-w-0 flex-1"
                :class="{ 'opacity-60': !user.isActive }"
              >
                <p class="truncate font-medium">{{ user.firstName }} {{ user.lastName }}</p>
                <p class="truncate text-sm text-fg-muted">{{ user.email }}</p>
              </div>
              <span class="hidden text-sm text-fg-muted sm:block">{{ roleName[user.role] }}</span>
              <BaseBadge
                v-if="!user.isActive"
                label="Désactivé"
                tone="danger"
              />
              <ChevronRight
                :size="17"
                class="shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5"
              />
            </RouterLink>
          </li>
        </ul>
        <BaseButton
          v-if="users.length < total"
          class="mt-3"
          block
          variant="secondary"
          @click="page += 1; load(false)"
        >
          Charger plus
        </BaseButton>
      </template>
    </div>
  </div>
</template>
