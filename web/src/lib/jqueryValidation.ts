import $ from 'jquery';
import 'jquery-validation';

let initialized = false;

export function ensureJqueryValidation(): typeof $ {
  if (typeof window !== 'undefined') {
    const win = window as unknown as Record<string, unknown>;
    if (!win.$) {
      win.$ = $;
    }
    if (!win.jQuery) {
      win.jQuery = $;
    }
  }

  if (initialized || !$.validator) {
    return $;
  }

  initialized = true;

  // Validate past date (strictly before today, e.g. Date of Birth)
  $.validator.addMethod(
    'pastDate',
    function (value: string, element: HTMLElement) {
      if (this.optional(element)) {
        return true;
      }
      const parsed = new Date(`${value}T00:00:00`);
      if (Number.isNaN(parsed.getTime())) {
        return false;
      }
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return parsed < today;
    },
    'Please enter a date in the past.',
  );

  // Validate international / local phone numbers (min 7 digits, valid characters)
  $.validator.addMethod(
    'phoneNumber',
    function (value: string, element: HTMLElement) {
      if (this.optional(element)) {
        return true;
      }
      const trimmed = value.trim();
      if (!/^[+\d][\d\s\-()]{5,24}$/.test(trimmed)) {
        return false;
      }
      const digitCount = trimmed.replace(/\D/g, '').length;
      return digitCount >= 7 && digitCount <= 15;
    },
    'Please enter a valid phone number (at least 7 digits).',
  );

  // Validate CSV file selection for bulk imports
  $.validator.addMethod(
    'csvFile',
    function (value: string, element: HTMLElement) {
      if (this.optional(element)) {
        return true;
      }
      const input = element as HTMLInputElement;
      const fileName = input.files?.[0]?.name ?? value ?? '';
      return /\.(csv|txt)$/i.test(fileName.trim());
    },
    'Please upload a valid .csv file.',
  );

  // Require at least one field in a group of named fields inside the same form
  $.validator.addMethod(
    'atLeastOneOf',
    function (_value: string, element: HTMLElement, fieldNames: string[]) {
      const form = (element as HTMLInputElement | HTMLSelectElement).form;
      if (!form || !Array.isArray(fieldNames) || fieldNames.length === 0) {
        return true;
      }
      return fieldNames.some((fieldName) => {
        const control = form.elements.namedItem(fieldName) as
          | HTMLInputElement
          | HTMLSelectElement
          | HTMLTextAreaElement
          | null;
        return Boolean(control && String(control.value ?? '').trim().length > 0);
      });
    },
    'Please fill in or select at least one option.',
  );

  // Validate strict non-negative decimal/integer numbers within optional bounds
  $.validator.addMethod(
    'codeFormat',
    function (value: string, element: HTMLElement) {
      if (this.optional(element)) {
        return true;
      }
      return /^[A-Za-z0-9\-_/\s]{1,30}$/.test(value.trim());
    },
    'Use letters, numbers, hyphens, or underscores only.',
  );

  // Validate that a date input is strictly after another date field (by CSS selector)
  $.validator.addMethod(
    'dateAfter',
    function (value: string, element: HTMLElement, targetSelector: string) {
      if (this.optional(element) || !targetSelector) {
        return true;
      }
      const startVal = String($(targetSelector).val() ?? '').trim();
      if (!startVal) {
        return true;
      }
      const endDate = new Date(`${value}T00:00:00`);
      const startDate = new Date(`${startVal}T00:00:00`);
      if (Number.isNaN(endDate.getTime()) || Number.isNaN(startDate.getTime())) {
        return true;
      }
      return endDate > startDate;
    },
    'End date must be after the start date.',
  );

  // Validate that a date input is on or after another date field (e.g. exam end_date >= start_date)
  $.validator.addMethod(
    'dateOnOrAfter',
    function (value: string, element: HTMLElement, targetSelector: string) {
      if (this.optional(element) || !targetSelector) {
        return true;
      }
      const startVal = String($(targetSelector).val() ?? '').trim();
      if (!startVal) {
        return true;
      }
      const endDate = new Date(`${value}T00:00:00`);
      const startDate = new Date(`${startVal}T00:00:00`);
      if (Number.isNaN(endDate.getTime()) || Number.isNaN(startDate.getTime())) {
        return true;
      }
      return endDate >= startDate;
    },
    'End date must be on or after the start date.',
  );

  // Validate that a time input (HH:MM) is strictly after another time input
  $.validator.addMethod(
    'timeAfter',
    function (value: string, element: HTMLElement, targetSelector: string) {
      if (this.optional(element) || !targetSelector) {
        return true;
      }
      const startVal = String($(targetSelector).val() ?? '').trim();
      if (!startVal) {
        return true;
      }
      const toMinutes = (t: string): number => {
        const parts = t.split(':').map((p) => Number(p));
        if (parts.length < 2 || parts.some((n) => Number.isNaN(n))) return Number.NaN;
        return parts[0] * 60 + parts[1];
      };
      const startMins = toMinutes(startVal);
      const endMins = toMinutes(value.trim());
      if (Number.isNaN(startMins) || Number.isNaN(endMins)) {
        return true;
      }
      return endMins > startMins;
    },
    'End time must be after the start time.',
  );

  return $;
}

export { $ };
