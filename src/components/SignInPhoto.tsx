"use client";

import Image from "next/image";
import { useState } from "react";

export default function SignInPhoto({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  const storage = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const optimise =
    storage && src.startsWith(storage + "/storage/v1/object/public/");

  return (
    <Image
      src={src}
      alt=""
      fill
      priority
      sizes="(max-width: 880px) 100vw, 50vw"
      unoptimized={!optimise || failed}
      onError={() => setFailed(true)}
      className="access-photo object-cover object-center"
    />
  );
}
