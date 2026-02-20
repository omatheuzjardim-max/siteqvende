
import { apiRequest } from "./queryClient";

export const adminAuth = {
  login: async (password: string) => {
    await apiRequest("POST", "/api/admin/login", { password });
  },
  logout: async () => {
    await apiRequest("POST", "/api/admin/logout");
  },
  checkAuth: async () => {
    try {
      await apiRequest("GET", "/api/admin/me");
      return true;
    } catch {
      return false;
    }
  }
};
