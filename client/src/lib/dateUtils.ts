import { DEFAULT_TIMEZONE } from "@shared/constants";

export function formatDateToBrazil(date: string | Date | null | undefined, options: Intl.DateTimeFormatOptions = {}): string {
  if (!date) return "-";
  
  const dateObj = typeof date === "string" ? new Date(date) : date;
  
  // Default options for dd/MM/yyyy HH:mm
  const defaultOptions: Intl.DateTimeFormatOptions = {
    timeZone: DEFAULT_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  };

  const finalOptions = { ...defaultOptions, ...options };
  
  return new Intl.DateTimeFormat("pt-BR", finalOptions).format(dateObj);
}

export function formatDateToBrazilShort(date: string | Date | null | undefined): string {
  return formatDateToBrazil(date, {
    hour: undefined,
    minute: undefined
  });
}
