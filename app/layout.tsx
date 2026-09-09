import type { Metadata } from "next";
import "./globals.css";
import { NotificationBell } from "@/components/notifications/notification-bell";

export const metadata: Metadata = {
  title: "Anesthetist on Call — Amritsar",
  description: "Secure coordination for verified hospitals, anesthetists and surgeons in Amritsar.",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}<NotificationBell /></body>
    </html>
  );
}
