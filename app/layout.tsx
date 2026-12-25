import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Firtel — portal drużyny biegowej",
  description: "Plany treningowe, wyniki i komunikacja w jednym miejscu.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pl">
      <body>{children}</body>
    </html>
  );
}
