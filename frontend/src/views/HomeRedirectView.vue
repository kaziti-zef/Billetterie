<script setup lang="ts">
import { onMounted } from "vue";
import { useRouter } from "vue-router";
import { resolveHome } from "../router";
import BaseSpinner from "../components/ui/BaseSpinner.vue";

const router = useRouter();
onMounted(async () => router.replace(await resolveHome()));
</script>

<template><BaseSpinner label="Ouverture de votre espace…" /></template>
