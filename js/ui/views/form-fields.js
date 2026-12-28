// Behaviour shared by the trade form and the Close trade dialog: markers, messages, reading values.
(function (App) {
  'use strict';

  const { find, create } = App.dom;

  /** Returns the wrapper of one field inside a form. */
  function wrapperOf(form, name) {
    return find(`[data-field="${name}"]`, form);
  }

  /** Returns the fields that have a wrapper in this form. */
  function fieldsIn(form) {
    return App.fields.FIELDS.filter((field) => wrapperOf(form, field.name));
  }

  /** Adds the visible asterisk and the matching attribute for assistive technology. */
  function markRequired(form, mode) {
    fieldsIn(form).filter((field) => App.fields.isRequired(field, mode)).forEach((field) => {
      const wrapper = wrapperOf(form, field.name);
      find('.field-label', wrapper).append(create('span', { class: 'required-mark', 'aria-hidden': 'true' }, ' *'));
      const control = find('.input', wrapper);
      if (control) control.setAttribute('aria-required', 'true');
      else find('.field-label', wrapper).append(create('span', { class: 'visually-hidden' }, ' (required)'));
    });
  }

  /** Shows the messages for the given field names and clears the messages of all others. */
  function showMessages(form, { errors, warnings }, visibleNames) {
    fieldsIn(form).forEach(({ name }) => {
      const wrapper = wrapperOf(form, name);
      const error = visibleNames.has(name) ? errors[name] : null;
      const warningElement = find('.field-warning', wrapper);
      find('.field-error', wrapper).textContent = error || '';
      if (warningElement) warningElement.textContent = warnings[name] || '';
      wrapper.dataset.invalid = String(Boolean(error));
      const control = find('.input', wrapper);
      if (control) control.setAttribute('aria-invalid', String(Boolean(error)));
    });
  }

  /** Moves focus to the first field with an error. */
  function focusFirstError(form, errors) {
    const field = fieldsIn(form).find(({ name }) => errors[name]);
    if (field) find('.input, button, input', wrapperOf(form, field.name)).focus();
  }

  /** Keeps the clicked button from moving when leaving a field makes an error message appear. */
  function keepFocusWhilePressing(footer) {
    footer.addEventListener('mousedown', (event) => event.preventDefault());
  }

  App.formFields = { fieldsIn, markRequired, showMessages, focusFirstError, keepFocusWhilePressing };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
