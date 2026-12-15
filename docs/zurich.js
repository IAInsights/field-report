import {zurichRequest as post} from './auth.js?v=zurich1';
export let busy=false;
export function renderZurich(host,profile,slot) {
 const preview=!slot.mine || slot.day>profile.today;
 const root=host.attachShadow({mode:'open'});
 root.innerHTML="<style>* { box-sizing: border-box; }\n:host { color-scheme: light; font: 16px/1.5 system-ui, sans-serif; background: #f3f5f8; color: #182441; }\n:host { display:block; margin: 0; }\n[hidden] { display: none !important; }\n.shell { max-width: 56rem; margin: auto; padding: 0 clamp(1rem, 4vw, 2rem); }\n.topbar { background: #172542; color: white; }\n.top-inner, .identity, .section-heading, .submit-panel { display: flex; align-items: center; gap: .75rem; }\n.top-inner { min-height: 4rem; justify-content: space-between; }\n.identity { font-weight: 650; }\n.airport { border: 1px solid #8799b9; border-radius: .4rem; padding: .2rem .5rem; letter-spacing: .12em; }\nmain { padding-bottom: 3rem !important; }\n.intro { margin: 2.4rem 0 1.6rem; }\n.eyebrow, .step { font-size: .78rem; font-weight: 750; letter-spacing: .12em; color: #405d9b; }\nh1 { font-size: clamp(2rem, 6vw, 3.5rem); margin: 0; line-height: 1.08; }\nh2 { margin: 0; font-size: 1.23rem; }\np { margin: .55rem 0; }\n.intro > p:last-child, .hint { color: #4b5870; }\n.panel { background: white; border: 1px solid #dce3ee; border-radius: .85rem; padding: clamp(1rem, 3vw, 1.5rem); margin-bottom: 1rem; }\n.login { max-width: 28rem; display: grid; gap: .9rem; }\n.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: .9rem; margin-top: .9rem; }\nlabel { display: grid; gap: .35rem; align-content: start; font-size: .91rem; font-weight: 650; }\ninput, textarea, button { font: inherit; }\ninput:not([type=\"radio\"]), textarea { width: 100%; min-height: 2.75rem; border: 1px solid #a9b5c9; border-radius: .45rem; padding: .52rem .65rem; background: white; color: inherit; }\ntextarea { resize: vertical; }\nbutton { min-height: 2.75rem; padding: .5rem 1rem; border: 1px solid transparent; border-radius: .5rem; background: #244d9b; color: white; font-weight: 700; cursor: pointer; }\nbutton:disabled { opacity: .65; cursor: progress; }\nbutton.ghost { background: transparent; border-color: #8799b9; }\n:focus-visible { outline: 3px solid #5685dd; outline-offset: 3px; }\n.brand { margin: 1.15rem 0 .35rem; font-size: .86rem; font-weight: 750; }\n.product-list { list-style: none; padding: 0; margin: 0; }\n.product-card { border: 1px solid #dce3ee; border-radius: .5rem; padding: .55rem .65rem; margin-top: .45rem; }\n.product-card h4 { margin: 0; }\n.product-card .fields { grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr)); gap: .45rem .7rem; margin-top: .45rem; }\n.product-card input:not([type=\"radio\"]) { min-height: 2.25rem; padding: .25rem .45rem; }\n.product-card .choice-list label { min-height: 1.55rem; font-size: .85rem; }\n.last-price { font-size: .85rem; font-weight: 600; color: #4b5870; }\n.price-change { margin: .8rem 0 0; color: #775114; font-size: .9rem; font-weight: 650; }\n.choice-list { min-width: 0; margin: 0; padding: 0; border: 0; }\n.choice-list legend { padding: 0; margin-bottom: .35rem; font-size: .91rem; font-weight: 650; }\n.choice-list label { display: flex; align-items: center; gap: .5rem; min-height: 2rem; font-weight: 500; cursor: pointer; }\n.choice-list input { accent-color: #244d9b; margin: 0; }\n.submit-panel { justify-content: space-between; flex-wrap: wrap; }\n.message { overflow-wrap: anywhere; }\n.message.error { color: #9a2739; }\n.receipt-totals { font-weight: 750; }\n.receipt-table { overflow-x: auto; }\n.receipt-table table { border-collapse: collapse; width: 100%; font-size: .88rem; }\n.receipt-table caption { text-align: left; font-weight: 750; padding: .6rem 0; }\n.receipt-table th, .receipt-table td { text-align: left; padding: .4rem; border-bottom: 1px solid #dce3ee; }\n.receipt-table th:not(:first-child), .receipt-table td:not(:first-child) { white-space: nowrap; }\n.receipt-notes dt { font-weight: 700; margin-top: .5rem; }\n.receipt-notes dd { margin: .15rem 0; white-space: pre-wrap; overflow-wrap: anywhere; }\n.photo-list { list-style: none; padding: 0; }\n.photo-card { display: grid; grid-template-columns: 5rem 1fr; gap: .65rem; border-top: 1px solid #dce3ee; padding: .75rem 0; }\n.photo-card img { width: 5rem; height: 5rem; object-fit: cover; border-radius: .4rem; }\n.photo-card .fields { margin-top: .5rem; }\n.photo-card button { justify-self: start; min-height: 2rem; padding: .25rem .6rem; background: #52617c; }\n.receipt-photos ul { padding-left: 1.25rem; }\n\n\n#mode {font-weight:700;color:#8c4900} h1{overflow-wrap:anywhere} </style>\n  \n  <main class=\"shell\">\n    <div class=\"intro\">\n      <p class=\"eyebrow\">AVOLTA · ZURICH AIRPORT</p>\n      <h1>Bollinger Zurich Store Check</h1><p id=\"assignment\"></p><p id=\"mode\" role=\"status\"></p>\n      <p>Sales, stock, shelf prices and visit notes in one report.</p>\n    </div>\n    \n    <form id=\"visit\" hidden>\n      <section class=\"panel\" aria-labelledby=\"visit-title\">\n        <div class=\"section-heading\"><span class=\"step\">01</span><h2 id=\"visit-title\">Visit details</h2></div>\n        <div class=\"fields\">\n          <fieldset class=\"choice-list\">\n            <legend>Shop</legend>\n            <label><input type=\"radio\" name=\"store_id\" value=\"32465\" required> ZRHL1 · Departures Level 1</label>\n            <label><input type=\"radio\" name=\"store_id\" value=\"32466\"> ZRHL2 · Departures Level 2</label>\n          </fieldset>\n          <label>Visit date <input name=\"date\" type=\"date\" readonly required></label>\n        </div>\n      </section>\n      <section class=\"panel\" aria-labelledby=\"products-title\">\n        <div class=\"section-heading\"><span class=\"step\">02</span><h2 id=\"products-title\">Sales, stock &amp; prices</h2></div>\n        <p class=\"hint\">Stock defaults to Good stock. Change it where needed.</p>\n        <p class=\"message\" id=\"price-status\" role=\"status\"></p>\n        <div id=\"products\"></div>\n      </section>\n      <section class=\"panel\" aria-labelledby=\"notes-title\">\n        <div class=\"section-heading\"><span class=\"step\">03</span><h2 id=\"notes-title\">Visit notes</h2></div>\n        <div class=\"fields\">\n          <label>Feedback and recommendations <textarea name=\"feedback\" rows=\"4\" maxlength=\"4000\"></textarea></label>\n          <label>Competitor pricing <textarea name=\"competitor\" rows=\"4\" maxlength=\"4000\"></textarea></label>\n        </div>\n      </section>\n      <section class=\"panel\" aria-labelledby=\"photos-title\">\n        <div class=\"section-heading\"><span class=\"step\">04</span><h2 id=\"photos-title\">Visit photos</h2></div>\n        <p class=\"hint\">Add up to five JPEG, PNG or WebP photos, up to 5 MB each.</p>\n        <label>Add photos <input id=\"photo-files\" type=\"file\" accept=\"image/jpeg,image/png,image/webp\" multiple></label>\n        <p id=\"photo-status\" class=\"message\" role=\"status\"></p>\n        <ul id=\"photo-list\" class=\"photo-list\"></ul>\n      </section>\n      <div class=\"submit-panel\">\n        <p id=\"save-status\" class=\"message\" role=\"status\"></p>\n        <button type=\"submit\">Submit visit</button>\n      </div>\n    </form>\n    <section id=\"receipt\" class=\"panel\" aria-labelledby=\"receipt-title\" hidden>\n      <h2 id=\"receipt-title\">Visit saved</h2>\n      <p id=\"receipt-text\" role=\"status\"></p>\n      <p id=\"receipt-totals\" class=\"receipt-totals\"></p>\n      <div class=\"receipt-table\">\n        <table>\n          <caption>Product checks sent</caption>\n          <thead><tr><th scope=\"col\">Product</th><th scope=\"col\">Stock</th><th scope=\"col\">Units sold</th><th scope=\"col\">Shelf price</th><th scope=\"col\">Promotion</th></tr></thead>\n          <tbody id=\"receipt-items\"></tbody>\n        </table>\n      </div>\n      <dl class=\"receipt-notes\">\n        <dt>Feedback and recommendations</dt><dd id=\"receipt-feedback\"></dd>\n        <dt>Competitor pricing</dt><dd id=\"receipt-competitor\"></dd>\n      </dl>\n      <div id=\"receipt-photos\" class=\"receipt-photos\" hidden>\n        <h3>Photos saved</h3>\n        <ul id=\"receipt-photo-list\"></ul>\n      </div>\n      <button id=\"new-visit\" type=\"button\">Start another visit</button>\n    </section>\n  </main>\n  <datalist id=\"promotion-types\">\n    <option value=\"Percentage discount\"></option>\n    <option value=\"Price reduction\"></option>\n    <option value=\"Multi-buy\"></option>\n    <option value=\"Buy 2, get 1 free\"></option>\n    <option value=\"Member price\"></option>\n  </datalist>\n";
const catalogue = [
  [254, 'Bollinger', 'Special Cuvée 75 cl'],
  [257, 'Bollinger', 'Rosé 75 cl'],
  [251, 'Bollinger', 'Special Cuvée Magnum 150 cl'],
  [375, 'Bollinger', 'La Grande Année 2015 75 cl'],
  [376, 'Bollinger', 'La Grande Année Rosé 2015 75 cl'],
  [57, 'Bollinger', 'R.D. 75 cl'],
  [58, 'Delamain', 'Pale Dry 50 cl'],
  [248, 'Delamain', 'XO 70 cl'],
  [249, 'Delamain', 'XXO 70 cl'],
];

const visit = root.querySelector('#visit');
const receipt = root.querySelector('#receipt');
const products = root.querySelector('#products');
const saveStatus = root.querySelector('#save-status');
const priceStatus = root.querySelector('#price-status');
const dateInput = visit.elements.date;
const firstShop = visit.querySelector('[name="store_id"]');
const photoInput = root.querySelector('#photo-files');
const photoList = root.querySelector('#photo-list');
const photoStatus = root.querySelector('#photo-status');
const currency = new Intl.NumberFormat('en-CH', { style: 'currency', currency: 'CHF' });

let retry;
let lastPrices = {};
let priceLookup = 0;
let photos = [];

function showStatus(element, message, error = false) {
  element.textContent = message;
  element.classList.toggle('error', error);
}

function clearPhotos() {
  for (const photo of photos) URL.revokeObjectURL(photo.preview);
  photos = [];
  photoList.replaceChildren();
  photoInput.value = '';
  showStatus(photoStatus, '');
}

photoInput.addEventListener('change', () => {
  showStatus(photoStatus, '');
  const files = [...photoInput.files];
  photoInput.value = '';
  if (files.length + photos.length > 5) {
    showStatus(photoStatus, 'Choose up to five photos per visit.', true);
    return;
  }
  if (files.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 5 * 1024 * 1024)) {
    showStatus(photoStatus, 'Use JPEG, PNG or WebP photos, up to 5 MB each.', true);
    return;
  }
  for (const file of files) {
    const photo = { id: crypto.randomUUID(), file, preview: URL.createObjectURL(file) };
    const card = document.createElement('li');
    card.className = 'photo-card';
    const image = document.createElement('img');
    image.src = photo.preview;
    image.alt = 'Selected visit photo';
    const controls = document.createElement('div');
    controls.innerHTML = `
      <label>Photo label <input type="text" data-photo-label maxlength="200" required></label>
      <div class="fields">
        <fieldset class="choice-list"><legend>Brand</legend>
          <label><input type="radio" name="photo-brand-${photo.id}" value="574" checked> Bollinger</label>
          <label><input type="radio" name="photo-brand-${photo.id}" value="334"> Delamain</label>
        </fieldset>
        <button type="button">Remove photo</button>
      </div>`;
    controls.querySelector('[data-photo-label]').value = file.name.slice(0, 200);
    controls.querySelector('button').addEventListener('click', () => {
      URL.revokeObjectURL(photo.preview);
      photos = photos.filter(selected => selected.id !== photo.id);
      card.remove();
    });
    card.append(image, controls);
    photo.card = card;
    photos.push(photo);
    photoList.append(card);
  }
});

async function photoManifest(selected) {
  return Promise.all(selected.map(async photo => {
    const bytes = await photo.file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const sha256 = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    const label = photo.card.querySelector('[data-photo-label]').value.trim();
    if (!label) throw new Error('Add a label to each photo.');
    return {
      id: photo.id, brand_id: Number(photo.card.querySelector('input[type="radio"]:checked').value),
      name: photo.file.name.slice(0, 200), mime: photo.file.type, size: photo.file.size, sha256, label,
    };
  }));
}

let lastBrand;
let productList;
for (const [id, brand, name] of catalogue) {
  if (brand !== lastBrand) {
    const heading = document.createElement('h3');
    heading.className = 'brand';
    heading.textContent = brand;
    products.append(heading);
    productList = document.createElement('ul');
    productList.className = 'product-list';
    products.append(productList);
    lastBrand = brand;
  }
  const card = document.createElement('li');
  card.className = 'product-card';
  card.dataset.item = id;
  card.innerHTML = `
    <h4><span data-product-name>${name}</span><span class="last-price" data-last-price></span></h4>
    <div class="fields">
      <fieldset class="choice-list">
        <legend>Stock level</legend>
        <label><input type="radio" name="stock-${id}" value="0"> Out of stock</label>
        <label><input type="radio" name="stock-${id}" value="1"> Low stock</label>
        <label><input type="radio" name="stock-${id}" value="2" checked> Good stock</label>
      </fieldset>
      <label>Units sold <input data-field="qty" type="number" min="0" max="2147483647" step="1" inputmode="numeric"></label>
      <label>Shelf price (CHF) <input data-field="regular_price" type="number" min="0" max="999999.99" step=".01" inputmode="decimal"></label>
      <fieldset class="choice-list">
        <legend>Promotion</legend>
        <label><input type="radio" name="promotion-${id}" value="no_promotion" checked> No promotion</label>
        <label><input type="radio" name="promotion-${id}" value="active"> Active promotion</label>
      </fieldset>
      <label hidden>Promotion type &amp; offer
        <input data-field="promo_details" list="promotion-types" maxlength="160" pattern=".*\\S.*" placeholder="e.g. 20% off" disabled>
      </label>
      <label hidden>Promo unit price (CHF) <input data-field="promo_price" type="number" min="0" max="999999.99" step=".01" inputmode="decimal" disabled></label>
    </div>
    <p class="price-change" data-price-change role="status" hidden></p>`;
  productList.append(card);
  const promoPrice = card.querySelector('[data-field="promo_price"]');
  card.querySelector('[data-field="regular_price"]').addEventListener('input', () => showPriceChange(card));
  card.querySelectorAll('[name="promotion-' + id + '"]').forEach(option => {
    option.addEventListener('change', () => {
      const active = option.value === 'active';
      for (const field of [promoPrice, card.querySelector('[data-field="promo_details"]')]) {
        field.closest('label').hidden = !active;
        field.disabled = !active;
        field.required = active;
        if (!active) field.value = '';
      }
    });
  });
}

function showPriceChange(card) {
  const input = card.querySelector('[data-field="regular_price"]');
  const previous = lastPrices[card.dataset.item];
  const message = card.querySelector('[data-price-change]');
  const cents = Math.round(input.valueAsNumber * 100);
  const difference = cents - Math.round(previous * 100);
  message.hidden = previous === undefined || !input.validity.valid || !Number.isFinite(difference) || difference === 0;
  message.textContent = message.hidden ? '' :
    `Shelf price changed from ${currency.format(previous)} to ${currency.format(input.valueAsNumber)} (${difference > 0 ? '+' : '−'}${currency.format(Math.abs(difference) / 100)}).`;
}

function showLastPrices(placeholder) {
  for (const card of products.querySelectorAll('.product-card')) {
    const last = lastPrices[card.dataset.item];
    card.querySelector('[data-last-price]').textContent = placeholder ??
      (last === undefined ? ' · No previous price' : ' · Last price ' + currency.format(last));
    showPriceChange(card);
  }
}

async function loadLastPrices() {
  const lookup = ++priceLookup;
  const store = visit.elements.store_id.value;
  lastPrices = {};
  showLastPrices(store ? ' · Loading last price…' : '');
  showStatus(priceStatus, '');
  if (!store || preview) return;
  showStatus(priceStatus, 'Loading last shelf prices…');
  try {
    const prices = await post('/rest/v1/rpc/zurich_store_latest_prices', { p_store_id: Number(store) });
    if (lookup !== priceLookup) return;
    lastPrices = prices;
    showLastPrices();
    showStatus(priceStatus, '');
  } catch (error) {
    if (lookup === priceLookup) {
      showLastPrices(' · Last price unavailable');
      showStatus(priceStatus, error.message, true);
    }
  }
}

visit.querySelectorAll('[name="store_id"]').forEach(shop => shop.addEventListener('change', loadLastPrices));

function resetVisit() {
  clearPhotos();
  visit.reset();
  dateInput.value = slot.day;
  for (const card of products.querySelectorAll('.product-card')) {
    card.querySelector('[name="promotion-' + card.dataset.item + '"]:checked').dispatchEvent(new Event('change'));
  }
  retry = undefined;
  showStatus(saveStatus, '');
  loadLastPrices();
}

root.querySelector('#new-visit').addEventListener('click', () => {
  resetVisit();
  receipt.hidden = true;
  visit.hidden = false;
  firstShop.focus();
});

function readItems() {
  const items = [];
  for (const card of products.querySelectorAll('.product-card')) {
    const value = field => card.querySelector('[data-field="' + field + '"]').value;
    const number = field => value(field) === '' ? null : Number(value(field));
    const stock = Number(card.querySelector('[name="stock-' + card.dataset.item + '"]:checked').value);
    const qty = number('qty');
    const regular_price = number('regular_price');
    const promotionChoice = card.querySelector('[name="promotion-' + card.dataset.item + '"]:checked').value;
    const promotion_status = regular_price === null && promotionChoice !== 'active' ? 'not_checked' : promotionChoice;
    const promo_price = number('promo_price');
    if (regular_price === null && promotion_status !== 'not_checked') {
      card.querySelector('[data-field="regular_price"]').focus();
      throw new Error('Enter a shelf price for ' + card.querySelector('[data-product-name]').textContent + '.');
    }
    if (promotion_status === 'active' && promo_price >= regular_price) {
      card.querySelector('[data-field="promo_price"]').focus();
      throw new Error('The promo price must be below the shelf price for ' + card.querySelector('[data-product-name]').textContent + '.');
    }
    const promo_details = card.querySelector('[data-field="promo_details"]').value.trim() || null;
    if (promotion_status === 'active' && !promo_details) throw new Error('Enter the promotion type and offer.');
    items.push({ item_id: Number(card.dataset.item), stock, qty, regular_price, promotion_status, promo_price, promo_details });
  }
  return items;
}

function showReceipt(saved, visitData) {
  const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(visitData.date + 'T00:00:00Z'));
  const shop = visitData.store_id === 32465 ? 'ZRHL1' : 'ZRHL2';
  root.querySelector('#receipt-text').textContent =
    `${shop} · ${date} · Report ${saved.report_id}`;
  const pieces = saved.pieces_sold ?? '—';
  const turnover = saved.turnover_chf == null ? '—' : currency.format(saved.turnover_chf);
  root.querySelector('#receipt-totals').textContent = `Pieces sold: ${pieces} · Turnover: ${turnover}`;

  const rows = visitData.items.map(item => {
    const [, brand, name] = catalogue.find(([id]) => id === item.item_id);
    const row = document.createElement('tr');
    const stock = ['Out of stock', 'Low stock', 'Good stock'][item.stock] ?? '—';
    const shelf = item.regular_price == null ? '—' : currency.format(item.regular_price);
    const promotion = item.promotion_status === 'active' ? item.promo_details + ' · ' + currency.format(item.promo_price)
      : item.promotion_status === 'no_promotion' ? 'No promotion' : '—';
    for (const value of [brand + ' ' + name, stock, item.qty ?? '—', shelf, promotion]) {
      row.insertCell().textContent = value;
    }
    return row;
  });
  root.querySelector('#receipt-items').replaceChildren(...rows);
  root.querySelector('#receipt-feedback').textContent = visitData.feedback || '—';
  root.querySelector('#receipt-competitor').textContent = visitData.competitor || '—';
  const pictureLinks = (saved.pictures || []).map(picture => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = picture.url;
    link.textContent = picture.label;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    item.append(link);
    return item;
  });
  root.querySelector('#receipt-photo-list').replaceChildren(...pictureLinks);
  root.querySelector('#receipt-photos').hidden = pictureLinks.length === 0;
  visit.hidden = true;
  receipt.hidden = false;
  const title = root.querySelector('#receipt-title');
  title.tabIndex = -1;
  title.focus();
}

visit.addEventListener('submit', async event => {
  event.preventDefault();
  if (preview || busy) return;
  busy=true;
  const button = visit.querySelector('button[type="submit"]');
  const controls = [...visit.elements].map(element => ({ element, disabled: element.disabled }));
  try {
    const data = new FormData(visit);
    const payload = {
      campaign_id: profile.campaign, store_id: Number(data.get('store_id')), date: data.get('date'),
      items: readItems(), feedback: data.get('feedback').trim(), competitor: data.get('competitor').trim(),
    };
    const selectedPhotos = [...photos];
    controls.forEach(({ element }) => { element.disabled = true; });

    showStatus(saveStatus, selectedPhotos.length ? 'Preparing photos…' : 'Saving visit…');
    const manifest = await photoManifest(selectedPhotos);
    const fingerprint = JSON.stringify({ visit: payload, photos: manifest });
    if (retry?.fingerprint !== fingerprint) retry = { fingerprint, id: crypto.randomUUID() };
    button.disabled = true;
    let saved;
    if (manifest.length) {
      const upload = new FormData();
      upload.append('submission', JSON.stringify({ request_id: retry.id, visit: payload, photos: manifest }));
      selectedPhotos.forEach(photo => upload.append(photo.id, photo.file));
      showStatus(saveStatus, 'Uploading photos and saving visit…');
      saved = await post('/functions/v1/zurich-visit-photos', upload);
    } else {
      saved = await post('/rest/v1/rpc/submit_zurich_store_visit', {
        p_request_id: retry.id, p_visit: payload,
      });
    }
    showReceipt(saved, payload);
  } catch (error) {
    showStatus(saveStatus, error.message, true);
  } finally {
    controls.forEach(({ element, disabled }) => { element.disabled = disabled; });
    busy=false; button.disabled = false;
  }
});



root.querySelector('#assignment').textContent=slot.name+' · ZRH · Campaign '+profile.campaign+' · Bollinger & Delamain';
visit.hidden=false;
resetVisit();
if(preview){
 root.querySelector('#mode').textContent='Preview only · Only the assigned promoter can submit from the shift date.';
 visit.querySelector('button[type="submit"]').disabled=true;
}
const observer=new MutationObserver(()=>{if(!host.isConnected){clearPhotos();observer.disconnect();}});
observer.observe(document.querySelector('#main'),{childList:true,subtree:true});
}
