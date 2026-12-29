import { ApiError, apiRequest } from "@/lib/api/client";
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
  spoken_language?: string;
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

export interface VoiceTranscribeResponse {
  transcript: string;
  detected_language?: string | null;
  model?: string | null;
}

export async function transcribeCustomerVoice(
  audioBlob: Blob,
  languageCode?: string
): Promise<VoiceTranscribeResponse> {
  const formData = new FormData();
  formData.append("file", audioBlob, "recording.webm");
  if (languageCode) {
    formData.append("language_code", languageCode);
  }
  return apiRequest<VoiceTranscribeResponse>("/api/v1/customer/voice/transcribe", {
    method: "POST",
    headers: authHeaders(),
    body: formData,
  });
}

export async function speakCustomerText(
  text: string,
  languageCode: string
): Promise<Blob> {
  const baseUrl = (
    process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000"
  ).replace(/\/+$/, "");
  const res = await fetch(`${baseUrl}/api/v1/customer/voice/speak`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify({
      text,
      language_code: languageCode,
    }),
  });
  if (!res.ok) {
    let message = "Unable to synthesize voice audio.";
    try {
      const errBody = (await res.json()) as { detail?: string };
      if (errBody?.detail) message = errBody.detail;
    } catch {
      // Ignore non-JSON error bodies
    }
    throw new ApiError(message, res.status);
  }
  return res.blob();
}
