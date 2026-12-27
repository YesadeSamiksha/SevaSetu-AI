import type { Metadata } from "next";
import { Lato, Red_Hat_Text, Source_Code_Pro } from "next/font/google";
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
      className={`${redHatText.variable} ${lato.variable} ${sourceCodePro.variable} h-full antialiased`}
    >
      <body className="min-h-screen flex flex-col bg-background text-on-background font-body">
        {children}
      </body>
    </html>
  );
}
