"use client";
import { Eye, EyeOff, LockKeyhole, Mail, Phone, UserRound } from "lucide-react";
import { useState } from "react";
export default function AccessField({
  kind,
  label,
  value,
  change,
  signup = false,
  disabled = false,
}: {
  kind: "name" | "email" | "tel" | "password";
  label: string;
  value: string;
  change: (v: string) => void;
  signup?: boolean;
  disabled?: boolean;
}) {
  const [shown, show] = useState(false);
  const secret = kind === "password",
    Icon = { email: Mail, name: UserRound, tel: Phone, password: LockKeyhole }[
      kind
    ],
    id = (signup ? "signup-" : "login-") + kind;
  return (
    <div className="access-field">
      <Icon size={18} aria-hidden="true" />
      <input
        id={id}
        name={secret ? "password" : kind}
        type={(secret && shown) || kind === "name" || kind === "email" ? "text" : kind}
        inputMode={kind === "email" ? "email" : undefined}
        autoCapitalize={kind === "email" ? "none" : undefined}
        autoCorrect={kind === "email" ? "off" : undefined}
        spellCheck={kind === "email" ? false : undefined}
        placeholder=" "
        autoComplete={
          secret ? (signup ? "new-password" : "current-password") : kind
        }
        disabled={disabled}
        required={kind !== "tel"}
        minLength={secret && signup ? 8 : undefined}
        pattern={kind === "name" ? ".*\\S.*" : undefined}
        value={value}
        onChange={(e) => change(e.target.value)}
        onBlur={kind === "email" ? (e) => change(e.currentTarget.value.trim()) : undefined}
      />
      <label htmlFor={id}>{label}</label>
      {secret && (
        <button
          type="button"
          disabled={disabled}
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          onClick={() => show(!shown)}
        >
          {shown ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      )}
    </div>
  );
}
