from app.services.ai.chat import ChatService
from app.services.ai.client import SarvamClient
from app.services.ai.speech import SpeechService
from app.services.ai.translation import TranslationService


def get_sarvam_client() -> SarvamClient:
    """Provide a configured SarvamClient instance."""
    return SarvamClient()


def get_chat_service() -> ChatService:
    """Provide a ChatService backed by Sarvam 105B."""
    return ChatService(client=get_sarvam_client())


def get_translation_service() -> TranslationService:
    """Provide a TranslationService backed by Sarvam Mayura."""
    return TranslationService(client=get_sarvam_client())


def get_speech_service() -> SpeechService:
    """Provide a SpeechService backed by Saaras v4 and Bulbul v4 Flash."""
    return SpeechService(client=get_sarvam_client())
