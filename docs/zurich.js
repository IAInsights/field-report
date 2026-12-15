import {zurichRequest as post} from './auth.js?v=zurich1';
export let busy=false;
export function renderZurich(host,profile,slot,onHome) {
 const preview=!profile.admin && (!slot.mine || Math.abs(Date.parse(slot.day)-Date.parse(profile.today))>86400000);
 const root=host.attachShadow({mode:'open'});
 root.innerHTML="<link rel=\"stylesheet\" href=\"./zurich.css?v=list9\">\n  \n  <main class=\"shell\">\n    <div class=\"intro\">\n      <p class=\"eyebrow\">AVOLTA · ZURICH AIRPORT</p>\n      <h1>Bollinger Zurich Store Check</h1><p id=\"assignment\"></p><p id=\"mode\" role=\"status\"></p>\n      \n    </div>\n    \n    <form id=\"visit\" hidden>\n      <section class=\"panel\" aria-labelledby=\"visit-title\">\n        <div class=\"section-heading\"><span class=\"step\">01</span><h2 id=\"visit-title\">Choose your shop</h2></div>\n        <div class=\"fields\">\n          <fieldset class=\"choice-list\">\n            <legend hidden>Shop</legend>\n            <label><input type=\"radio\" name=\"store_id\" value=\"32465\" required> ZRHL1 · Departures Level 1</label>\n            <label><input type=\"radio\" name=\"store_id\" value=\"32466\"> ZRHL2 · Departures Level 2</label>\n          </fieldset>\n          <input type=\"hidden\" name=\"date\">\n        </div>\n      </section>\n      <section class=\"panel\" aria-labelledby=\"products-title\">\n        <div class=\"section-heading\"><span class=\"step\">02</span><h2 id=\"products-title\">Product checks</h2></div>\n        <p class=\"hint\">Tap a value to edit it. Stock defaults to Good stock.</p>\n        <p class=\"message\" id=\"price-status\" role=\"status\"></p>\n        <div id=\"products\"></div>\n      </section>\n      <section class=\"panel\" aria-labelledby=\"notes-title\">\n        <div class=\"section-heading\"><span class=\"step\">03</span><h2 id=\"notes-title\">Visit notes</h2></div>\n        <div class=\"fields\">\n          <label>Feedback and recommendations <textarea name=\"feedback\" rows=\"4\" maxlength=\"4000\"></textarea></label>\n          <label>Competitor pricing <textarea name=\"competitor\" rows=\"4\" maxlength=\"4000\"></textarea></label>\n        </div>\n      </section>\n      <section class=\"panel\" aria-labelledby=\"photos-title\">\n        <div class=\"section-heading\"><span class=\"step\">04</span><h2 id=\"photos-title\">Visit photos</h2></div>\n        <p class=\"hint\">Add up to five JPEG, PNG or WebP photos, up to 5 MB each.</p>\n        <label>Add photos <input id=\"photo-files\" type=\"file\" accept=\"image/jpeg,image/png,image/webp\" multiple></label>\n        <p id=\"photo-status\" class=\"message\" role=\"status\"></p>\n        <ul id=\"photo-list\" class=\"photo-list\"></ul>\n      </section>\n      <div class=\"submit-panel\">\n        <p id=\"save-status\" class=\"message\" role=\"status\"></p>\n        <button type=\"submit\">Review report</button>\n      </div>\n    </form>\n    <section id=\"receipt\" class=\"panel\" aria-labelledby=\"receipt-title\" hidden>\n      <h2 id=\"receipt-title\">✓ Visit saved</h2>\n      <p id=\"receipt-text\" role=\"status\"></p>\n      <div class=\"metrics\"><div>Units sold<strong id=\"pieces\"></strong></div><div><span id=\"turnover-label\">Turnover</span><strong id=\"turnover\"></strong></div></div>\n\n<div id=\"receipt-photos\" class=\"receipt-photos\" hidden>\n        <h3>Photos saved</h3>\n        <ul id=\"receipt-photo-list\"></ul>\n      </div>\n      \n      <div class=\"receipt-table\">\n        <table>\n          <caption>Product checks sent</caption>\n          <thead><tr><th scope=\"col\">Product</th><th scope=\"col\">Stock</th><th scope=\"col\">Units sold</th><th scope=\"col\">Shelf price</th><th scope=\"col\">Promotion</th></tr></thead>\n          <tbody id=\"receipt-items\"></tbody>\n        </table>\n      </div>\n      <dl class=\"receipt-notes\">\n        <dt>Feedback and recommendations</dt><dd id=\"receipt-feedback\"></dd>\n        <dt>Competitor pricing</dt><dd id=\"receipt-competitor\"></dd>\n      </dl>\n      <p id=\"send-status\" role=\"status\" class=\"message\"></p>\n      <div class=\"return\">\n        <button type=\"button\" id=\"edit\">Edit report</button>\n        <button type=\"button\" id=\"send\">Validate &amp; send report</button>\n        <button type=\"button\" id=\"home\">My reports</button>\n        <button id=\"new-visit\" type=\"button\">Check the other shop</button></div>\n    </section>\n  </main>\n  <datalist id=\"promotion-types\">\n    <option value=\"Percentage discount\"></option>\n    <option value=\"Price reduction\"></option>\n    <option value=\"Multi-buy\"></option>\n    <option value=\"Buy 2, get 1 free\"></option>\n    <option value=\"Member price\"></option>\n  </datalist>\n";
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
let loadingPrices=false;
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
      <label>Photo label <select data-photo-label required>
        <option value="">Select a label</option>
        <option>Stand</option><option>Gondola</option><option>Backwall</option><option>Competition</option>
      </select></label>
      <label>Comment (optional)<textarea data-photo-comment rows="2" placeholder="Add a comment about this photo"></textarea></label>
      <div class="fields">
        <fieldset class="choice-list"><legend>Brand</legend>
          <label><input type="radio" name="photo-brand-${photo.id}" value="574" checked> Bollinger</label>
          <label><input type="radio" name="photo-brand-${photo.id}" value="334"> Delamain</label>
        </fieldset>
        <button type="button">Remove photo</button>
      </div>`;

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
      comments: photo.card.querySelector('[data-photo-comment]').value.trim() || null,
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
    <h4><span data-product-name>${brand} ${name}</span></h4>
    <div class="fields">
      <label>Stock<select name="stock-${id}">
        <option value="0">Out of stock</option><option value="1">Low stock</option><option value="2" selected>Good stock</option>
      </select></label>
      <label>Units sold <input data-field="qty" placeholder="—" type="number" min="0" max="2147483647" step="1" inputmode="numeric"></label>
      <label>Shelf price (CHF) <input data-field="regular_price" placeholder="—" type="number" min="0" max="999999.99" step=".01" inputmode="decimal"></label>
      <label>Promotion<select name="promotion-${id}">
        <option value="no_promotion">No promotion</option><option value="active">Active promotion</option>
      </select></label>
      <label hidden>Promotion type &amp; offer
        <input data-field="promo_details" list="promotion-types" maxlength="160" pattern=".*\\S.*" placeholder="e.g. 20% off" disabled>
      </label>
      <label hidden>Discount (%)<input data-field="discount" type="text" inputmode="decimal" placeholder="-20" maxlength="10" disabled></label>
      <label hidden>Promo unit price (CHF) <input data-field="promo_price" type="number" min="0" max="999999.99" step=".01" inputmode="decimal" disabled></label>
    </div>
    <span class="last-price" data-last-price></span>
    <p class="price-change" data-price-change role="status" hidden></p>`;
  productList.append(card);
  const promoPrice = card.querySelector('[data-field="promo_price"]');
  const offer=card.querySelector('[data-field="promo_details"]');
  const discount=card.querySelector('[data-field="discount"]');
  const shelf=card.querySelector('[data-field="regular_price"]');
  function updateDiscount(){
    const percent=!offer.disabled && offer.value.trim().toLowerCase()==='percentage discount';
    discount.closest('label').hidden=!percent;
    discount.required=percent;
    discount.disabled=!percent;
    if(!percent){
      if(promoPrice.readOnly)promoPrice.value='';
      promoPrice.readOnly=false;
      discount.value='';
      discount.setCustomValidity('');
      return;
    }
    promoPrice.readOnly=true;
    const result=percentagePrice(discount.value,shelf.value);
    promoPrice.value=result?.price??'';
    discount.setCustomValidity(result?'':'Enter a discount up to 100%, e.g. -20, and a positive shelf price.');
  }
  offer.addEventListener('input',updateDiscount);
  offer.addEventListener('change',updateDiscount);
  discount.addEventListener('input',updateDiscount);
  shelf.addEventListener('input', () => showPriceChange(card));
  shelf.addEventListener('reprice',updateDiscount);
  card.querySelectorAll('[name="promotion-' + id + '"]').forEach(option => {
    option.addEventListener('change', () => {
      const active = option.value === 'active';
      for (const field of [promoPrice, card.querySelector('[data-field="promo_details"]')]) {
        field.closest('label').hidden = !active;
        field.disabled = !active;
        field.required = active;
        if (!active) field.value = '';
      }
      updateDiscount();
    });
  });
}

function percentagePrice(raw,shelf){
  const match=raw.trim().match(/^[-−]?\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*%?$/);
  if(!match)return null;
  const rate=Number(match[1].replace(',','.'));
  const cents=Math.round(Number(shelf)*100);
  if(rate<=0||rate>100||!(cents>0))return null;
  const net=Math.round(cents*(10000-Math.round(rate*100))/10000);
  return net<cents?{price:(net/100).toFixed(2),rate}:null;
}

function showPriceChange(card) {
  const input = card.querySelector('[data-field="regular_price"]');
  input.dispatchEvent(new Event("reprice"));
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
      (last === undefined ? 'No previous price' : '');
    showPriceChange(card);
  }
}

async function loadLastPrices() {
  const lookup = ++priceLookup;
  const store = visit.elements.store_id.value;
  lastPrices = {};
  showLastPrices(store ? 'Loading last price…' : '');
  showStatus(priceStatus, '');
  loadingPrices=Boolean(store);
  for(const card of products.querySelectorAll('.product-card')){
    const field=card.querySelector('[data-field="regular_price"]');
    field.value='';
    field.oninput=()=>{field.dataset.edited='yes';};
    delete field.dataset.edited;
    showPriceChange(card);
  }
  if (!store) return;
  showStatus(priceStatus, 'Loading last shelf prices…');
  try {
    const prices = await post('/rest/v1/rpc/zurich_store_latest_prices', { p_store_id: Number(store) });
    if (lookup !== priceLookup) return;
    lastPrices = prices || {};
    for(const card of products.querySelectorAll('.product-card')){
      const field=card.querySelector('[data-field="regular_price"]');
      const last=lastPrices[card.dataset.item];
      if(!field.dataset.edited && last!=null)field.value=Number(last).toFixed(2);
    }
    showLastPrices();
    showStatus(priceStatus, '');
  } catch (error) {
    if (lookup === priceLookup) {
      showLastPrices('Last price unavailable');
      showStatus(priceStatus, error.message, true);
    }
  } finally {if(lookup===priceLookup)loadingPrices=false;}
}

visit.querySelectorAll('[name="store_id"]').forEach(shop => shop.addEventListener('change', loadLastPrices));

function resetVisit() {
  clearPhotos();
  visit.reset();
  dateInput.value = slot.day;
  for (const card of products.querySelectorAll('.product-card')) {
    card.querySelector('[name="promotion-' + card.dataset.item + '"]').dispatchEvent(new Event('change'));
  }
  retry = undefined;
  showStatus(saveStatus, '');
  loadLastPrices();
}

let pending=null;
const send=root.querySelector('#send'),edit=root.querySelector('#edit'),home=root.querySelector('#home');
const sendStatus=root.querySelector('#send-status');
home.onclick=()=>{if(!busy)onHome();};
edit.onclick=()=>{
  if(busy||!pending)return;
  pending=null;
  receipt.hidden=true;
  root.querySelector('.intro').hidden=false;
  visit.hidden=false;
  showStatus(saveStatus,'');
  firstShop.focus();
};
root.querySelector('#new-visit').addEventListener('click', () => {
  if(busy||pending)return;
  root.querySelector('.intro').hidden=false;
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
    const stock = Number(card.querySelector('[name="stock-' + card.dataset.item + '"]').value);
    const qty = number('qty');
    const regular_price = number('regular_price');
    const promotionChoice = card.querySelector('[name="promotion-' + card.dataset.item + '"]').value;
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
    let promo_details = card.querySelector('[data-field="promo_details"]').value.trim() || null;
    if(promo_details?.toLowerCase()==='percentage discount'){
      const discount=percentagePrice(value('discount'),regular_price);
      if(!discount||Number(discount.price)!==promo_price)throw new Error('Check the percentage discount.');
      promo_details+=' -'+discount.rate+'%';
    }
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
    `${shop} · ${date} · ${slot.name}` + (pending ? "" : " · Report "+saved.report_id);
  const pieces = saved.pieces_sold ?? '—';
  const turnover = saved.turnover_chf == null ? '—' : currency.format(saved.turnover_chf);
  root.querySelector('#pieces').textContent=pieces;
  root.querySelector('#turnover').textContent=turnover;

  const rows = visitData.items.map(item => {
    const [, brand, name] = catalogue.find(([id]) => id === item.item_id);
    const row = document.createElement('tr');
    const stock = ['Out of stock', 'Low stock', 'Good stock'][item.stock] ?? '—';
    const shelf = item.regular_price == null ? '—' : currency.format(item.regular_price);
    const promotion = item.promotion_status === 'active' ? item.promo_details + ' · ' + currency.format(item.promo_price)
      : item.promotion_status === 'no_promotion' ? 'No promotion' : '—';
    for (const value of [brand + ' ' + name, stock, item.qty ?? '—', shelf, promotion]) {
      const cell=row.insertCell();
      cell.dataset.title=['Product','Stock','Units sold','Shelf price','Promotion'][cell.cellIndex];
      cell.textContent=value;
    }
    return row;
  });
  root.querySelector('#receipt-items').replaceChildren(...rows);
  root.querySelector('#receipt-feedback').textContent = visitData.feedback || '—';
  root.querySelector('#receipt-competitor').textContent = visitData.competitor || '—';
  const pictureLinks = (saved.pictures || []).map((picture,index) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = picture.url;
    link.textContent = picture.label || 'Photo '+(index+1);
    const photo=photos.find(p=>picture.url.includes(p.id))||photos[index];
    if(photo){
      const thumb=document.createElement('img');
      thumb.src=photo.preview;
      thumb.alt=picture.label || 'Visit photo';
      link.prepend(thumb);
    }

    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    item.append(link);
    if(picture.comments){const note=document.createElement("p");note.textContent=picture.comments;item.append(note);}
    return item;
  });
  root.querySelector('#receipt-photo-list').replaceChildren(...pictureLinks);
  root.querySelector('#receipt-photos').hidden = pictureLinks.length === 0;
  visit.hidden = true;
  receipt.hidden = false;
  const title = root.querySelector('#receipt-title');
  title.textContent=pending?(preview?'Preview · Nothing saved':'Review your report'):'✓ Report sent';
  root.querySelector('#turnover-label').textContent=pending?'Estimated turnover':'Turnover';
  root.querySelector('#receipt-photos h3').textContent=pending?'Selected photos':'Photos saved';
  root.querySelector('caption').textContent=pending?'Product checks':'Product checks sent';
  edit.hidden=!pending;
  send.hidden=!pending;
  send.disabled=preview;
  receipt.classList.toggle('reviewing',!!pending);
  if(pending){
    const anchor=root.querySelector('#receipt-photos');
    receipt.insertBefore(sendStatus,anchor);
    receipt.insertBefore(send,anchor);
  }
  send.setAttribute('aria-describedby','send-status');
  home.hidden=!!pending&&!preview;
  root.querySelector('#new-visit').hidden=!!pending;
  const reason=[
    !slot.mine?'Sign in with the account assigned to this visit.':'',
    slot.mine?'Promoters can submit the day before, on the visit date or the day after (Zurich time).':''
  ].filter(Boolean).join(' ');
  showStatus(sendStatus,pending?(preview?reason:'Check the details before sending. Nothing has been sent yet.'):'');
  title.tabIndex = -1;
  root.querySelector('.intro').hidden=true;
  title.focus({preventScroll:true});
  window.scrollTo(0,0);

}

visit.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  if(loadingPrices){showStatus(saveStatus,'Wait for prices to load, then try again.',true);return;}
  busy=true;
  const button = visit.querySelector('button[type="submit"]');
  const controls = [...visit.elements].map(element => ({ element, disabled: element.disabled }));
  try {
    const data = new FormData(visit);
    const payload = {
      campaign_id: profile.campaign, scheduled_promoter_id: slot.promoter_id, store_id: Number(data.get('store_id')), date: data.get('date'),
      items: readItems(), feedback: data.get('feedback').trim(), competitor: data.get('competitor').trim(),
    };
    const selectedPhotos = [...photos];
    controls.forEach(({ element }) => { element.disabled = true; });

    showStatus(saveStatus,'Preparing recap…');
    const manifest=await photoManifest(selectedPhotos);
    const pieces=payload.items.reduce((n,i)=>n+(i.qty||0),0);
    const prices=payload.items.map(i=>i.promotion_status==='active'?i.promo_price:i.regular_price);
    const estimate=payload.items.some((i,k)=>i.qty && prices[k]==null)?null:
      payload.items.reduce((n,i,k)=>n+(i.qty||0)*Math.round(100*prices[k]),0)/100;
    pending={payload,manifest,selectedPhotos};
    showReceipt({pieces_sold:pieces,turnover_chf:estimate,
      pictures:manifest.map((p,i)=>({...p,url:selectedPhotos[i].preview}))},payload);
  } catch (error) {
    showStatus(saveStatus, error.message, true);
  } finally {
    controls.forEach(({ element, disabled }) => { element.disabled = disabled; });
    busy=false; button.disabled = false;
  }
});



send.onclick=async()=>{
  if(!pending||preview||busy)return;
  busy=true;
  send.disabled=edit.disabled=true;
  showStatus(sendStatus,'Sending report…');
  const {payload,manifest,selectedPhotos}=pending;
  try{
    const fingerprint = JSON.stringify({ visit: payload, photos: manifest });
    if (retry?.fingerprint !== fingerprint) retry = { fingerprint, id: crypto.randomUUID() };

    let saved;
    if (manifest.length) {
      const upload = new FormData();
      upload.append('submission', JSON.stringify({ request_id: retry.id, visit: payload, photos: manifest }));
      selectedPhotos.forEach(photo => upload.append(photo.id, photo.file));
      showStatus(sendStatus, 'Uploading photos and saving visit…');
      saved = await post('/functions/v1/zurich-visit-photos', upload);
    } else {
      saved = await post('/rest/v1/rpc/submit_zurich_store_visit', {
        p_request_id: retry.id, p_visit: payload,
      });
    }

    pending=null;
    showReceipt(saved,payload);
  }catch(error){
    showStatus(sendStatus,error.message,true);
  }finally{
    busy=false;
    send.disabled=edit.disabled=false;
  }
};

root.querySelector('#assignment').textContent='ZRH · Campaign '+profile.campaign+' · Bollinger & Delamain';
visit.hidden=false;
resetVisit();
if(profile.admin && !slot.mine){
 root.querySelector('#mode').textContent='Manager · Submitting for '+slot.name+' on the scheduled date '+slot.day+'.';
}
if(preview){
 root.querySelector('#mode').textContent='Preview only · No data will be saved. Promoters can submit assigned visits from one day before to one day after (Zurich time).';
 visit.querySelector('button[type="submit"]').textContent='Preview recap';
}
const observer=new MutationObserver(()=>{if(!host.isConnected){clearPhotos();observer.disconnect();}});
observer.observe(document.querySelector('#main'),{childList:true,subtree:true});
}
