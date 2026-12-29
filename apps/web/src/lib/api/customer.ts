import type { AuthUser } from "@/lib/api/auth";
import { ApiError, apiRequest, type ApiRequestOptions } from "@/lib/api/client";
import { getAuthToken } from "@/lib/auth-storage";

export type CustomerProfile = AuthUser;

export interface CustomerProfileUpdate {
  full_name?: string;
  preferred_language?: string;
  spoken_language?: string;
}

export interface LanguageCapability {
  code: string;
  bcp47: string;
  label: string;
  chat: boolean;
  translation: boolean;
  stt: boolean;
  tts: boolean;
}

export interface CustomerUiTranslateResponse {
  target_language: string;
  translations: Record<string, string>;
  translated: boolean;
  partial_failure: boolean;
}

export type BackendTicketPriority = "low" | "medium" | "high" | "urgent";

export type BackendTicketStatus =
  | "open"
  | "assigned"
  | "in_progress"
  | "pending"
  | "resolved"
  | "closed";

export interface CustomerTicket {
  id: string;
  ticket_code: string;
  customer_id: string;
  assigned_employee_id: string | null;
  order_ref: string | null;
  title: string;
  description: string;
  detected_language: string;
  category: string;
  priority: BackendTicketPriority;
  status: BackendTicketStatus;
  sla_deadline: string;
  ai_summary: string | null;
  suggested_policy: string | null;
  suggested_reply: string | null;
  confidence_score: number | null;
  classification_source?: string;
  assignment_status?: string;
  assignment_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerTicketListResponse {
  items: CustomerTicket[];
  total: number;
  skip: number;
  limit: number;
}

export interface FetchCustomerTicketsParams {
  status?: BackendTicketStatus;
  skip?: number;
  limit?: number;
}

export interface CustomerTicketCreateRequest {
  title: string;
  description: string;
  order_ref?: string | null;
  category?: string;
  detected_language?: string | null;
}

export interface CustomerNotification {
  id: string;
  user_id: string;
  message: string;
  notification_type: string;
  is_read: boolean;
  created_at: string;
}

function requireAuthHeaders(): HeadersInit {
  const token = getAuthToken();
  if (!token) {
    throw new ApiError(
      "Your session has expired. Please sign in again.",
      401
    );
  }
  return { Authorization: `Bearer ${token}` };
}

function toUserSafeError(err: unknown): ApiError {
  if (err instanceof ApiError) {
    if (err.status === 401) {
      return new ApiError(
        "Your session has expired. Please sign in again.",
        401
      );
    }
    if (err.status === 403) {
      return new ApiError(
        err.message || "You do not have permission to access this resource.",
        403
      );
    }
    if (err.status === 404) {
      return new ApiError(
        err.message || "The requested record could not be found.",
        404
      );
    }
    if (err.status >= 500) {
      return new ApiError(
        "A server error occurred while processing your request. Please try again.",
        err.status
      );
    }
    return err;
  }

  return new ApiError(
    "Unable to complete the request. Please try again.",
    0
  );
}

async function customerRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  const authHeaders = requireAuthHeaders();
  for (const [key, value] of Object.entries(authHeaders)) {
    headers.set(key, value);
  }

  try {
    return await apiRequest<T>(path, {
      ...options,
      headers,
    });
  } catch (err) {
    throw toUserSafeError(err);
  }
}

export async function fetchCustomerProfile(): Promise<CustomerProfile> {
  return customerRequest<CustomerProfile>("/api/v1/customer/profile", {
    method: "GET",
  });
}

export async function updateCustomerProfile(
  payload: CustomerProfileUpdate
): Promise<CustomerProfile> {
  return customerRequest<CustomerProfile>("/api/v1/customer/profile", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function fetchCustomerTickets(
  params: FetchCustomerTicketsParams = {}
): Promise<CustomerTicketListResponse> {
  const query = new URLSearchParams();
  if (params.status !== undefined) {
    query.set("status", params.status);
  }
  if (params.skip !== undefined) {
    query.set("skip", String(params.skip));
  }
  if (params.limit !== undefined) {
    query.set("limit", String(params.limit));
  }

  const qs = query.toString();
  const path = qs
    ? `/api/v1/customer/tickets?${qs}`
    : "/api/v1/customer/tickets";

  return customerRequest<CustomerTicketListResponse>(path, {
    method: "GET",
  });
}

export async function fetchCustomerTicketById(
  ticketId: string
): Promise<CustomerTicket> {
  return customerRequest<CustomerTicket>(
    `/api/v1/customer/tickets/${encodeURIComponent(ticketId)}`,
    { method: "GET" }
  );
}

export async function createCustomerTicket(
  payload: CustomerTicketCreateRequest
): Promise<CustomerTicket> {
  return customerRequest<CustomerTicket>("/api/v1/customer/tickets", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchCustomerNotifications(
  unreadOnly = false
): Promise<CustomerNotification[]> {
  const path = unreadOnly
    ? "/api/v1/customer/notifications?unread_only=true"
    : "/api/v1/customer/notifications";

  return customerRequest<CustomerNotification[]>(path, {
    method: "GET",
  });
}

export async function markCustomerNotificationRead(
  notificationId: string
): Promise<CustomerNotification> {
  return customerRequest<CustomerNotification>(
    `/api/v1/customer/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: "PATCH" }
  );
}

export async function fetchSupportedLanguages(): Promise<LanguageCapability[]> {
  return apiRequest<LanguageCapability[]>("/api/v1/customer/languages", {
    method: "GET",
  });
}

export async function translateCustomerUi(
  targetLanguage: string,
  strings: Record<string, string>
): Promise<CustomerUiTranslateResponse> {
  return customerRequest<CustomerUiTranslateResponse>(
    "/api/v1/customer/translate-ui",
    {
      method: "POST",
      timeoutMs: 30_000,
      body: JSON.stringify({
        target_language: targetLanguage,
        strings,
      }),
    }
  );
}
