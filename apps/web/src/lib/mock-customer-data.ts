import type {
  CustomerComplaint,
  DashboardUser,
  LanguageCode,
  LanguageOption,
  NotificationItem,
} from "@/types/dashboard";

export const CUSTOMER_USER: DashboardUser = {
  initials: "AM",
  name: "Aarav Mehta",
  roleLabel: "Customer Account",
};

export const CUSTOMER_LANGUAGES: LanguageOption[] = [
  {
    code: "en",
    label: "English",
    greeting:
      "Hello Aarav! I can help track orders, check refunds, or file a complaint. What would you like help with?",
  },
  {
    code: "hi",
    label: "हिन्दी (Hindi)",
    greeting:
      "नमस्ते आरव! मैं आपके ऑर्डर ट्रैक करने, रिफंड जांचने या शिकायत दर्ज करने में मदद कर सकता हूँ।",
  },
  {
    code: "ta",
    label: "தமிழ் (Tamil)",
    greeting:
      "வணக்கம் ஆரவ்! உங்கள் ஆர்டர் நிலை, பணம் திரும்பப் பெறுதல் அல்லது புகார்களுக்கு நான் உதவ முடியும்.",
  },
  {
    code: "bn",
    label: "বাংলা (Bengali)",
    greeting:
      "নমস্কার আরভ! আমি আপনার অর্ডার ট্র্যাক করতে, রিফান্ড যাচাই করতে বা অভিযোগ জানাতে সাহায্য করতে পারি।",
  },
];

export const CUSTOMER_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "n-1",
    message: "Refund of $42.00 approved for ticket #SS-4812.",
    timestamp: "15 minutes ago",
  },
  {
    id: "n-2",
    message: "Agent Priya replied to #SS-4821.",
    timestamp: "1 hour ago",
  },
];

export const INITIAL_CUSTOMER_COMPLAINTS: CustomerComplaint[] = [
  {
    id: "#SS-4821",
    summary: "Duplicate charge on monthly subscription invoice",
    orderId: "ORD-9102",
    status: "In Progress",
    lastUpdated: "18 mins ago",
  },
  {
    id: "#SS-4812",
    summary: "Damaged packaging on express courier delivery",
    orderId: "ORD-8944",
    status: "Resolved",
    lastUpdated: "Yesterday",
  },
  {
    id: "#SS-4798",
    summary: "Update GST billing address on corporate account",
    orderId: "ORD-8710",
    status: "Pending",
    lastUpdated: "Dec 22, 2026",
  },
];

export const MOCK_AI_REPLIES: Record<LanguageCode, string> = {
  en: "I've reviewed your request (UI demo). For order #ORD-9102, duplicate charge #SS-4821 is currently In Progress with the Billing Team.",
  hi: "मैंने आपका अनुरोध देख लिया है (UI डेमो)। ऑर्डर #ORD-9102 के लिए टिकट #SS-4821 बिलिंग टीम के पास प्रगति पर है।",
  ta: "உங்கள் கோரிக்கையைப் பார்த்தேன் (UI டெமோ). ஆர்டர் #ORD-9102-க்கான #SS-4821 டிக்கெட் பில்லிங் குழுவிடம் உள்ளது.",
  bn: "আমি আপনার অনুরোধটি দেখেছি (UI ডেমো)। অর্ডার #ORD-9102-এর জন্য #SS-4821 বিলিং টিমের কাছে চলমান আছে।",
};
