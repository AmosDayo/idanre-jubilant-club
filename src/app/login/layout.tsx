import AccessLayout from "@/components/AccessLayout";

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AccessLayout heroOnly>{children}</AccessLayout>;
}
