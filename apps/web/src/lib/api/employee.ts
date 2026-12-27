import type { AuthUser } from "@/lib/api/auth";
import { ApiError, apiRequest } from "@/lib/api/client";
import type {
  BackendTicketPriority,
  BackendTicketStatus,
  CustomerNotification,
  CustomerTicket,
} from "@/lib/api/customer";
import type { BackendChatMessage } from "@/lib/api/customer-chat";
import { getAuthToken } from "@/lib/auth-storage";

export interface EmployeeDashboardSummary {
  total_assigned: number;
  open_count: number;
  in_progress_count: number;
  pending_count: number;
  resolved_count: number;
  urgent_count: number;
  avg_resolution_minutes: number | null;
}

export interface EmployeeTicketListResponse {
  items: CustomerTicket[];
  total: number;
  skip: number;
  limit: number;
}

export interface FetchEmployeeTicketsParams {
  status?: BackendTicketStatus;
  priority?: BackendTicketPriority;
  skip?: number;
  limit?: number;
}

export interface EmployeeInternalNote {
  id: string;
  ticket_id: string;
  author_id: string;
  author_name: string;
  note_text: string;
  created_at: string;
}

export interface EmployeeAuditLog {
  id: string;
  actor_id: string;
  actor_name: string;
  action_type: string;
  ticket_code: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface EmployeeCopilotSuggestion {
  summary: string;
  suggested_response: string;
  suggested_next_actions: string[];
  model: string;
}

export interface EmployeeAiContextResponse {
  ai_integrated: boolean;
  ticket: CustomerTicket;
  conversation_history: BackendChatMessage[];
  internal_notes: EmployeeInternalNote[];
  existing_ai_summary: string | null;
  category: string;
  priority: BackendTicketPriority;
  copilot_suggestion: EmployeeCopilotSuggestion | null;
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

async function employeeRequest<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  const auth = requireAuthHeaders();
  for (const [k, v] of Object.entries(auth)) {
    headers.set(k, v);
  }
  return apiRequest<T>(path, { ...options, headers });
}

export async function fetchEmployeeDashboardSummary(): Promise<EmployeeDashboardSummary> {
  return employeeRequest<EmployeeDashboardSummary>(
    "/api/v1/employee/dashboard/summary",
    { method: "GET" }
  );
}

export async function fetchEmployeeTickets(
  params: FetchEmployeeTicketsParams = {}
): Promise<EmployeeTicketListResponse> {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.priority) query.set("priority", params.priority);
  if (params.skip !== undefined) query.set("skip", String(params.skip));
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  const qs = query.toString();
  return employeeRequest<EmployeeTicketListResponse>(
    qs ? `/api/v1/employee/tickets?${qs}` : "/api/v1/employee/tickets",
    { method: "GET" }
  );
}

export async function updateEmployeeTicketStatus(
  ticketId: string,
  status: BackendTicketStatus
): Promise<CustomerTicket> {
  return employeeRequest<CustomerTicket>(
    `/api/v1/employee/tickets/${encodeURIComponent(ticketId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }
  );
}

export async function createEmployeeInternalNote(
  ticketId: string,
  noteText: string
): Promise<EmployeeInternalNote> {
  return employeeRequest<EmployeeInternalNote>(
    `/api/v1/employee/tickets/${encodeURIComponent(ticketId)}/notes`,
    {
      method: "POST",
      body: JSON.stringify({ note_text: noteText }),
    }
  );
}

export async function fetchEmployeeActivity(
  limit = 20
): Promise<EmployeeAuditLog[]> {
  return employeeRequest<EmployeeAuditLog[]>(
    `/api/v1/employee/activity?limit=${limit}`,
    { method: "GET" }
  );
}

export async function fetchEmployeeTicketAiContext(
  ticketId: string,
  includeSuggestions = false
): Promise<EmployeeAiContextResponse> {
  const qs = includeSuggestions ? "?include_suggestions=true" : "";
  return employeeRequest<EmployeeAiContextResponse>(
    `/api/v1/employee/tickets/${encodeURIComponent(ticketId)}/ai-context${qs}`,
    {
      method: "GET",
      timeoutMs: includeSuggestions ? 30_000 : undefined,
    }
  );
}

export async function sendEmployeeReply(
  ticketId: string,
  messageText: string,
  translateToCustomerLanguage = true
): Promise<BackendChatMessage> {
  return employeeRequest<BackendChatMessage>(
    `/api/v1/employee/tickets/${encodeURIComponent(ticketId)}/messages`,
    {
      method: "POST",
      body: JSON.stringify({
        message_text: messageText,
        translate_to_customer_language: translateToCustomerLanguage,
      }),
    }
  );
}

export async function fetchEmployeeNotifications(
  unreadOnly = false
): Promise<CustomerNotification[]> {
  const path = unreadOnly
    ? "/api/v1/employee/notifications?unread_only=true"
    : "/api/v1/employee/notifications";
  return employeeRequest<CustomerNotification[]>(path, { method: "GET" });
}

export async function markEmployeeNotificationRead(
  notificationId: string
): Promise<CustomerNotification> {
  return employeeRequest<CustomerNotification>(
    `/api/v1/employee/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: "PATCH" }
  );
}

export interface EmployeeProfileUpdatePayload {
  full_name?: string;
  preferred_language?: string;
  department?: string;
  skills?: string[];
  qualifications?: string[];
  experience_years?: number;
  languages?: string[];
  language_proficiency?: Record<string, string>;
  is_available?: boolean;
  max_capacity?: number;
}

export async function updateEmployeeProfile(
  payload: EmployeeProfileUpdatePayload
): Promise<AuthUser> {
  return employeeRequest<AuthUser>("/api/v1/employee/profile", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
