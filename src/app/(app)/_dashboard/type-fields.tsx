"use client";

import { useState } from "react";
import { inputClass } from "@/components/action-form";

type EventType = "face_to_face" | "youtube" | "online";

const LABELS: Record<EventType, string> = { face_to_face: "Yüz yüze", youtube: "YouTube", online: "Online" };

// Type, time and (for online / YouTube events) the meeting link.
export function EventTypeFields() {
  const [type, setType] = useState<EventType>("face_to_face");
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <select
          name="event_type"
          value={type}
          onChange={(e) => setType(e.target.value as EventType)}
          aria-label="Etkinlik türü"
          className={`${inputClass} flex-1`}
        >
          {(Object.keys(LABELS) as EventType[]).map((t) => (
            <option key={t} value={t}>{LABELS[t]}</option>
          ))}
        </select>
        <input name="event_time" type="time" aria-label="Saat" className={`${inputClass} w-32`} />
      </div>
      {type !== "face_to_face" && (
        <input name="meeting_url" type="url" placeholder="Bağlantı linki (https://…)" aria-label="Bağlantı linki" className={inputClass} />
      )}
    </>
  );
}
