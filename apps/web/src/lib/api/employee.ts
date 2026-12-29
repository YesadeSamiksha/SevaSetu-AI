import type { AuthUser } from "@/lib/api/auth";
import { apiRequest } from "@/lib/api/client";
import { getAuthToken } from "@/lib/auth-storage";
import type {
  CustomerNotification,
  CustomerTicket,
} from "@/lib/api/customer";
import type { BackendChatMessage } from "@/lib/api/customer-chat";

export interface BackendTicket {
  id: string;
  ticket_code: string;
  customer_id: string;
  assigned_employee_id: string | null;
  title: string;
  description: string;
  order_ref: string | null;
  category: string;
  priority: "low" | "medium" | "high" | "urgent";
  status: "open" | "assigned" | "in_progress" | "pending" | "resolved" | "closed";
  detected_language: string;
  ai_summary: string | null;
  suggested_policy: string | null;
  suggested_reply: string | null;
  confidence_score: number | null;
  sla_deadline: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmployeeTicketListResponse {
  items: BackendTicket[];
  total: number;
  skip: number;
  limit: number;
}

export interface EmployeeInternalNote {
  id: string;
  ticket_id: string;
  author_id: string;
  author_name: string;
  note_text: string;
  created_at: string;
}

export interface EmployeeCopilotSuggestion {
  summary: string;
  suggested_response: string;
  suggested_next_actions: string[];
  model: string;
}

export interface EmployeeDashboardSummary {
  total_assigned: number;
  open_count: number;
  in_progress_count: number;
  pending_count: number;
  resolved_count: number;
  urgent_count: number;
  avg_resolution_minutes: number | null;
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

export interface EmployeeAiContextResponse {
  ticket_id?: string;
  ticket_code?: string;
  ai_integrated?: boolean;
  ticket?: CustomerTicket;
  conversation_history?: BackendChatMessage[];
  internal_notes?: EmployeeInternalNote[];
  existing_ai_summary?: string | null;
  category?: string;
  priority?: string;
  copilot_suggestion?: EmployeeCopilotSuggestion | null;
  summary?: string | null;
  suggested_response?: string | null;
  suggested_next_actions?: string[];
  message_count?: number;
}

function authHeaders(): HeadersInit {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchEmployeeTickets(
  includeUnassigned = true
): Promise<BackendTicket[]> {
  const query = new URLSearchParams({
    limit: "50",
    include_unassigned: includeUnassigned ? "true" : "false",
  });
  const res = await apiRequest<EmployeeTicketListResponse | BackendTicket[]>(
    `/api/v1/employee/tickets?${query.toString()}`,
    { method: "GET", headers: authHeaders() }
  );
  return Array.isArray(res) ? res : res.items ?? [];
}

export async function fetchEmployeeTicketMessages(
  ticketId: string
): Promise<BackendChatMessage[]> {
  return apiRequest<BackendChatMessage[]>(
    `/api/v1/employee/tickets/${encodeURIComponent(ticketId)}/messages`,
    { method: "GET", headers: authHeaders() }
  );
}

export async function sendEmployeeTicketReply(
  ticketId: string,
  messageText: string,
  language?: string
): Promise<BackendChatMessage> {
  return apiRequest<BackendChatMessage>(
    `/api/v1/employee/tickets/${encodeURIComponent(ticketId)}/reply`,
    {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        message_text: messageText,
        ...(language ? { language } : {}),
      }),
    }
  );
}

export async function updateEmployeeTicketStatus(
  ticketId: string,
  status: "open" | "assigned" | "in_progress" | "pending" | "resolved" | "closed"
): Promise<BackendTicket> {
  return apiRequest<BackendTicket>(
    `/api/v1/employee/tickets/${encodeURIComponent(ticketId)}/status`,
    {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({ status }),
    }
  );
}

export async function fetchEmployeeAiContext(
  ticketId: string,
  includeSuggestions = true
): Promise<EmployeeAiContextResponse> {
  return apiRequest<EmployeeAiContextResponse>(
    `/api/v1/employee/tickets/${encodeURIComponent(ticketId)}/ai-context?include_suggestions=${includeSuggestions ? "true" : "false"}`,
    { method: "GET", headers: authHeaders() }
  );
}

export async function fetchEmployeeTicketAiContext(
  ticketId: string,
  includeSuggestions = false
): Promise<EmployeeAiContextResponse> {
  return fetchEmployeeAiContext(ticketId, includeSuggestions);
}

export async function fetchEmployeeDashboardSummary(): Promise<EmployeeDashboardSummary> {
  return apiRequest<EmployeeDashboardSummary>(
    "/api/v1/employee/dashboard/summary",
    { method: "GET", headers: authHeaders() }
  );
}

export async function fetchEmployeeActivity(
  limit = 20
): Promise<EmployeeAuditLog[]> {
  return apiRequest<EmployeeAuditLog[]>(
    `/api/v1/employee/activity?limit=${limit}`,
    { method: "GET", headers: authHeaders() }
  );
}

export async function fetchEmployeeNotifications(
  unreadOnly = false
): Promise<CustomerNotification[]> {
  const qs = unreadOnly ? "?unread_only=true" : "";
  return apiRequest<CustomerNotification[]>(
    `/api/v1/employee/notifications${qs}`,
    { method: "GET", headers: authHeaders() }
  );
}

export async function markEmployeeNotificationRead(
  notificationId: string
): Promise<CustomerNotification> {
  return apiRequest<CustomerNotification>(
    `/api/v1/employee/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: "PATCH", headers: authHeaders() }
  );
}

export async function fetchEmployeeInternalNotes(
  ticketId: string
): Promise<EmployeeInternalNote[]> {
  return apiRequest<EmployeeInternalNote[]>(
    `/api/v1/employee/tickets/${encodeURIComponent(ticketId)}/notes`,
    { method: "GET", headers: authHeaders() }
  );
}

export async function createEmployeeInternalNote(
  ticketId: string,
  noteText: string
): Promise<EmployeeInternalNote> {
  return apiRequest<EmployeeInternalNote>(
    `/api/v1/employee/tickets/${encodeURIComponent(ticketId)}/notes`,
    {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ note_text: noteText }),
    }
  );
}

export async function sendEmployeeReply(
  ticketId: string,
  messageText: string,
  translateToCustomerLanguage = true
): Promise<BackendChatMessage> {
  return apiRequest<BackendChatMessage>(
    `/api/v1/employee/tickets/${encodeURIComponent(ticketId)}/messages`,
    {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        message_text: messageText,
        translate_to_customer_language: translateToCustomerLanguage,
      }),
    }
  );
}

export async function updateEmployeeProfile(
  payload: EmployeeProfileUpdatePayload
): Promise<AuthUser> {
  return apiRequest<AuthUser>("/api/v1/employee/profile", {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
}
