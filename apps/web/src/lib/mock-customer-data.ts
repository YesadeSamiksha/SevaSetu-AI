import type { LanguageOption } from "@/types/dashboard";

export const CUSTOMER_LANGUAGES: LanguageOption[] = [
  {
    code: "en",
    label: "English",
    greeting:
      "Hello! I can help track orders, check refunds, or file a complaint. What would you like help with?",
  },
  {
    code: "hi",
    label: "हिन्दी (Hindi)",
    greeting:
      "नमस्ते! मैं आपके ऑर्डर ट्रैक करने, रिफंड जांचने या शिकायत दर्ज करने में मदद कर सकता हूँ।",
  },
  {
    code: "mr",
    label: "मराठी (Marathi)",
    greeting:
      "नमस्कार! मी तुम्हाला ऑर्डर ट्रॅक करण्यात, रिफंड तपासण्यात किंवा तक्रार नोंदवण्यात मदत करू शकतो.",
  },
  {
    code: "ta",
    label: "தமிழ் (Tamil)",
    greeting:
      "வணக்கம்! உங்கள் ஆர்டர் நிலை, பணம் திரும்பப் பெறுதல் அல்லது புகார்களுக்கு நான் உதவ முடியும்.",
  },
  {
    code: "bn",
    label: "বাংলা (Bengali)",
    greeting:
      "নমস্কার! আমি আপনার অর্ডার ট্র্যাক করতে, রিफান্ড যাচাই করতে বা অভিযোগ জানাতে সাহায্য করতে পারি।",
  },
];
