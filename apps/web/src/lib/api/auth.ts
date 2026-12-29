import { apiRequest } from "@/lib/api/client";

export type BackendUserRole = "customer" | "employee" | "admin";

export interface AuthUser {
  id: string;
  full_name: string;
  email: string;
  role: BackendUserRole;
  preferred_language: string;
  spoken_language?: string;
  is_active: boolean;
  department?: string;
  skills?: string[];
  qualifications?: string[];
  experience_years?: number;
  languages?: string[];
  language_proficiency?: Record<string, string>;
  is_available?: boolean;
  max_capacity?: number;
  created_at: string;
  updated_at: string;
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
  role: "customer" | "employee";
  preferred_language?: string;
}

export interface RegisterApiResponse {
  message: string;
  user: AuthUser;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LoginApiResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: AuthUser;
}

export interface LogoutApiResponse {
  message: string;
}

export async function registerUser(
  payload: RegisterPayload
): Promise<RegisterApiResponse> {
  return apiRequest<RegisterApiResponse>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function loginUser(
  payload: LoginPayload
): Promise<LoginApiResponse> {
  return apiRequest<LoginApiResponse>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchCurrentUser(token: string): Promise<AuthUser> {
  return apiRequest<AuthUser>("/api/v1/auth/me", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export async function logoutUser(token: string): Promise<LogoutApiResponse> {
  return apiRequest<LogoutApiResponse>("/api/v1/auth/logout", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

export function getDashboardPathForRole(role: BackendUserRole): string {
  switch (role) {
    case "customer":
      return "/customer/dashboard";
    case "employee":
      return "/employee/dashboard";
    case "admin":
      return "/admin/dashboard";
  }
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
