import { Mail } from "lucide-react";
import SocialBrandIcon, { type SocialBrand } from "@/components/SocialBrandIcon";

type Props =
  | { email: string; label?: string }
  | { brand: SocialBrand; href: string; label: string };

export default function PublicContactIconLink(props: Props) {
  if ("email" in props) {
    const label = props.label ?? "Email Idanre Jubilant Club";
    return (
      <a className="public-contact-icon" href={`mailto:${props.email}`} aria-label={label} title={label}>
        {/@gmail\.com$/i.test(props.email)
          ? <SocialBrandIcon brand="gmail" />
          : <Mail size={20} aria-hidden="true" />}
      </a>
    );
  }

  return (
    <a className="public-contact-icon" href={props.href} aria-label={props.label} title={props.label}
      target="_blank" rel="noopener noreferrer">
      <SocialBrandIcon brand={props.brand} />
    </a>
  );
}
