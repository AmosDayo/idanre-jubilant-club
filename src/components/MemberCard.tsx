"use client";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import {IdCard} from "lucide-react";
import "../app/member-experience.css";
export default function MemberCard({
  id,
  name,
  number,
  position,
}: {
  id: string;
  name: string;
  number: string;
  position?: string;
}) {
  const [url, set] = useState("");
  return (
    <details
      className="mx-member-card my-4"
      onToggle={(e) =>
        set(e.currentTarget.open ? location.origin + "/members/" + id : "")
      }
    >
      <summary className="cursor-pointer font-semibold">
        <IdCard size={20} aria-hidden="true"/> Digital membership card
      </summary>
      <div className="mx-digital-card">
        <div>
          <small>IDANRE JUBILANT CLUB · MEMBERSHIP</small>
          <h2 className="my-2 text-2xl">{name}</h2>
          <p>{number}</p>
          {position && <p className="mt-2 text-amber-200">{position}</p>}
        </div>
        {url && (
          <div className="mx-qr"><QRCodeSVG
            value={url}
            marginSize={3}
            size={112}
            title="Open membership profile"
          /></div>
        )}
      </div>
      <p className="mt-2 text-xs">
        Scan to view the member profile. Sign-in and directory permissions
        apply. The QR code opens a profile; it does not independently certify current membership status.
      </p>
    </details>
  );
}
