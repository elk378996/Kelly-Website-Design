"use client";

import { useState } from "react";
import { formatTimeLabel } from "@/lib/dates";

export function TimesField({ initial }: { initial: string[] }) {
  const [times, setTimes] = useState(initial);
  return (
    <div className="stack">
      {times.map((time, index) => (
        <div className="row" key={`${time}-${index}`}>
          <input
            type="time"
            value={time}
            aria-label={`Time ${index + 1}, ${formatTimeLabel(time)}`}
            onChange={(event) => setTimes(times.map((item, i) => (i === index ? event.target.value : item)))}
          />
          <button type="button" className="btn quiet" style={{ width: "auto" }} onClick={() => setTimes(times.filter((_, i) => i !== index))}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" className="btn quiet" onClick={() => setTimes([...times, times.length ? "12:00" : "08:00"])}>Add a time</button>
      <input type="hidden" name="times" value={times.join(",")} />
    </div>
  );
}
