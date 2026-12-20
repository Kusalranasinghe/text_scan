export const normalizeDateOfBirth = (value: string): string => {
  const trimmedValue = value.trim();
  const yearFirst = trimmedValue.match(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})$/);
  const yearLast = trimmedValue.match(/^(\d{1,2})\D+(\d{1,2})\D+(\d{4})$/);
  const digits = trimmedValue.replace(/\D/g, '');

  let year: string;
  let month: string;
  let day: string;
  if (yearFirst) {
    [, year, month, day] = yearFirst;
  } else if (yearLast) {
    [, day, month, year] = yearLast;
  } else if (/^\d{8}$/.test(digits)) {
    year = digits.slice(0, 4);
    month = digits.slice(4, 6);
    day = digits.slice(6, 8);
  } else {
    return '';
  }

  return `${year} / ${month.padStart(2, '0')} / ${day.padStart(2, '0')}`;
};

export const formatDateOfBirthInput = (value: string): string => {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)} / ${digits.slice(4)}`;
  return `${digits.slice(0, 4)} / ${digits.slice(4, 6)} / ${digits.slice(6)}`;
};
