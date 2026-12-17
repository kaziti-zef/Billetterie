import {
  CalendarDays,
  History,
  ScanLine,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-vue-next";
import type { Role } from "../../api/types";

export interface NavigationItem {
  label: string;
  to: string;
  icon: LucideIcon;
}

export const roleLabels: Record<Role, string> = {
  SUPER_ADMIN: "Administrateur",
  GESTIONNAIRE: "Gestionnaire",
  AGENT: "Agent d'accueil",
};

export function navigationForRole(role: Role): NavigationItem[] {
  if (role === "AGENT") {
    return [
      { label: "Scanner", to: "/scan", icon: ScanLine },
      { label: "Historique", to: "/scan/historique", icon: History },
      { label: "Compte", to: "/compte", icon: UserRound },
    ];
  }
  if (role === "GESTIONNAIRE") {
    return [
      { label: "Événements", to: "/evenements", icon: CalendarDays },
      { label: "Compte", to: "/compte", icon: UserRound },
    ];
  }
  return [
    { label: "Événements", to: "/evenements", icon: CalendarDays },
    { label: "Comptes", to: "/admin/comptes", icon: Users },
    { label: "Scanner", to: "/scan", icon: ScanLine },
    { label: "Compte", to: "/compte", icon: UserRound },
  ];
}

/** Un lien est actif sur sa page et ses sous-pages (/evenements/... reste « Événements »). */
export function isActivePath(current: string, target: string): boolean {
  if (target === "/scan") return current === "/scan";
  if (target === "/evenements") return current.startsWith("/evenements") || current.startsWith("/billets") || current.startsWith("/admin/evenements");
  return current === target || current.startsWith(`${target}/`);
}
