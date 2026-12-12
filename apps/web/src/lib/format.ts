const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatTimestamp(iso: string): string {
  const [date, time] = iso.split("T");
  if (!date) {
    return iso;
  }

  const [year, month, day] = date.split("-");
  const monthIndex = Number(month) - 1;
  const monthLabel = MONTHS[monthIndex];
  const dayNumber = Number(day);
  if (!year || !monthLabel || !Number.isInteger(dayNumber)) {
    return iso;
  }

  const hours = time?.slice(0, 5);
  const formatted = `${monthLabel} ${dayNumber}, ${year}`;
  return hours ? `${formatted} · ${hours} UTC` : formatted;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const rounded = value >= 10 ? value.toFixed(0) : value.toFixed(1);
  return `${rounded} ${units[unitIndex]}`;
}

export function formatFileSize(fileSize: string): string {
  if (!/^\d+$/.test(fileSize)) {
    return "—";
  }

  const value = Number(fileSize);
  if (!Number.isSafeInteger(value)) {
    return `${fileSize} B`;
  }

  return formatBytes(value);
}

export function initials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "");
  const value = letters.join("");
  return value || "VL";
}
