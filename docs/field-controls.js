export const categories = [
  {value: 'duty_free', label: 'Duty Free'}, {value: 'fashion', label: 'Mode'},
  {value: 'relay', label: 'Relay'}, {value: 'food_beverage', label: 'Restauration'},
  {value: 'retail', label: 'Autre commerce'}, {value: 'lounge', label: 'Lounge'},
  {value: 'service', label: 'Service'}
];
export const shopCategories = new Set(['duty_free', 'fashion', 'relay', 'food_beverage', 'retail']);
const numberTypes = new Set(['number', 'quantity', 'counter']);
const fieldTypes = new Set(['text', 'textarea', 'radio', 'multiselect', 'select', 'boolean', 'store', ...numberTypes]);

export function el(tag, cls, content) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (content !== undefined) node.textContent = content;
  return node;
}

export function button(label, handler, variant = 'secondary') {
  const control = el('button', 'btn btn-' + variant, label);
  control.type = 'button';
  control.addEventListener('click', handler);
  return control;
}

export function actions(...controls) {
  const line = el('div', 'actions');
  line.append(...controls);
  return line;
}

export function select(options, placeholder = 'Sélectionner…') {
  const control = el('select');
  control.add(new Option(placeholder, ''));
  for (const option of options || []) control.add(new Option(option.label, String(option.value)));
  return control;
}

export function labelled(title, control) {
  const label = el('label', 'field');
  label.append(el('span', 'field-label', title), control);
  return label;
}

export function section(title) {
  const card = el('section', 'panel');
  card.append(el('h2', '', title));
  return card;
}

export function line(text) { return el('p', 'muted', text); }

export function availableDestinations(config, terminal) {
  return (config.destinations || []).filter(row => !terminal || !row.terminal || row.terminal === terminal);
}

function visibleAnswers(fields, draft) {
  const values = Object.create(null);
  const shown = new Set();
  for (const field of fields) {
    if (field.visibleWhen) {
      const {field: parent, equals} = field.visibleWhen;
      const value = values[parent];
      if (value === undefined || !(Array.isArray(value) ? value.includes(equals) : value === equals)) continue;
    }
    shown.add(field.key);
    const value = draft[field.key];
    if (value != null && value !== '' && !(Array.isArray(value) && !value.length)) values[field.key] = value;
  }
  return {values, shown};
}

function fieldOptions(field, config, terminal) {
  if (field.type === 'boolean') return [{value: 'true', label: 'Oui'}, {value: 'false', label: 'Non'}];
  if (field.type === 'store' && !field.options?.length) {
    return availableDestinations(config, terminal).filter(item => item.isStore);
  }
  return field.options || [];
}

function fieldControl(field, config, terminal, draft, onChange, compact) {
  const group = el('fieldset', 'field question');
  const legend = el('legend', 'field-label', field.label);
  group.append(legend);
  if (!field.required) legend.append(el('span', 'muted', ' (facultatif)'));
  if (field.maxChoices) group.append(line(field.maxChoices + ' choix maximum.'));
  const set = value => { draft[field.key] = value; onChange(); };
  const value = draft[field.key];
  const options = fieldOptions(field, config, terminal);
  const type = field.type;
  if (!fieldTypes.has(type)) {
    group.append(line('Ce champ nécessite une mise à jour du formulaire.'));
    return group;
  }
  if (type === 'multiselect' || (!compact && (type === 'radio' || type === 'boolean'))) {
    const choices = el('div', 'option-grid');
    const name = crypto.randomUUID();
    const checks = [];
    const multiple = type === 'multiselect';
    function syncLimit() {
      const total = checks.filter(input => input.checked).length;
      for (const input of checks) input.disabled = multiple && !!field.maxChoices && total >= field.maxChoices && !input.checked;
    }
    for (const item of options) {
      const opt = el('label', 'choice');
      const input = el('input');
      input.type = multiple ? 'checkbox' : 'radio';
      input.name = name;
      input.value = String(item.value);
      input.checked = multiple ? (Array.isArray(value) && value.includes(item.value)) : value != null && String(value) === input.value;
      input.addEventListener('change', () => {
        const answer = multiple ? checks.filter(check => check.checked).map(check => check.value) : type === 'boolean' ? input.value === 'true' : input.value;
        set(answer);
        syncLimit();
      });
      checks.push(input);
      opt.append(input, el('span', '', item.label)); choices.append(opt);
    }
    syncLimit();
    group.append(choices);
    return group;
  }
  let control;
  if (['select', 'store', 'radio', 'boolean'].includes(type)) {
    control = select(options);
    control.value = value ?? '';
    control.addEventListener('change', () => set(type === 'boolean' && control.value !== '' ? control.value === 'true' : control.value));
  } else if (numberTypes.has(type)) {
    control = el('input');
    control.type = 'number';
    const isInteger = type === 'quantity' || type === 'counter';
    control.step = isInteger ? '1' : 'any';
    if (field.min != null || isInteger) control.min = field.min ?? 0;
    if (field.max != null) control.max = field.max;
    control.value = value ?? '';
    control.addEventListener('input', () => set(Number.isFinite(control.valueAsNumber) ? control.valueAsNumber : ''));
    if (type === 'counter') {
      const count = control;
      function increment(step) {
        if (step > 0) count.stepUp(); else count.stepDown();
        count.dispatchEvent(new Event('input'));
      }
      const dec = button('−', () => increment(-1)); dec.setAttribute('aria-label', 'Diminuer ' + field.label);
      const inc = button('+', () => increment(1)); inc.setAttribute('aria-label', 'Augmenter ' + field.label);
      group.append(actions(dec, control, inc));
    }
  } else {
    control = el(type === 'textarea' ? 'textarea' : 'input');
    if (type === 'textarea') control.rows = 3;
    control.value = value ?? '';
    if (field.maxLength != null) control.maxLength = field.maxLength;
    control.addEventListener('input', () => set(control.value));
  }
  control.setAttribute('aria-label', field.label);
  if (field.required) control.setAttribute('aria-required', 'true');
  if (type !== 'counter') group.append(control);
  if (field.maxLength) group.append(line(field.maxLength + ' caractères maximum.'));
  return group;
}

function fieldError(field, value) {
  if (!fieldTypes.has(field.type)) return 'Type de champ inconnu.';
  if (value === undefined || (typeof value === 'string' && !value.trim())) return field.required ? 'Réponse requise.' : '';
  if (field.maxLength && typeof value === 'string' && value.length > field.maxLength) return 'Réponse trop longue.';
  if (Array.isArray(value) && field.maxChoices && value.length > field.maxChoices) return 'Trop de choix sélectionnés.';
  if (['radio', 'select'].includes(field.type) && !(field.options || []).some(option => option.value === value)) {
    return 'Sélectionne à nouveau un choix parmi ceux proposés.';
  }
  if (field.type === 'multiselect' && (!Array.isArray(value) || new Set(value).size !== value.length
    || value.some(answer => !(field.options || []).some(option => option.value === answer)))) {
    return 'Sélectionne à nouveau tes réponses parmi les choix proposés.';
  }
  if (numberTypes.has(field.type)) {
    if (!Number.isFinite(value)) return 'Saisis un nombre.';
    if (['quantity','counter'].includes(field.type) && (!Number.isInteger(value) || value < 0)) return 'Saisis un entier positif ou zéro.';
    if (field.min != null && value < field.min) return 'Minimum ' + field.min + '.';
    if (field.max != null && value > field.max) return 'Maximum ' + field.max + '.';
  }
  return '';
}

export function feedbackFields(config, terminal, draft, onChange, compact = false) {
  const node = el('div', compact ? 'report-questions' : 'form-grid span-all');
  const groups = new Map();
  const fields = config.fields || [];
  const sync = () => {
    const {shown} = visibleAnswers(fields, draft);
    for (const [key, group] of groups) group.hidden = !shown.has(key);
  };
  for (const field of fields) {
    const group = fieldControl(field, config, terminal, draft, () => { sync(); onChange(); }, compact);
    groups.set(field.key, group); node.append(group);
  }
  sync();
  function read() {
    const {values, shown} = visibleAnswers(fields, draft);
    for (const field of fields) {
      if (!shown.has(field.key)) continue;
      const group = groups.get(field.key);
      const input = group.querySelector('input[type=number]');
      const error = input?.validity.badInput ? 'Saisis un nombre.' : fieldError(field, values[field.key]);
      if (error) return {error:field.label + ' — ' + error, control:group.querySelector('input,select,textarea,button')};
    }
    return {values};
  }
  return {node, read};
}
