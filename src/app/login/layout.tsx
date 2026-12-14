import { AccessStory } from "@/components/AccessLayout";

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AccessStory heroOnly>{children}</AccessStory>;
}
