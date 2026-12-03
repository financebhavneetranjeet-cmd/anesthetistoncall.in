const minimumRegistrationYear = 1900;

export function registrationYearError(): string {
  return `Enter a four-digit registration year from ${minimumRegistrationYear} to ${new Date().getUTCFullYear()}.`;
}

export function isRegistrationYear(year: number): boolean {
  return Number.isInteger(year) && year >= minimumRegistrationYear && year <= new Date().getUTCFullYear();
}

export function parseRegistrationYear(value: string): number | null {
  if (!/^[0-9]{4}$/.test(value)) return null;
  const year = Number(value);
  return isRegistrationYear(year) ? year : null;
}
