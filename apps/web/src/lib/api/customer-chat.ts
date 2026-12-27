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

export interface VoiceTranscribeApiResponse {
  transcript: string;
  detected_language: string | null;
  model: string;
}

export async function transcribeCustomerVoice(
  audioBlob: Blob,
  filename: string,
  languageCode?: string
): Promise<VoiceTranscribeApiResponse> {
  const token = getAuthToken();
  if (!token) {
    throw new ApiError("Your session has expired. Please sign in again.", 401);
  }
  const baseUrl =
    process.env.NEXT_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, "") ||
    "http://localhost:8000";

  const formData = new FormData();
  formData.append("file", audioBlob, filename);
  if (languageCode) {
    formData.append("language_code", languageCode);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(`${baseUrl}/api/v1/customer/voice/transcribe`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const detail =
        data && typeof data === "object" && "detail" in data
          ? String((data as { detail: unknown }).detail)
          : `Voice transcription failed (${res.status}).`;
      throw new ApiError(detail, res.status);
    }
    return data as VoiceTranscribeApiResponse;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError("Voice transcription timed out. Please try again.", 0);
    }
    throw new ApiError("Unable to reach voice transcription service.", 0);
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function speakCustomerText(
  text: string,
  languageCode: string
): Promise<Blob> {
  const token = getAuthToken();
  if (!token) {
    throw new ApiError("Your session has expired. Please sign in again.", 401);
  }
  const baseUrl =
    process.env.NEXT_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, "") ||
    "http://localhost:8000";

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(`${baseUrl}/api/v1/customer/voice/speak`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text, language_code: languageCode }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      const detail =
        data && typeof data === "object" && "detail" in data
          ? String((data as { detail: unknown }).detail)
          : `Speech synthesis failed (${res.status}).`;
      throw new ApiError(detail, res.status);
    }
    return await res.blob();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError("Speech synthesis timed out. Please try again.", 0);
    }
    throw new ApiError("Unable to reach speech synthesis service.", 0);
  } finally {
    clearTimeout(timeoutId);
  }
}
