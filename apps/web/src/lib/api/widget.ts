import { apiRequest } from "@/lib/api/client";

export interface WidgetVisitorPayload {
  name: string;
  email: string;
  phone?: string;
  order_ref?: string;
  preferred_language?: string;
}

export interface WidgetTicket {
  id: string;
  ticket_code?: string;
  title?: string;
  subject?: string;
  category?: string;
  status: string;
  priority?: string;
  order_ref?: string | null;
  preferred_language?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
}

export interface WidgetMessage {
  id: string;
  ticket_id: string;
  sender_role: "customer" | "ai" | "employee";
  sender_id?: string | null;
  original_text: string;
  translated_text?: string | null;
  language?: string;
  channel?: "chat" | "voice";
  created_at: string;
}

export interface WidgetIdentifyResponse {
  visitor_id?: string;
  email: string;
  name?: string;
  full_name?: string;
  phone?: string | null;
  order_ref?: string | null;
  preferred_language?: string;
  returning?: boolean;
  is_returning?: boolean;
  tickets?: WidgetTicket[];
  customer?: {
    id?: string;
    email?: string;
    full_name?: string;
    name?: string;
    phone?: string | null;
    preferred_language?: string;
  };
}

export interface WidgetChatRequest {
  email: string;
  name?: string;
  phone?: string;
  message: string;
  ticket_id?: string;
  order_ref?: string;
  topic?: string;
  preferred_language: string;
  channel?: "chat" | "voice";
}

export interface WidgetChatResponse {
  status?: string;
  ai_integrated?: boolean;
  ticket_id: string;
  ticket_code?: string;
  ticket_status?: string;
  ticket?: WidgetTicket;
  persisted_message: WidgetMessage;
  ai_message: WidgetMessage;
  reply_text: string;
  language: string;
  model?: string;
  needs_human?: boolean;
}

export interface WidgetVoiceTranscribeResponse {
  transcript: string;
  detected_language?: string | null;
  model?: string | null;
}

export async function identifyWidgetVisitor(
  payload: WidgetVisitorPayload
): Promise<WidgetIdentifyResponse> {
  return apiRequest<WidgetIdentifyResponse>("/api/v1/widget/identify", {
    method: "POST",
    body: JSON.stringify({
      email: payload.email.trim(),
      name: payload.name.trim(),
      full_name: payload.name.trim(),
      phone: payload.phone?.trim() || undefined,
      order_ref: payload.order_ref?.trim() || undefined,
      preferred_language: payload.preferred_language || "en",
    }),
  });
}

export async function fetchWidgetTickets(
  email: string
): Promise<WidgetTicket[]> {
  const query = new URLSearchParams({ email: email.trim() }).toString();
  const res = await apiRequest<WidgetTicket[] | { items?: WidgetTicket[] }>(
    `/api/v1/widget/tickets?${query}`,
    { method: "GET" }
  );
  if (Array.isArray(res)) return res;
  if (res && Array.isArray(res.items)) return res.items;
  return [];
}

export async function fetchWidgetTicketMessages(
  ticketId: string,
  email: string
): Promise<WidgetMessage[]> {
  const query = new URLSearchParams({ email: email.trim() }).toString();
  const res = await apiRequest<
    WidgetMessage[] | { items?: WidgetMessage[]; messages?: WidgetMessage[] }
  >(`/api/v1/widget/tickets/${encodeURIComponent(ticketId)}/messages?${query}`, {
    method: "GET",
  });
  if (Array.isArray(res)) return res;
  if (res && Array.isArray(res.items)) return res.items;
  if (res && Array.isArray(res.messages)) return res.messages;
  return [];
}

export async function sendWidgetChat(
  body: WidgetChatRequest
): Promise<WidgetChatResponse> {
  return apiRequest<WidgetChatResponse>("/api/v1/widget/chat", {
    method: "POST",
    body: JSON.stringify({
      full_name: (body.name ?? "").trim() || body.email.split("@")[0],
      email: body.email.trim(),
      phone: body.phone?.trim() || undefined,
      order_ref: body.order_ref?.trim() || undefined,
      category: body.topic?.trim().toLowerCase() || "general",
      message: body.message,
      ticket_id: body.ticket_id || undefined,
      preferred_language: body.preferred_language || "en",
    }),
  });
}

export async function transcribeWidgetVoice(
  audioBlob: Blob,
  languageCode?: string,
  email?: string
): Promise<WidgetVoiceTranscribeResponse> {
  const formData = new FormData();
  formData.append("file", audioBlob, "recording.webm");
  if (languageCode) {
    formData.append("language_code", languageCode);
  }
  if (email?.trim()) {
    formData.append("email", email.trim());
  }
  return apiRequest<WidgetVoiceTranscribeResponse>(
    "/api/v1/widget/voice/transcribe",
    {
      method: "POST",
      body: formData,
    }
  );
}
