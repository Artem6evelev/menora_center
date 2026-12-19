"use client";

import Image from "next/image";
import { Play, UserRound } from "lucide-react";
import { useState } from "react";
import s from "./library.module.css";

export function Artwork({
  src, fallback, portrait = false, priority = false,
}: {
  src?: string | null;
  fallback?: string;
  portrait?: boolean;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const url = [src, fallback].find((value) => value && !failed.includes(value));
  if (!url) {
    return (
      <span className={s.placeholder} aria-hidden="true">
        {portrait ? <UserRound /> : <Play fill="currentColor" />}
      </span>
    );
  }
  return (
    <Image
      alt=""
      src={url}
      unoptimized
      fill
      priority={priority}
      referrerPolicy="no-referrer"
      onError={() => setFailed((urls) => [...urls, url])}
    />
  );
}
