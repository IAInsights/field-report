import {usesPlanningLocations, planningLocationKey} from './planning.js?v=20261130-terminals1';

const categories = [
  {value: 'duty_free', label: 'Duty Free'}, {value: 'fashion', label: 'Mode'},
  {value: 'relay', label: 'Relay'}, {value: 'food_beverage', label: 'Restauration'},
  {value: 'retail', label: 'Autre commerce'}, {value: 'lounge', label: 'Lounge'},
  {value: 'service', label: 'Service'}
];
const shopCategories = new Set(['duty_free', 'fashion', 'relay', 'food_beverage', 'retail']);
const outcomeLabels = {approach: 'Approche seule', qualified: 'Échange qualifié', accompanied: 'Accompagnement en boutique'};
const numberTypes = new Set(['number', 'quantity', 'counter']);
const fieldTypes = new Set(['text', 'textarea', 'radio', 'multiselect', 'select', 'boolean', 'store', ...numberTypes]);

function el(tag, cls, content) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (content !== undefined) node.textContent = content;
  return node;
}

function button(label, handler, variant = 'secondary') {
  const control = el('button', 'btn btn-' + variant, label);
  control.type = 'button';
  control.addEventListener('click', handler);
  return control;
}

function actions(...controls) {
  const line = el('div', 'actions');
  line.append(...controls);
  return line;
}

function select(options, placeholder = 'Sélectionner…') {
  const control = el('select');
  control.add(new Option(placeholder, ''));
  for (const option of options || []) control.add(new Option(option.label, String(option.value)));
  return control;
}

function labelled(title, control) {
  const label = el('label', 'field');
  label.append(el('span', 'field-label', title), control);
  return label;
}

function section(title) {
  const card = el('section', 'panel');
  card.append(el('h2', '', title));
  return card;
}

function line(text) { return el('p', 'muted', text); }

const frenchDay = new Intl.DateTimeFormat('fr-FR', {
  weekday:'long', day:'numeric', month:'long', year:'numeric', timeZone:'UTC'
});
const formatDay = day => frenchDay.format(new Date(day + 'T00:00:00Z'));

function showShiftPlanning(card, planning) {
  const current = planning.days.find(item => item.day === planning.today);
  const next = planning.days.find(item => item.day > planning.today && item.state === 'planned');
  if (current?.state === 'awaiting_hours') {
    card.append(el('h3', '', 'Affectation prévue aujourd’hui'));
    if (current.locations.length) card.append(line(current.locations.join(' · ')));
    card.append(line('Tes horaires détaillés ne sont pas encore disponibles dans GI.'));
  } else {
    card.append(line('Aucun créneau à démarrer entre hier et demain.'));
  }
  if (next) {
    card.append(el('h3', '', 'Prochaine affectation'), line([formatDay(next.day), ...next.locations].join(' · ')));
  } else if (!current) {
    card.append(line('Le planning GI ne contient aucune affectation à venir à ton nom pour cette campagne.'));
  }
}
function availableDestinations(config, terminal) {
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

function fieldControl(field, config, terminal, draft, onChange) {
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
  if (['radio', 'multiselect', 'boolean'].includes(type)) {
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
  if (type === 'select' || type === 'store') {
    control = select(options);
    control.value = value ?? '';
    control.addEventListener('change', () => set(control.value));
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
  if (numberTypes.has(field.type)) {
    if (!Number.isFinite(value)) return 'Saisis un nombre.';
    if (['quantity','counter'].includes(field.type) && (!Number.isInteger(value) || value < 0)) return 'Saisis un entier positif ou zéro.';
    if (field.min != null && value < field.min) return 'Minimum ' + field.min + '.';
    if (field.max != null && value > field.max) return 'Maximum ' + field.max + '.';
  }
  return '';
}

function questionnaire(config, terminal, draft, saveDraft, onSubmit, onCancel, closing) {
  const fields = config.fields || [];
  const card = section(closing ? 'Bilan de fin de shift' : 'Questionnaire');
  const form = el('form', 'form-grid');
  const groups = new Map();
  const feedback = el('p', 'status');
  feedback.setAttribute('role', 'alert');
  function sync() {
    const {shown} = visibleAnswers(fields, draft);
    fields.forEach(field => { if (groups.has(field.key)) groups.get(field.key).hidden = !shown.has(field.key); });
  }
  for (const field of fields) {
    const group = fieldControl(field, config, terminal, draft, () => { sync(); saveDraft(); feedback.textContent = ''; });
    groups.set(field.key, group); form.append(group);
  }
  sync();
  const ok = el('button', 'btn btn-primary', closing ? 'Envoyer et terminer le shift' : 'Envoyer le rapport');
  ok.type = 'submit';
  const controls = onCancel ? [button('Retour au suivi', onCancel), ok] : [ok];
  form.append(feedback, actions(...controls));
  form.noValidate = true;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const {values, shown} = visibleAnswers(fields, draft);
    for (const field of fields) {
      if (!shown.has(field.key)) continue;
      const group = groups.get(field.key);
      const input = group.querySelector('input[type=number]');
      const error = input?.validity.badInput ? 'Saisis un nombre.' : fieldError(field, values[field.key]);
      if (error) {
        feedback.textContent = field.label + ' — ' + error;
        group.querySelector('input,select,textarea,button')?.focus(); return;
      }
    }
    onSubmit(values);
  });
  card.append(form);
  return card;
}

function destinationPicker(config, terminal, onlyStores, onItems) {
  const scoped = availableDestinations(config, terminal);
  const options = onlyStores ? scoped.filter(row => row.isStore === true) : scoped;
  const title = onlyStores ? 'Boutique d’arrivée' : 'Destinations conseillées (facultatif)';
  const wrap = el('fieldset', 'field');
  wrap.append(el('legend', '', title));
  const items = [];
  const chosen = el('div', 'selection-list');
  const error = el('p', 'status');
  error.setAttribute('role', 'status');
  const editor = el('div', 'form-grid');
  let picker, rawLabel, rawCategory;
  if (options.length) {
    picker = select(options, 'Choisir une destination');
    picker.setAttribute('aria-label', title);
    editor.append(picker);
  } else {
    rawLabel = el('input');
    rawLabel.maxLength = 100;
    rawLabel.placeholder = onlyStores ? 'Nom de la boutique' : 'Nom de la destination';
    rawCategory = select(categories.filter(option => !onlyStores || shopCategories.has(option.value)), 'Choisir une catégorie');
    editor.append(labelled(onlyStores ? 'Nom de la boutique' : 'Nom de la destination', rawLabel), labelled('Catégorie', rawCategory));
  }
  const labelFor = value => typeof value === 'string' ? options.find(item => item.value === value)?.label || value : value.label;
  function syncList() {
    chosen.replaceChildren();
    items.forEach((item, index) => {
      const remove = button('Retirer', () => { items.splice(index, 1); syncList(); });
      remove.setAttribute('aria-label', 'Retirer ' + labelFor(item));
      chosen.append(actions(el('span', '', labelFor(item)), remove));
    });
    onItems(onlyStores ? items[0] : [...items]);
    error.textContent = '';
  }
  function manualItem() {
    const label = rawLabel?.value.trim();
    if (label && rawCategory?.value) return {label, category: rawCategory.value};
  }
  function read() { return picker ? picker.value || undefined : manualItem(); }
  if (onlyStores) {
    const changed = () => { onItems(read()); error.textContent = ''; };
    picker?.addEventListener('change', changed);
    rawLabel?.addEventListener('input', changed);
    rawCategory?.addEventListener('change', changed);
  } else if (picker || rawLabel) {
    editor.append(button('Ajouter la destination', () => {
      const dest = read();
      if (!dest) { error.textContent = 'Choisis une destination ou complète son nom et sa catégorie.'; return; }
      if (items.some(item => JSON.stringify(item) === JSON.stringify(dest))) { error.textContent = 'Cette destination figure déjà dans la liste.'; return; }
      if (items.length >= 40) { error.textContent = '40 destinations maximum par contact.'; return; }
      items.push(dest);
      if (picker) picker.value = '';
      if (rawLabel) { rawLabel.value = ''; rawCategory.value = ''; }
      syncList();
    }));
  }
  wrap.append(chosen, editor, error);
  return {node: wrap, unfinished: () => !onlyStores && !!(picker?.value || rawLabel?.value.trim() || rawCategory?.value)};
}

function shiftText(shift, today) {
  if (today && shift.day && shift.source) {
    const when = shift.day < today ? 'Hier' : shift.day > today ? 'Demain' : 'Aujourd’hui';
    const hours = [shift.start_datetime, shift.end_datetime].filter(Boolean).map(t => t.slice(0,5)).join('–');
    return [when + ' · ' + formatDay(shift.day), hours, shift.terminal_label || shift.pos || shift.store_code, shift.role]
      .filter(Boolean).join(' · ');
  }
  if (shift.label) return shift.label;
  const raw = shift.start_datetime;
  const stamp = raw ? String(raw).replace('T',' ').slice(0, 16) : '';
  return [stamp, shift.pos || shift.store_code, shift.role].filter(Boolean).join(' · ') || 'Créneau ' + shift.id;
}

function journal(session) {
  const data = {approached: 0, qualified: 0, accompanied: 0, leaflets: 0};
  for (const entry of session.entries || []) {
    const payload = entry.payload || {};
    if (entry.metric_slug === 'leaflets') data.leaflets += Number(payload.quantity) || 0;
    if (entry.metric_slug !== 'contact' || !Object.hasOwn(outcomeLabels, payload.outcome)) continue;
    data.approached++;
    if (payload.outcome !== 'approach') data.qualified++;
    if (payload.outcome === 'accompanied') data.accompanied++;
  }
  return data;
}

function requestLabel(action) {
  return ({start: 'Démarrage du shift', entry: 'Activité terrain', finish: 'Bilan de fin de shift', submit: 'Réponse au rapport'})[action] || 'Saisie';
}

const inMemory = new Map();
function localJournal(key) {
  function get(suffix) {
    if (!key) return null;
    const slot = key + ':' + suffix;
    try { return JSON.parse(sessionStorage.getItem(slot)) ?? inMemory.get(slot) ?? null; }
    catch { return inMemory.get(slot) ?? null; }
  }
  function put(suffix, data) {
    if (!key) return;
    const slot = key + ':' + suffix;
    if (data == null) inMemory.delete(slot); else inMemory.set(slot, data);
    try {
      if (data == null) sessionStorage.removeItem(slot);
      else sessionStorage.setItem(slot, JSON.stringify(data));
    } catch { /* A restricted browser can still retry during this visit. */ }
  }
  return {get, put};
}

function reportHeader(report, preview, onExit) {
  const header = el('header', 'terrain-header');
  const heading = el('div');
  const title = report.title || report.name || report.slug;
  heading.append(el('small', 'eyebrow', preview ? 'Aperçu du rapport' : 'Espace ambassadeur'), el('h1', '', title));
  header.append(heading);
  if (onExit) header.append(button(preview ? 'Quitter l’aperçu' : 'Retour', onExit));
  return header;
}

/** Render a published report or a fully local admin preview. */
export async function renderTerrain(root, context) {
  const {report, preview, api, onExit} = context;
  if (!(preview ? Array.isArray(report.preview_promoters) : report.select_promoter === true)) {
    return renderReport(root, context);
  }
  const host = el('div', 'terrain');
  const card = section('Choisir mon nom');
  const content = el('div', 'terrain-content');
  content.append(card);
  host.append(reportHeader(report, preview, onExit), content);
  root.replaceChildren(host);
  const status = line('Chargement des ambassadeurs du planning GI…');
  status.setAttribute('role', 'status');
  card.append(status);
  const chooseAgain = () => renderTerrain(root, context);
  try {
    let roster = preview ? report.preview_promoters : await api('campaign_promoters', {slug:report.slug});
    if (!root.contains(host)) return;
    if (preview) {
      status.textContent = report.preview_promoter_error
        ? 'La liste du planning est indisponible. Cet aperçu utilise un ambassadeur et des créneaux fictifs.'
        : 'Dans cet aperçu, les créneaux sont fictifs.';
      if (!roster.length) roster = [{id:0, name:'Ambassadeur de démonstration'}];
    } else if (!roster.length) {
      status.textContent = 'Aucun ambassadeur affecté au planning de cette campagne.';
      card.append(actions(button('Actualiser la liste', chooseAgain)));
      return;
    } else {
      status.textContent = 'Sélectionne ton nom pour retrouver tes créneaux et saisir ton activité.';
    }
    const names = new Map();
    for (const person of roster) names.set(person.name, (names.get(person.name) || 0) + 1);
    const picker = select(roster.map(person => ({value:person.id, label:names.get(person.name) > 1
      ? person.name + ' · GI ' + person.id : person.name})), 'Sélectionner mon nom');
    const next = button('Voir mes créneaux', () => {
      if (!root.contains(host)) return;
      const person = roster.find(p => String(p.id) === picker.value);
      if (!person) return;
      // Every action, including retries, is bound to this selection for the life of this form.
      const personApi = (action, input) => api(action, {...input, promoter_id:person.id});
      return renderReport(root, {...context, api:personApi}, person, chooseAgain);
    }, 'primary');
    next.disabled = true;
    picker.addEventListener('change', () => { next.disabled = !picker.value; });
    card.append(labelled('Ambassadeur', picker), actions(next));
  } catch (err) {
    if (!root.contains(host)) return;
    status.textContent = err.message || 'La liste des ambassadeurs est indisponible.';
    card.append(actions(button('Réessayer le chargement', chooseAgain)));
  }
}

async function renderReport(root, {api, report, preview = false, onExit, ui = {}}, promoter, chooseAgain) {
  const host = el('div', 'terrain');
  const header = reportHeader(report, preview, onExit);
  let switchPerson;
  if (promoter) {
    const name = el('strong', '', promoter.name);
    switchPerson = button('Changer d’ambassadeur', chooseAgain);
    host.append(header, actions(name, switchPerson));
  } else {
    host.append(header);
  }
  const message = el('p', 'status');
  message.setAttribute('role', 'status');
  const body = el('div', 'terrain-content');
  host.append(message, body);
  root.replaceChildren(host);
  const live = () => root.contains(host);
  const identity = ui.storageKey || ui.userId || '';
  const personKey = promoter ? ':promoter:' + promoter.id : '';
  const cache = localJournal(!preview && identity ? 'field-reporting:v1:' + identity + ':' + report.slug + personKey : '');
  let session = null, shifts = [], planning = null, screen = 'main', pending = cache.get('pending');
  let busy = false, loaded = false, complete = false;
  let comment = '';
  let draft = {};
  const effectiveConfig = () => session?.config || report.config || {};
  const scheduledPlaces = () => usesPlanningLocations({...report, config: effectiveConfig()});
  const isExtime = report.slug === 'extime-hospitality';
  const draftKey = () => session ? 'answers:' + session.id : 'survey:' + (report.published_version || report.version || 1);
  const saveDraft = () => cache.put(draftKey(), draft);

  async function load() {
    if (!live()) return;
    body.replaceChildren(line('Chargement du rapport…'));
    try {
      if (!preview) session = await api('resume', {slug: report.slug});
      if (!live()) return;
      if (effectiveConfig().mode === 'shift') {
        if (!session) {
          if (!preview) {
            const input = {slug:report.slug};
            if (isExtime) input.with_planning = true;
            const result = await api('shifts', input);
            shifts = Array.isArray(result) ? result : result.available;
            planning = result.planning || null;
          } else if (scheduledPlaces() && report.preview_locations?.length) {
            shifts = report.preview_locations.map(place => ({
              id: 'preview-' + place.id, label: 'Créneau de démonstration · ' + place.store,
              terminal: planningLocationKey(effectiveConfig(), place, report.preview_locations), terminal_label: place.store, gi_store_id:place.id
            }));
          } else {
            shifts = [{id: 'preview', label: 'Créneau de démonstration', ...(scheduledPlaces()
              ? {terminal:'preview',terminal_label:'Lieu de démonstration'} : {})}];
          }
          if (preview && isExtime && scheduledPlaces()) {
            const today = new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
            planning = {today, days:[]};
            const demoDay = (shift, offset) => {
              const date = new Date(today + 'T00:00:00Z');
              date.setUTCDate(date.getUTCDate() + offset);
              return {...shift, day:date.toISOString().slice(0,10), source:'daily',
                id:offset ? shift.id + ':' + offset : shift.id, requires_date_confirmation:offset !== 0};
            };
            shifts = [demoDay(shifts[0],-1), ...shifts.map(shift => demoDay(shift,0)), demoDay(shifts[shifts.length-1],1)];
          }
        }
      }
      loaded = true;
      draft = cache.get(draftKey()) || {};
      paint();
    } catch (err) {
      if (!live()) return;
      message.textContent = err.message || 'Le rapport est indisponible.';
      body.replaceChildren(actions(button('Réessayer le chargement', load)));
    }
  }

  function previewResult(action, input) {
    if (action === 'start') {
      const shift = shifts.find(s => String(s.id) === String(input.shift_id));
      return {id: crypto.randomUUID(), terminal: shift?.terminal || input.terminal, terminal_label: shift?.terminal_label, assignment_day:shift?.day,
        entries: [], config: report.config, started_at: new Date().toISOString()};
    }
    if (action === 'entry') return {id: input.request_id, metric_slug: input.metric_slug, payload: input.payload, created_at: new Date().toISOString()};
    return {id: session?.id || input.request_id, status: 'closed'};
  }

  async function replay() {
    if (busy || !pending) return;
    busy = true;
    const request = pending;
    paint();
    try {
      const {action, input} = request;
      const result = preview ? previewResult(action, input) : await api(action, input);
      if (action === 'start') {
        session = result; session.entries ||= []; screen = 'main'; draft = cache.get(draftKey()) || {};
        comment = 'Shift démarré.';
      } else if (action === 'entry') {
        if (session?.id === input.session_id && result && !session.entries.some(row => row.id === result.id)) session.entries.push(result);
        comment = 'Activité enregistrée.'; screen = 'main';
      } else {
        const previousKey = action === 'finish' ? 'answers:' + input.session_id : 'survey:' + (input.published_version || report.published_version || 1);
        cache.put(previousKey, null);
        session = null; draft = {}; complete = true;
        comment = preview ? 'Simulation terminée.' : action === 'finish' ? 'Shift terminé. Le bilan a été enregistré.' : 'Rapport envoyé.';
      }
      cache.put('pending', null); pending = null;
      busy = false;
      paint();
    } catch (err) {
      busy = false;
      const code = Number(err.status);
      if ([400, 403, 404, 409, 422].includes(code)) {
        cache.put('pending', null); pending = null;
        if (request.action === 'finish') screen = 'finish';
        comment = err.message || 'Vérifie la saisie puis réessaie.';
      } else {
        comment = (err.message || 'Connexion interrompue.') + ' La saisie est en attente de confirmation.';
      }
      paint();
    }
  }

  function send(action, input) {
    if (busy || pending || !live()) return;
    pending = {action, input};
    cache.put('pending', pending);
    replay();
  }

  function startCard() {
    const card = section('Prendre mon poste');
    const terminals = effectiveConfig().terminals || [];
    const fromPlanning = scheduledPlaces();
    if (isExtime) card.append(line('Choisis ton créneau d’hier, d’aujourd’hui ou de demain, selon la date à Paris. Le lieu est repris du planning GI.'));
    if (preview && fromPlanning && !report.preview_locations?.length) {
      card.append(line(report.preview_location_error ? 'Planning GI indisponible. Cet aperçu utilise un lieu fictif.' : 'Cet aperçu utilise un lieu fictif pour la démonstration.'));
    }
    if (!shifts.length) {
      if (planning) showShiftPlanning(card, planning);
      else card.append(line(isExtime ? 'Aucun créneau GI disponible pour ton compte entre hier et demain.' : 'Aucun créneau GI disponible pour ton compte aujourd’hui.'));
      card.append(actions(button('Actualiser mes créneaux', load)));
      return card;
    }
    const today = isExtime && planning?.today;
    const picker = select(shifts.map(s => ({value: s.id, label: shiftText(s, today)})), 'Sélectionner mon créneau');
    let terminalInput, dateCheck;
    const needsConfirmation = shift => isExtime && (shift.requires_date_confirmation === true || (today && shift.day && shift.day !== today));
    const termArea = el('div', 'form-grid');
    const feedback = el('p', 'status');
    feedback.setAttribute('role', 'alert');
    function choose() {
      const chosen = shifts.find(s => String(s.id) === picker.value);
      termArea.replaceChildren();
      terminalInput = null;
      dateCheck = null;
      start.disabled = false;
      feedback.textContent = '';
      if (!chosen) return;
      if (fromPlanning) {
        termArea.append(el('strong', '', 'Lieu du planning GI'), line(chosen.terminal_label || 'Lieu GI à vérifier avec le responsable de la campagne.'));
        if (chosen.source === 'daily') termArea.append(el('p','muted span-all','Affectation journalière · horaires non renseignés dans GI.'));
        if (needsConfirmation(chosen) && chosen.terminal_label) {
          dateCheck = el('input');
          dateCheck.type = 'checkbox';
          const confirm = el('label','choice span-all');
          confirm.append(dateCheck, el('span','','Je confirme que cette saisie concerne le ' + formatDay(chosen.day) + ' à ' + chosen.terminal_label + '.'));
          termArea.append(confirm);
          start.disabled = true;
          dateCheck.addEventListener('change', () => { start.disabled = !dateCheck.checked; });
        }
        return;
      } else if (terminals.length) {
        terminalInput = select(terminals, 'Sélectionner le terminal');
        if (terminals.some(t => t.value === chosen.terminal)) terminalInput.value = chosen.terminal;
      } else if (chosen.terminal) {
        terminalInput = el('input'); terminalInput.readOnly = true; terminalInput.value = chosen.terminal;
      } else {
        terminalInput = el('input'); terminalInput.placeholder = 'Saisir le terminal du shift'; terminalInput.maxLength = 80;
      }
      termArea.append(labelled('Terminal', terminalInput));
    }
    const start = button('Démarrer mon shift', () => {
      if (!picker.value) { feedback.textContent = 'Sélectionne ton créneau GI.'; picker.focus(); return; }
      if (fromPlanning) {
        const chosen = shifts.find(s => String(s.id) === picker.value);
        if (!chosen?.terminal || !chosen.terminal_label) { feedback.textContent = 'Le lieu de ce créneau doit être rattaché à un point GI avant le démarrage.'; return; }
        const input = {slug:report.slug, shift_id:picker.value, request_id:crypto.randomUUID()};
        if (needsConfirmation(chosen)) {
          if (!dateCheck?.checked) { feedback.textContent = 'Confirme la date et le lieu du créneau.'; dateCheck?.focus(); return; }
          input.confirmed_day = chosen.day;
          input.confirmed_store_id = chosen.gi_store_id;
        }
        send('start', input);
        return;
      }
      const terminal = terminalInput?.value.trim();
      if (!terminal) { feedback.textContent = 'Renseigne le terminal du shift.'; terminalInput?.focus(); return; }
      send('start', {slug: report.slug, shift_id: picker.value, terminal, request_id: crypto.randomUUID()});
    }, 'primary');
    const sameDay = today ? shifts.filter(s => s.day === today) : [];
    if (shifts.length === 1) picker.value = String(shifts[0].id);
    else if (sameDay.length === 1) picker.value = String(sameDay[0].id);
    picker.addEventListener('change', choose);
    choose();
    const controls = actions(start);
    if (isExtime && !preview) controls.append(button('Actualiser mes créneaux', load));
    card.append(labelled('Créneau planifié', picker), termArea, feedback, controls);
    return card;
  }

  function contact(outcome) {
    const card = section(outcomeLabels[outcome]);
    const cfg = effectiveConfig();
    let destinations = [], store, need;
    if (cfg.needs?.length) {
      need = select(cfg.needs, 'Choisir le besoin principal');
      card.append(labelled('Besoin principal', need));
    }
    const recommended = destinationPicker(cfg, session.terminal, false, result => { destinations = result; });
    card.append(recommended.node);
    if (outcome === 'accompanied') {
      card.append(destinationPicker(cfg, session.terminal, true, result => {store = result;}).node);
    }
    const feedback = el('p', 'status');
    feedback.setAttribute('role', 'alert');
    card.append(feedback, actions(button('Annuler', () => { screen = 'main'; paint(); }), button('Enregistrer le contact', () => {
      if (need && !need.value) {feedback.textContent = 'Choisis le besoin principal.'; need.focus(); return;}
      if (recommended.unfinished()) { feedback.textContent = 'Ajoute la destination conseillée ou efface ta sélection.'; return; }
      if (outcome === 'accompanied' && !store) { feedback.textContent = 'Renseigne la boutique où le passager a été accompagné.'; return; }
      const payload = {outcome, destinations};
      if (need?.value) payload.need = need.value;
      if (store) payload.store = store;
      send('entry', {session_id: session.id, request_id: crypto.randomUUID(), metric_slug: 'contact', payload});
    }, 'primary')));
    return card;
  }

  function livePanel() {
    const card = section('Suivi du shift');
    const counts = journal(session);
    const started = new Date(session.started_at);
    const timing = Number.isNaN(started.getTime()) ? '' : session.assignment_day
      ? ' · Saisie ouverte le ' + started.toLocaleString('fr-FR',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Paris'})
      : ' · Début à ' + started.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
    const terminalLabel = session.terminal_label || (effectiveConfig().terminals || []).find(t => t.value === session.terminal)?.label || session.terminal;
    if (isExtime && session.assignment_day) card.append(line('Date du créneau · ' + formatDay(session.assignment_day)));
    card.append(line((scheduledPlaces() ? 'Lieu du planning GI · ' : 'Terminal · ') + terminalLabel + timing));
    const metrics = el('div', 'kpi-grid');
    for (const [key, label] of [['approached','Approchés'], ['qualified','Qualifiés'], ['accompanied','Accompagnés'], ['leaflets','Leaflets']]) {
      const tile = el('div', 'kpi');
      tile.append(el('strong', '', String(counts[key])), el('span', '', label)); metrics.append(tile);
    }
    card.append(metrics, el('h3', '', 'Enregistrer un passager'), line('À la fin du contact, choisis une seule issue. Un accompagnement compte aussi comme échange qualifié et comme approche.'));
    const capture = el('div', 'actions contact-actions');
    Object.entries(outcomeLabels).forEach(([outcome, label]) => capture.append(button(label, () => {
      comment = '';
      if (outcome === 'approach') {
        send('entry', {session_id: session.id, request_id: crypto.randomUUID(), metric_slug: 'contact', payload: {outcome}});
      } else {
        screen = outcome; paint();
      }
    }, outcome === 'approach' ? 'primary' : 'secondary')));
    card.append(capture, el('h3', '', 'Leaflets distribués'));
    const qty = el('input');
    qty.type = 'number'; qty.min = 1; qty.max = 99999; qty.step = 1; qty.value = 1; qty.inputMode = 'numeric';
    const error = el('p', 'status');
    error.setAttribute('role', 'alert');
    card.append(labelled('Quantité distribuée', qty), actions(button('Ajouter les leaflets', () => {
      const n = qty.valueAsNumber;
      if (!Number.isSafeInteger(n) || n <= 0 || n > 99999) { error.textContent = 'Saisis une quantité entière de 1 à 99 999.'; qty.focus(); return; }
      send('entry', {session_id: session.id, request_id: crypto.randomUUID(), metric_slug: 'leaflets', payload: {quantity:n}});
    })), error, actions(button('Passer au bilan de fin de shift', () => { screen = 'finish'; comment = ''; paint(); })));
    return card;
  }

  function paint() {
    if (!live()) return;
    if (switchPerson) switchPerson.disabled = busy;
    message.textContent = comment;
    message.hidden = !comment;
    if (pending) {
      const card = section(busy ? 'Enregistrement en cours…' : 'Saisie à confirmer');
      card.append(line(requestLabel(pending.action)));
      if (!busy) card.append(line('Vérifie la connexion, puis renvoie cette même saisie. Son identifiant est conservé.'), actions(button('Réessayer la synchronisation', replay, 'primary')));
      body.replaceChildren(card); return;
    }
    if (!loaded) return;
    if (complete) {
      const card = section(preview ? 'Aperçu terminé' : 'Enregistrement confirmé');
      card.append(actions(button(report.config?.mode === 'shift' ? 'Voir mes créneaux' : 'Nouvelle réponse', () => { complete = false; screen = 'main'; comment = ''; load(); })));
      body.replaceChildren(card); return;
    }
    if (effectiveConfig().mode !== 'shift') {
      body.replaceChildren(questionnaire(effectiveConfig(), null, draft, saveDraft, answers => {
        send('submit', {slug: report.slug, published_version: report.published_version, request_id: crypto.randomUUID(), answers});
      }, null, false)); return;
    }
    if (!session) { body.replaceChildren(startCard()); return; }
    if (screen === 'finish') {
      body.replaceChildren(questionnaire(effectiveConfig(), session.terminal, draft, saveDraft,
        answers => send('finish', {session_id: session.id, answers}),
        () => { screen = 'main'; paint(); }, true)); return;
    }
    body.replaceChildren(screen === 'main' ? livePanel() : contact(screen));
  }
  await load();
}
