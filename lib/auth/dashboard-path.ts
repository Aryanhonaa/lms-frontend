import type { Role } from "@/types/domain";

export function getDashboardPath(role: Role): "/admin" | "/trainer" | "/trainee" | "/team-lead" {
  if (role === "SUPER_ADMIN" || role === "ADMIN") {
    return "/admin";
  }

  if (role === "TRAINER") {
    return "/trainer";
  }

  if (role === "TEAM_LEAD") {
    return "/team-lead";
  }

  return "/trainee";
}
