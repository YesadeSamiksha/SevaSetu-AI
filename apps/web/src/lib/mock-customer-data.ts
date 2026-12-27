import type { LanguageOption } from "@/types/dashboard";

// Capability-verified languages supported end-to-end by Sarvam AI
// (sarvam-105b, mayura:v1, saaras:v4, bulbul:v4-flash)
export const CUSTOMER_LANGUAGES: LanguageOption[] = [
  { code: "en", label: "English", greeting: "Hello! How can I help you today?" },
  { code: "hi", label: "हिन्दी (Hindi)", greeting: "नमस्ते! मैं आपकी कैसे मदद कर सकता हूँ?" },
  { code: "mr", label: "मराठी (Marathi)", greeting: "नमस्कार! मी तुम्हाला कशी मदत करू शकतो?" },
  { code: "ta", label: "தமிழ் (Tamil)", greeting: "வணக்கம்! நான் உங்களுக்கு எவ்வாறு உதவ முடியும்?" },
  { code: "te", label: "తెలుగు (Telugu)", greeting: "నమస్కారం! నేను మీకు ఎలా సహాయం చేయగలను?" },
  { code: "bn", label: "বাংলা (Bengali)", greeting: "নমস্কার! আমি আপনাকে কীভাবে সাহায্য করতে পারি?" },
  { code: "kn", label: "ಕನ್ನಡ (Kannada)", greeting: "ನಮಸ್ಕಾರ! ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?" },
  { code: "ml", label: "മലയാളം (Malayalam)", greeting: "നമസ്കാരം! എനിക്ക് നിങ്ങളെ എങ്ങനെ സഹായിക്കാനാകും?" },
  { code: "gu", label: "ગુજરાતી (Gujarati)", greeting: "નમસ્તે! હું તમને કેવી રીતે મદદ કરી શકું?" },
  { code: "pa", label: "ਪੰਜਾਬੀ (Punjabi)", greeting: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਤੁਹਾਡੀ ਕਿਵੇਂ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ?" },
  { code: "od", label: "ଓଡ଼ିଆ (Odia)", greeting: "ନମସ୍କାର! ମୁଁ ଆପଣଙ୍କୁ କିପରି ସାହାଯ୍ୟ କରିପାରିବି?" },
];
