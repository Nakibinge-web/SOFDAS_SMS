import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { ensureJqueryValidation } from '../lib/jqueryValidation';

export interface UseJqueryValidationOptions {
  rules: JQueryValidation.RulesDictionary;
  messages?: JQueryValidation.ValidationOptions['messages'];
  groups?: JQueryValidation.ValidationOptions['groups'];
  /** Set to modal open state for modal forms so validation initializes when the form mounts. */
  enabled?: boolean;
  /** Change this value to reset displayed validation errors (e.g. when switching tabs/records). */
  resetKey?: unknown;
}

interface ExtendedValidator extends JQueryValidation.Validator {
  invalid?: Record<string, string | boolean>;
}

export function useJqueryValidation(
  formRef: RefObject<HTMLFormElement | null>,
  options: UseJqueryValidationOptions,
) {
  const { enabled = true, resetKey } = options;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const validatorRef = useRef<ExtendedValidator | null>(null);

  useEffect(() => {
    if (!enabled) {
      validatorRef.current = null;
      return;
    }

    const formEl = formRef.current;
    if (!formEl) {
      return;
    }

    const $ = ensureJqueryValidation();
    const $form = $(formEl);

    // Clear any stale validator attached to the same DOM node
    const existing = $form.data('validator') as ExtendedValidator | undefined;
    if (existing) {
      if (typeof existing.destroy === 'function') {
        existing.destroy();
      } else {
        $form.off('.validate').removeData('validator');
      }
    }

    const validator = $form.validate({
      onsubmit: false,
      ignore: '[type="hidden"], [hidden], [data-jq-ignore="true"]',
      errorElement: 'p',
      errorClass: 'jq-error',
      validClass: 'jq-valid',
      rules: optionsRef.current.rules,
      messages: optionsRef.current.messages,
      groups: optionsRef.current.groups,
      highlight(element) {
        $(element).addClass('jq-input-error').attr('aria-invalid', 'true');
        const anchor = $(element).closest('[data-jq-error-anchor]');
        if (anchor.length > 0) {
          anchor.addClass('jq-input-error');
        }
      },
      unhighlight(element) {
        $(element).removeClass('jq-input-error').removeAttr('aria-invalid');
        const anchor = $(element).closest('[data-jq-error-anchor]');
        if (anchor.length > 0) {
          anchor.removeClass('jq-input-error');
        }
      },
      errorPlacement(error, element) {
        error.attr('role', 'alert');
        const anchor = element.closest('[data-jq-error-anchor]');
        if (anchor.length > 0) {
          error.insertAfter(anchor);
          return;
        }
        if (element.attr('type') === 'checkbox' || element.attr('type') === 'radio') {
          const labelParent = element.closest('label');
          if (labelParent.length > 0) {
            error.insertAfter(labelParent);
            return;
          }
        }
        if (element.parent().hasClass('relative')) {
          error.insertAfter(element.parent());
          return;
        }
        error.insertAfter(element);
      },
    }) as ExtendedValidator;

    validatorRef.current = validator;

    // Immediately re-validate selects, dates, files, checkboxes, and grouped controls on change
    const handleChange = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (!target || !validatorRef.current) return;
      const $target = $(target);
      const name = $target.attr('name');
      if (!name) return;

      const v = validatorRef.current;
      // Re-validate this element if it already had an error or is a change-driven input
      const tag = target.tagName.toLowerCase();
      const type = ($target.attr('type') ?? '').toLowerCase();
      if (
        tag === 'select' ||
        type === 'date' ||
        type === 'file' ||
        type === 'checkbox' ||
        type === 'radio' ||
        name in (v.invalid ?? {})
      ) {
        v.element($target);
      }

      // If this field belongs to a group (e.g. atLeastOneOf), re-validate sibling fields too
      const groups = optionsRef.current.groups;
      if (groups) {
        for (const groupMembers of Object.values(groups)) {
          const members = groupMembers.split(/\s+/).filter(Boolean);
          if (members.includes(name)) {
            members.forEach((member) => {
              if (member !== name) {
                const sibling = formEl.elements.namedItem(member) as HTMLElement | null;
                if (sibling) {
                  v.element($(sibling));
                }
              }
            });
          }
        }
      }
    };

    $form.on('change.jqv', 'input, select, textarea', handleChange);

    return () => {
      $form.off('.jqv');
      $form.find('.jq-input-error').removeClass('jq-input-error').removeAttr('aria-invalid');
      if (typeof validator.destroy === 'function') {
        validator.destroy();
      } else {
        $form.off('.validate').removeData('validator');
      }
      $form.find('p.jq-error').remove();
      if (validatorRef.current === validator) {
        validatorRef.current = null;
      }
    };
  }, [enabled, formRef]);

  const resetValidation = useCallback(() => {
    const validator = validatorRef.current;
    const formEl = formRef.current;
    if (!validator || !formEl) return;

    const $ = ensureJqueryValidation();
    validator.resetForm();
    $(formEl).find('.jq-input-error').removeClass('jq-input-error').removeAttr('aria-invalid');
    $(formEl).find('p.jq-error').remove();
  }, [formRef]);

  useEffect(() => {
    if (resetKey !== undefined) {
      resetValidation();
    }
  }, [resetKey, resetValidation]);

  const validate = useCallback((): boolean => {
    const validator = validatorRef.current;
    if (!validator) {
      return true;
    }
    const isValid = validator.form();
    if (!isValid) {
      validator.focusInvalid();
    }
    return isValid;
  }, []);

  return { validate, resetValidation };
}
