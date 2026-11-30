const ZONE = "Asia/Kathmandu";

/** UTC midnight and UTC noon are calendar dates. In Kathmandu, UTC midnight reads as 5:45 AM. */
export function isDateOnlyInstant(value: string | Date): boolean {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return false;
  }
  const minutes = date.getUTCMinutes();
  const seconds = date.getUTCSeconds();
  const hours = date.getUTCHours();
  if (minutes === 0 && seconds === 0 && (hours === 0 || hours === 12)) {
    return true;
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  return (hour === 0 && minute === 0) || (hour === 5 && minute === 45) || (hour === 12 && minute === 0);
}

export function formatScheduleWhen(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const dateLabel = date.toLocaleDateString(undefined, {
    timeZone: ZONE,
    month: "short",
    day: "numeric",
  });
  if (isDateOnlyInstant(date)) {
    return dateLabel;
  }
  const timeLabel = date.toLocaleTimeString(undefined, {
    timeZone: ZONE,
    hour: "numeric",
    minute: "2-digit",
  });
  return `${dateLabel} · ${timeLabel}`;
}

export function formatScheduleTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime()) || isDateOnlyInstant(date)) {
    return "All day";
  }
  return date.toLocaleTimeString(undefined, {
    timeZone: ZONE,
    hour: "numeric",
    minute: "2-digit",
  });
}
