import { apiRequest } from "@/lib/api/client";
import { getAuthToken } from "@/lib/auth-storage";

export interface BackendChatMessage {
  id: string;
  ticket_id: string;
  sender_role: "customer" | "ai" | "employee";
  sender_id: string | null;
  original_text: string;
  translated_text: string | null;
  language: string;
  channel: "chat" | "voice";
  created_at: string;
}

export interface CustomerAiChatRequestBody {
  message: string;
  ticket_id?: string;
  preferred_language: string;
}

export interface CustomerAiChatApiResponse {
  status: string;
  ai_integrated: boolean;
  ticket_id: string;
  persisted_message: BackendChatMessage;
  ai_message: BackendChatMessage;
  reply_text: string;
  language: string;
  model: string;
}

function authHeaders(): HeadersInit {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function sendCustomerAiChat(
  body: CustomerAiChatRequestBody
): Promise<CustomerAiChatApiResponse> {
  return apiRequest<CustomerAiChatApiResponse>("/api/v1/customer/ai-chat", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
}

export async function fetchTicketMessages(
  ticketId: string
): Promise<BackendChatMessage[]> {
  return apiRequest<BackendChatMessage[]>(
    `/api/v1/customer/tickets/${encodeURIComponent(ticketId)}/messages`,
    {
      method: "GET",
      headers: authHeaders(),
    }
  );
}
