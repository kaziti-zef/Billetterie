import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";
import { useAuthStore } from "../stores/auth";
import { pinia } from "../stores";
import { listEvents } from "../api/events";
import { useToast } from "../composables/useToast";
import AppShell from "../components/layout/AppShell.vue";

declare module "vue-router" {
  interface RouteMeta {
    public?: boolean;
    roles?: ("SUPER_ADMIN" | "GESTIONNAIRE" | "AGENT")[];
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: "/login",
    name: "login",
    component: () => import("../views/LoginView.vue"),
    meta: { public: true },
  },
  {
    path: "/mot-de-passe",
    name: "change-password",
    component: () => import("../views/ChangePasswordView.vue"),
  },
  {
    path: "/",
    component: AppShell,
    children: [
      { path: "", name: "home", component: () => import("../views/HomeRedirectView.vue") },
      { path: "evenements", name: "events", component: () => import("../views/EventsView.vue") },
      { path: "compte", name: "account", component: () => import("../views/AccountView.vue") },
      {
        path: "evenements/:eventId/billets",
        name: "event-tickets",
        component: () => import("../views/gestionnaire/EventTicketsView.vue"),
        meta: { roles: ["GESTIONNAIRE", "SUPER_ADMIN"] },
      },
      {
        path: "evenements/:eventId/billets/nouveau",
        name: "ticket-create",
        component: () => import("../views/gestionnaire/TicketCreateView.vue"),
        meta: { roles: ["GESTIONNAIRE", "SUPER_ADMIN"] },
      },
      {
        path: "billets/:ticketId",
        name: "ticket-detail",
        component: () => import("../views/gestionnaire/TicketDetailView.vue"),
        meta: { roles: ["GESTIONNAIRE", "SUPER_ADMIN"] },
      },
      {
        path: "scan",
        name: "scan",
        component: () => import("../views/agent/ScanView.vue"),
        meta: { roles: ["AGENT", "SUPER_ADMIN"] },
      },
      {
        path: "scan/historique",
        name: "scan-history",
        component: () => import("../views/agent/ScanHistoryView.vue"),
        meta: { roles: ["AGENT"] },
      },
      {
        path: "admin/comptes",
        name: "users",
        component: () => import("../views/admin/UsersView.vue"),
        meta: { roles: ["SUPER_ADMIN"] },
      },
      {
        path: "admin/comptes/nouveau",
        name: "user-create",
        component: () => import("../views/admin/UserFormView.vue"),
        meta: { roles: ["SUPER_ADMIN"] },
      },
      {
        path: "admin/comptes/:id",
        name: "user-edit",
        component: () => import("../views/admin/UserFormView.vue"),
        meta: { roles: ["SUPER_ADMIN"] },
      },
      {
        path: "admin/evenements/nouveau",
        name: "event-create",
        component: () => import("../views/admin/EventFormView.vue"),
        meta: { roles: ["SUPER_ADMIN"] },
      },
      {
        path: "admin/evenements/:eventId",
        name: "event-admin",
        component: () => import("../views/admin/EventAdminView.vue"),
        meta: { roles: ["SUPER_ADMIN"] },
      },
      {
        path: "admin/evenements/:eventId/classes/:categoryId/template",
        name: "template-editor",
        component: () => import("../views/admin/TemplateEditorView.vue"),
        meta: { roles: ["SUPER_ADMIN"] },
      },
    ],
  },
  { path: "/:pathMatch(.*)*", redirect: "/" },
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

router.beforeEach(async (to) => {
  const auth = useAuthStore(pinia);
  await auth.initialize();

  if (to.meta.public) {
    if (auth.isAuthenticated) {
      return auth.user?.mustChangePassword ? "/mot-de-passe" : "/";
    }
    return true;
  }
  if (!auth.isAuthenticated) {
    return { path: "/login", query: { redirect: to.fullPath } };
  }
  if (auth.user?.mustChangePassword && to.path !== "/mot-de-passe") {
    return "/mot-de-passe";
  }
  if (!auth.user?.mustChangePassword && to.path === "/mot-de-passe") {
    return "/";
  }
  if (to.meta.roles && auth.user && !to.meta.roles.includes(auth.user.role)) {
    return "/";
  }
  return true;
});

router.afterEach((to) => {
  document.title = `${String(to.meta.title ?? "Billetterie")} · ${import.meta.env.VITE_APP_NAME || "Billetterie"}`;
});

window.addEventListener("billetterie:session-expired", () => {
  useToast().info("Session expirée, reconnectez-vous.");
  void router.replace({ path: "/login", query: { redirect: router.currentRoute.value.fullPath } });
});
window.addEventListener("billetterie:password-required", () => {
  void router.replace("/mot-de-passe");
});

export async function resolveHome(): Promise<string> {
  const auth = useAuthStore(pinia);
  if (auth.user?.role === "AGENT") return "/scan";
  if (auth.user?.role === "GESTIONNAIRE") {
    try {
      const events = await listEvents();
      const open = events.filter((event) => event.status === "OUVERT");
      if (open.length === 1) return `/evenements/${open[0].id}/billets`;
    } catch {
      // The events page displays the API error if the list is unavailable.
    }
  }
  return "/evenements";
}
