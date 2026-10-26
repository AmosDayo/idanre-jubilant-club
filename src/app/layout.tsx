import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Idanre Jubilant Club | A Legacy of Unity",
  description: "The private digital home of Idanre Jubilant Club — heritage, service and fellowship."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
