"use client";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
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
      className="my-4"
      onToggle={(e) =>
        set(e.currentTarget.open ? location.origin + "/members/" + id : "")
      }
    >
      <summary className="cursor-pointer font-semibold">
        Digital membership card
      </summary>
      <div className="mt-3 flex max-w-lg flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200/50 bg-[#193d57] p-5">
        <div>
          <small className="text-amber-200">IDANRE JUBILANT CLUB</small>
          <h2 className="my-2 text-2xl">{name}</h2>
          <p>{number}</p>
          {position && <p className="mt-2 text-amber-200">{position}</p>}
        </div>
        {url && (
          <QRCodeSVG
            value={url}
            marginSize={3}
            size={112}
            title="Open membership profile"
          />
        )}
      </div>
      <p className="mt-2 text-xs">
        Scan to view the member profile. Sign-in and directory permissions
        apply.
      </p>
    </details>
  );
}
