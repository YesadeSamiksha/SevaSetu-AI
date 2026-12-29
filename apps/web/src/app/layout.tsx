import type { Metadata } from "next";
import {
  Lato,
  Noto_Sans_Bengali,
  Noto_Sans_Devanagari,
  Noto_Sans_Tamil,
  Red_Hat_Text,
  Source_Code_Pro,
} from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const redHatText = Red_Hat_Text({
  variable: "--font-red-hat-text",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const lato = Lato({
  variable: "--font-lato",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const sourceCodePro = Source_Code_Pro({
  variable: "--font-source-code-pro",
  subsets: ["latin"],
  weight: ["500"],
});

const notoDevanagari = Noto_Sans_Devanagari({
  variable: "--font-noto-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "500", "700"],
});

const notoTamil = Noto_Sans_Tamil({
  variable: "--font-noto-tamil",
  subsets: ["tamil"],
  weight: ["400", "500", "700"],
});

const notoBengali = Noto_Sans_Bengali({
  variable: "--font-noto-bengali",
  subsets: ["bengali"],
  weight: ["400", "500", "700"],
});

export const metadata: Metadata = {
  title: "Seva Setu AI — From Customer Complaints to Intelligent Resolutions",
  description:
    "Deliver faster resolutions with multilingual AI, intelligent complaint management and seamless human support.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${redHatText.variable} ${lato.variable} ${sourceCodePro.variable} ${notoDevanagari.variable} ${notoTamil.variable} ${notoBengali.variable} h-full antialiased`}
    >
      <body className="min-h-screen flex flex-col bg-background text-on-background font-body">
        {children}
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
