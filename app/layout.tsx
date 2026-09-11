import type { Metadata, Viewport } from "next";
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

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-w-0 overflow-x-hidden antialiased">{children}<NotificationBell /></body>
    </html>
  );
}
