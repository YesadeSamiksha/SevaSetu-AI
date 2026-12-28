import { apiRequest } from "@/lib/api/client";
import { getAuthToken } from "@/lib/auth-storage";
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

export interface EmployeeAiContextResponse {
  ticket_id: string;
  ticket_code: string;
  ai_integrated?: boolean;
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
