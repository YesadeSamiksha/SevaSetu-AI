from pydantic import BaseModel


class LanguageCapability(BaseModel):
    """Capability-driven language metadata verified against Sarvam AI docs."""

    code: str
    bcp47: str
    label: str
    chat: bool = True
    translation: bool = True
    stt: bool = True
    tts: bool = True


# Verified against docs.sarvam.ai for mayura:v1, bulbul:v4-flash, and saaras:v4
SUPPORTED_LANGUAGES: tuple[LanguageCapability, ...] = (
    LanguageCapability(code="en", bcp47="en-IN", label="English"),
    LanguageCapability(code="hi", bcp47="hi-IN", label="हिन्दी (Hindi)"),
    LanguageCapability(code="mr", bcp47="mr-IN", label="मराठी (Marathi)"),
    LanguageCapability(code="ta", bcp47="ta-IN", label="தமிழ் (Tamil)"),
    LanguageCapability(code="te", bcp47="te-IN", label="తెలుగు (Telugu)"),
    LanguageCapability(code="bn", bcp47="bn-IN", label="বাংলা (Bengali)"),
    LanguageCapability(code="kn", bcp47="kn-IN", label="ಕನ್ನಡ (Kannada)"),
    LanguageCapability(code="ml", bcp47="ml-IN", label="മലയാളം (Malayalam)"),
    LanguageCapability(code="gu", bcp47="gu-IN", label="ગુજરાતી (Gujarati)"),
    LanguageCapability(code="pa", bcp47="pa-IN", label="ਪੰਜਾਬੀ (Punjabi)"),
    LanguageCapability(code="od", bcp47="od-IN", label="ଓଡ଼ିଆ (Odia)"),
)

_CODE_TO_BCP47: dict[str, str] = {}
for _lang in SUPPORTED_LANGUAGES:
    _CODE_TO_BCP47[_lang.code] = _lang.bcp47
    _CODE_TO_BCP47[_lang.bcp47.lower()] = _lang.bcp47


def get_bcp47_map() -> dict[str, str]:
    """Return mapping of short and BCP-47 language codes to Sarvam BCP-47 tags."""
    return {"auto": "auto", **_CODE_TO_BCP47}
