import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "4Christ | A place to be heard",
  description: "Share what's on your heart and find Christian encouragement in a private conversation.",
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
      <body className="antialiased">{children}</body>
    </html>
  );
}
