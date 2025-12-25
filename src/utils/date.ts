import { format, isMonday, addDays, isSameMonth } from 'date-fns';

// Check if a date is the last trading day of the month (approximated as last day before month changes)
export function isLastTradingDayOfMonth(date: Date, nextDate: Date | null): boolean {
  if (!nextDate) return true; // Last date in dataset
  return !isSameMonth(date, nextDate);
}

// Check if a date is Monday (for weekly DCA)
export function isWeeklyBuyDay(date: Date): boolean {
  return isMonday(date);
}

// Format date for display
export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return format(d, 'yyyy-MM-dd');
}

// Parse date string
export function parseDate(dateStr: string): Date {
  return new Date(dateStr);
}
