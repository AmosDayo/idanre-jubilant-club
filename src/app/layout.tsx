import Assistant from "@/components/Assistant";
import PortalSession from "@/components/PortalSession";
import type { Metadata } from "next";
import "./globals.css";
import "./premium.css";
import "./responsive.css";
import "./mobile-system.css";

export const metadata: Metadata = {
  title: "Idanre Jubilant Club | A Legacy of Unity",
  description:
    "The private digital home of Idanre Jubilant Club — heritage, service and fellowship.",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    shortcut: "/favicon.svg",
  },
  ...(process.env.NEXT_PUBLIC_SITE_URL
    ? { metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL) }
    : {}),
  openGraph: {
    title: "Idanre Jubilant Club | A Legacy of Unity",
    description:
      "A community connected by shared heritage, service and fellowship.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <PortalSession />
        <Assistant />
      </body>
    </html>
  );
}
