export type SocialBrand = "facebook" | "x" | "instagram" | "whatsapp" | "linkedin" | "youtube" | "gmail";

export default function SocialBrandIcon({ brand, className = "h-5 w-5" }: { brand: SocialBrand; className?: string }) {
  const common = { className, viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": true as const };

  switch (brand) {
    case "gmail":
      return <svg {...common}>
        <path fill="#4285F4" d="M2 6v13h4V9Z"/>
        <path fill="#34A853" d="M18 9v10h4V6Z"/>
        <path fill="#EA4335" d="m6 9 6 4.5L18 9V4l-6 4.5L6 4Z"/>
        <path fill="#C5221F" d="M2 6 6 9V4L4.4 2.8A1.5 1.5 0 0 0 2 4Z"/>
        <path fill="#FBBC04" d="m18 4 1.6-1.2A1.5 1.5 0 0 1 22 4v2l-4 3Z"/>
      </svg>;
    case "facebook":
      return <svg {...common}><path d="M13.5 21v-8.2h2.8l.4-3.2h-3.2V7.5c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.3v3.2h2.8V21h3.4z"/></svg>;
    case "x":
      return <svg {...common}><path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3L12 14.6 5.5 22H2.4l7.3-8.4L1.9 2h6.4l4.4 6.9L18.9 2zm-1.1 18h1.7L7.4 3.9H5.6L17.8 20z"/></svg>;
    case "instagram":
      return <svg {...common}><path d="M7.5 2h9A5.5 5.5 0 0 1 22 7.5v9a5.5 5.5 0 0 1-5.5 5.5h-9A5.5 5.5 0 0 1 2 16.5v-9A5.5 5.5 0 0 1 7.5 2zm0 2A3.5 3.5 0 0 0 4 7.5v9A3.5 3.5 0 0 0 7.5 20h9a3.5 3.5 0 0 0 3.5-3.5v-9A3.5 3.5 0 0 0 16.5 4h-9zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm5.2-3.5a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4z"/></svg>;
    case "whatsapp":
      return <svg {...common}><path d="M12 2a9.8 9.8 0 0 0-8.4 14.8L2 22l5.4-1.4A9.9 9.9 0 1 0 12 2zm0 2a7.9 7.9 0 0 1 0 15.8 7.8 7.8 0 0 1-4-.0l-.4-.2-2.6.7.7-2.5-.3-.5A7.9 7.9 0 0 1 12 4zm-3.1 3.2c-.2 0-.5.1-.7.4-.2.2-.9.9-.9 2.1s.9 2.4 1 2.6c.1.2 1.8 2.9 4.4 3.9 2.2.9 2.6.7 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.1-.2-.2-.5-.3l-1.7-.8c-.2-.1-.4-.1-.6.2-.2.3-.7.8-.9 1-.2.2-.3.2-.6.1-.3-.1-1.1-.4-2-1.2-.7-.6-1.2-1.4-1.4-1.7-.1-.3 0-.4.1-.6l.4-.5.3-.5c.1-.2 0-.4 0-.5l-.8-1.9c-.2-.4-.4-.5-.6-.5h-.4z"/></svg>;
    case "linkedin":
      return <svg {...common}><path d="M20.4 2H3.6C2.7 2 2 2.7 2 3.6v16.8c0 .9.7 1.6 1.6 1.6h16.8c.9 0 1.6-.7 1.6-1.6V3.6c0-.9-.7-1.6-1.6-1.6zM8 18H5V9h3v9zM6.5 7.8a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4zM19 18h-3v-4.4c0-1.1 0-2.5-1.5-2.5s-1.8 1.2-1.8 2.4V18h-3V9h2.9v1.2h.1c.4-.8 1.4-1.5 2.8-1.5 3 0 3.5 2 3.5 4.5V18z"/></svg>;
    case "youtube":
      return <svg {...common}><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>;
  }
}
