"use client";

import type { ChangeEvent, ReactNode } from "react";

export function applyDirectoryPosition(event: ChangeEvent<HTMLSelectElement>) {
  // Submit the existing GET form so the current search text, selected
  // position and list/card view travel together to the server.
  event.currentTarget.form?.requestSubmit();
}

export default function DirectoryPositionSelect({selectedGroup,children}:{selectedGroup:string;children:ReactNode}){
  return (
    <select
      name="group"
      aria-label="Filter club position"
      defaultValue={selectedGroup}
      className="rounded-xl border p-2"
      onChange={applyDirectoryPosition}
    >
      {children}
    </select>
  );
}
