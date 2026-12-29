from typing import Any

from pydantic import BaseModel, Field


class ChatMessageInput(BaseModel):
    """Single message turn passed to Sarvam V2 Chat Completions."""

    role: str
    content: str


class SarvamChatResult(BaseModel):
    """Structured chat completion output."""

    content: str
    model: str
    finish_reason: str | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None


class TranslationResult(BaseModel):
    """Structured translation output preserving original and translated text."""

    original_text: str
    translated_text: str
    source_language: str
    target_language: str
    model: str


class TranscriptionResult(BaseModel):
    """Structured speech-to-text output."""

    transcript: str
    detected_language: str | None = None
    model: str


class SpeechSynthesisResult(BaseModel):
    """Structured text-to-speech output."""

    audio_bytes: bytes
    content_type: str = "audio/wav"
    language_code: str
    speaker: str
    model: str


class ToolExecutionResult(BaseModel):
    """Controlled result returned by a validated read-only backend tool."""

    tool_name: str
    verified: bool
    data: dict[str, Any] = Field(default_factory=dict)
    note: str = ""


class EmployeeCopilotSuggestion(BaseModel):
    """Structured employee copilot output (never auto-sent to customer)."""

    summary: str
    suggested_response: str
    suggested_next_actions: list[str]
    model: str
