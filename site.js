import './scroll.js';

if (!('CSSViewTransitionRule' in globalThis)) {
  document.documentElement.classList.add('page-motion-fallback');
}

const menu = document.querySelector('.mobile-nav');
if (menu) {
  document.addEventListener('click', event => {
    if (!menu.contains(event.target) || event.target.closest('a')) menu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
  document.addEventListener('focusin', event => {
    if (!menu.contains(event.target)) menu.open = false;
  });
}

const search = document.querySelector('#catalog-search');
if (search) {
  const sort = document.querySelector('#catalog-sort');
  const grid = document.querySelector('.product-grid');
  const empty = document.querySelector('#catalog-empty');
  const normalize = (value) => value.toLowerCase().replaceAll('ё', 'е').replace(/(\p{L})(?=\d)|(\d)(?=\p{L})/gu, '$1$2 ').replace(/[^\p{L}\d]+/gu, ' ').trim();
  const compareNames = new Intl.Collator('ru', { numeric: true }).compare;
  const entries = [...grid.querySelectorAll('[data-catalog-item]')].map((card, index) => ({
    card, index, name: card.dataset.name, text: normalize(card.dataset.search),
    price: card.dataset.price === '' ? null : Number(card.dataset.price),
  }));
  function compare(a, b) {
    if (sort.value === 'default') return a.index - b.index;
    const direction = sort.value.endsWith('-up') ? 1 : -1;
    if (sort.value.startsWith('name')) return direction * compareNames(a.name, b.name);
    if (a.price == null || b.price == null) return Number(a.price == null) - Number(b.price == null) || compareNames(a.name, b.name);
    return direction * (a.price - b.price) || compareNames(a.name, b.name);
  }
  function updateCatalog() {
    const query = normalize(search.value);
    const compact = query.replaceAll(' ', '');
    const terms = query.split(' ');
    const ordered = [...entries].sort(compare);
    for (const { card, text, name } of ordered) {
      const byModel = normalize(name).replaceAll(' ', '').includes(compact);
      const byDetails = terms.every(term => {
        if (term.length > 2 && !/^\d+$/.test(term)) return text.includes(term);
        return (' ' + text + ' ').includes(' ' + term + ' ');
      });
      card.hidden = !byModel && !byDetails;
      grid.append(card);
    }
    const total = ordered.filter(({ card }) => !card.hidden).length;
    empty.hidden = total > 0;
    document.querySelector('#catalog-count').textContent = search.value.trim() ? 'Найдено: ' + total + ' из ' + entries.length : '';
    const url = new URL(location.href);
    if (search.value.trim()) url.searchParams.set('q', search.value.slice(0, 160));
    else url.searchParams.delete('q');
    if (sort.value !== 'default') url.searchParams.set('sort', sort.value);
    else url.searchParams.delete('sort');
    if (url.href !== location.href) {
      try { history.replaceState(history.state, '', url); } catch {}
    }
  }
  const order = new URLSearchParams(location.search).get('sort');
  if ([...sort.options].some(option => option.value === order)) sort.value = order;
  document.querySelector('#catalog-reset').addEventListener('click', () => {
    search.value = '';
    sort.value = 'default';
    updateCatalog();
    search.focus();
  });
  search.value = new URLSearchParams(location.search).get('q')?.slice(0, 160) ?? '';
  search.addEventListener('input', updateCatalog);
  sort.addEventListener('change', updateCatalog);
  updateCatalog();
}

const showcase = document.querySelector('.hero-showcase');
const heroNext = showcase?.querySelector('[data-hero-next]');
if (heroNext) {
  const slides = [...showcase.querySelectorAll('[data-hero-slide]')];
  const position = showcase.querySelector('[data-hero-position]');
  const controls = showcase.querySelector('.hero-controls');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let active = 0;
  let timer;
  function move(step) {
    slides[active].hidden = true;
    active = (active + slides.length + step) % slides.length;
    slides[active].hidden = false;
    position.textContent = (active + 1) + ' / ' + slides.length;
  }
  function schedule() {
    clearTimeout(timer);
    if (motion.matches || document.hidden || showcase.matches(':hover') || showcase.matches(':focus-within')) return;
    timer = setTimeout(() => {
      position.setAttribute('aria-live', 'off');
      move(1);
      schedule();
    }, 6000);
  }
  function manual(step) {
    position.setAttribute('aria-live', 'polite');
    move(step);
    schedule();
  }
  heroNext.addEventListener('click', () => manual(1));
  showcase.querySelector('[data-hero-prev]').addEventListener('click', () => manual(-1));
  showcase.addEventListener('pointerenter', schedule);
  showcase.addEventListener('pointerleave', schedule);
  showcase.addEventListener('focusin', schedule);
  showcase.addEventListener('focusout', () => queueMicrotask(schedule));
  document.addEventListener('visibilitychange', schedule);
  motion.addEventListener('change', schedule);
  window.addEventListener('pagehide', () => clearTimeout(timer));
  window.addEventListener('pageshow', schedule);
  controls.hidden = false;
  schedule();
}

const variantSelect = document.querySelector('#variant-select');
if (variantSelect) {
  const price = document.querySelector('#detail-price');
  const image = document.querySelector('#detail-image');
  const quote = document.querySelector('#detail-quote');
  const caption = document.querySelector('.detail-figure figcaption');
  const original = { price: price.textContent, image: image.getAttribute('src'), srcset: image.srcset };
  variantSelect.addEventListener('change', () => {
    const option = variantSelect.selectedOptions[0];
    price.textContent = option.dataset.price ?? original.price;
    const nextImage = option.dataset.image;
    const nextLarge = option.dataset.imageLarge;
    image.src = nextImage ?? original.image;
    image.srcset = nextImage ? (nextLarge ? nextImage + ' 480w, ' + nextLarge + ' 960w' : '') : original.srcset;
    caption.hidden = !(nextImage ? nextLarge : original.srcset);
    const destination = new URL(quote.href);
    if (variantSelect.value) destination.searchParams.set('variant', variantSelect.value);
    else destination.searchParams.delete('variant');
    quote.href = destination.href;
  });
}

const quoteKey = 'uraltech-quote-v1';
const maxItems = 30;
function readQuote() {
  try {
    const items = JSON.parse(localStorage.getItem(quoteKey) ?? '[]');
    return Array.isArray(items) ? items.filter((item) => item && typeof item.product === 'string' &&
      typeof item.variant === 'string' && Number.isInteger(item.quantity) &&
      item.quantity >= 1 && item.quantity <= 100000).slice(0, maxItems) : [];
  } catch { return []; }
}

function updateCounts(items) {
  for (const count of document.querySelectorAll('[data-quote-count]')) {
    count.textContent = items.length;
    count.setAttribute('aria-label', 'Позиций в корзине: ' + items.length);
    count.hidden = items.length === 0;
  }
}

function saveQuote(items) {
  let persisted = false;
  try {
    localStorage.setItem(quoteKey, JSON.stringify(items));
    persisted = true;
  } catch {}
  updateCounts(items);
  return persisted;
}

function addToQuote(items, product, variant = '', sale = false) {
  if (items.some((item) => item.product === product && item.variant === variant && Boolean(item.sale) === sale)) return true;
  if (items.length >= maxItems) return false;
  items.push({ product, variant, quantity: 1, sale });
  return true;
}

updateCounts(readQuote());
window.addEventListener('pageshow', () => updateCounts(readQuote()));
window.addEventListener('storage', (event) => {
  if (event.key === quoteKey) updateCounts(readQuote());
window.addEventListener('pageshow', () => updateCounts(readQuote()));
});

function selectedVariant(link) {
  return link.hasAttribute('data-quote-detail') ? (variantSelect?.value ?? '') : (link.dataset.quoteVariant ?? '');
}

for (const link of document.querySelectorAll('[data-quote-add]')) {
  const label = link.firstChild;
  const initialLabel = label.textContent;
  function repaint(items = readQuote()) {
    const added = items.some((item) => item.product === link.dataset.quoteAdd && item.variant === selectedVariant(link) && Boolean(item.sale) === link.hasAttribute('data-sale'));
    link.classList.toggle('is-added', added);
    label.textContent = added ? 'В корзине ✓' : initialLabel;
  }
  repaint();
  window.addEventListener('pageshow', () => repaint());
  window.addEventListener('storage', event => {
    if (event.key === quoteKey) repaint();
  });
  if (link.hasAttribute('data-quote-detail')) variantSelect?.addEventListener('change', () => repaint());
  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (link.classList.contains('is-added')) {
      const target = new URL(link.href);
      for (const key of ['product', 'variant', 'sale']) target.searchParams.delete(key);
      event.preventDefault();
      location.assign(target);
      return;
    }
    event.preventDefault();
    const items = readQuote();
    if (addToQuote(items, link.dataset.quoteAdd, selectedVariant(link), link.hasAttribute('data-sale'))) {
      if (!saveQuote(items)) return location.assign(link.href);
      repaint(items);
    } else {
      location.assign(link.href);
    }
  });
}

const form = document.querySelector('#request-form');
if (form) {
  const query = new URLSearchParams(location.search);
  const editor = form.querySelector('[data-quote-editor]');
  const rows = form.querySelector('#quote-rows');
  const add = form.querySelector('#quote-new');
  const status = form.querySelector('.form-status');
  const submit = form.querySelector('button[type=submit]');
  let catalog = [];
  let items = readQuote();
  let requestKey = '';
  let previousFields = '';
  const params = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'yclid', 'gclid'];

  function labeled(label, input) {
    const element = document.createElement('label');
    element.append(label, input);
    return element;
  }

  const contact = form.querySelector('.cart-contact');
  const next = form.querySelector('#next-step');
  const back = form.querySelector('#back-step');
  const money = new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',minimumFractionDigits:0});
  function unit(item) {
    const p = catalog.find(p=>p.id === item.product);
    if (!p) return null;
    if (item.sale) return p.sale ? p.salePrice ?? null : null;
    if (item.variant) return p.variants.find(v=>v.id===item.variant)?.retail ?? null;
    const prices = new Set(p.variants.map(v=>v.retail));
    return prices.size === 1 ? [...prices][0] ?? null : null;
  }
  function step(checkout) {
    contact.hidden = !checkout;
    contact.disabled = !checkout;
    next.hidden = checkout;
    back.hidden = !checkout;
  }
  next.onclick = () => {
    if (!form.reportValidity()) return;
    if (form.hasAttribute('data-email-only') && !items.length) {add.focus();return;}
    step(true);
    contact.scrollIntoView({block:'nearest'});
    (form.elements.name || submit).focus({preventScroll:true});
  };
  back.onclick = () => {
    step(false);
    editor.scrollIntoView({block:'center'});
    next.focus({preventScroll:true});
  };
  function updateTotal() {
    const selected = items.filter(item=>item.product);
    form.querySelector('.cart-empty').hidden = items.length>0;
    const total = form.querySelector('.cart-total');
    total.replaceChildren();
    function line(label, value) {
      const row = document.createElement('div');
      const amount = document.createElement('b');
      amount.textContent = value;
      row.append(label,amount);
      total.append(row);
    }
    const units = selected.reduce((n,item)=>n+item.quantity,0);
    line('Позиций',selected.length);
    line('Количество',units+' шт.');
    const unknown = selected.filter(item=>unit(item)==null).length;
    if (unknown) line('Цена по запросу',unknown+' поз.');
    const sum = selected.reduce((n,item)=>n+Math.round((unit(item) ?? 0)*100)*item.quantity,0);
    line(unknown && unknown<selected.length ? 'По известным ценам' : 'Предварительно',
      unknown && unknown===selected.length ? 'По запросу' : money.format(sum/100));
    [...rows.children].forEach((row,i)=>{
      const item=items[i], price=unit(item);
      const cost=row.querySelector('.cart-cost');
      cost.textContent=price==null ? 'По запросу' : money.format(Math.round(price*100)*item.quantity/100);
      if (price!=null && item.quantity>1) {
        const each=document.createElement('small');
        each.textContent=money.format(price)+' за шт.';
        cost.append(each);
      }
    });
  }
  function renderRows(focusIndex = -1) {
    rows.replaceChildren();
    add.disabled = items.length >= maxItems;
    items.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'quote-row';
      const model = document.createElement('select');
      model.required = true;
      model.append(new Option('Выберите модель', ''), ...catalog.map(({ id, title }) => new Option(title, id)));
      model.value = item.product;
      const choices = catalog.find((product) => product.id === item.product)?.variants ?? [];
      const variant = document.createElement('select');
      variant.append(new Option('Уточнить при заказе', ''), ...choices.map(({ id, name }) => new Option(name, id)));
      variant.value = item.variant;
      variant.disabled = choices.length === 0;
      const quantity = document.createElement('input');
      Object.assign(quantity, { type: 'number', min: '1', max: '100000', value: item.quantity, required: true });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'quote-remove';
      remove.setAttribute('aria-label', 'Убрать позицию ' + (index + 1));
      remove.textContent = '×';
      const picture = document.createElement('img');
      picture.className = 'cart-photo';
      picture.alt = '';
      function updatePhoto() {
        const product = catalog.find(p => p.id === item.product);
        const choice = product?.variants.find(v => v.id === item.variant);
        picture.src = new URL(choice?.image || product?.image || 'assets/equipment-placeholder.svg', import.meta.url);
      }
      updatePhoto();
      const stepper = document.createElement('div');
      stepper.className = 'cart-stepper';
      quantity.setAttribute('aria-label','Количество, шт.');
      for (const step of [-1,1]) {
        const change = document.createElement('button');
        change.type = 'button';
        change.textContent = step < 0 ? '−' : '+';
        change.setAttribute('aria-label',step < 0 ? 'Уменьшить количество' : 'Увеличить количество');
        change.onclick = () => {
          quantity.value = Math.max(1,Math.min(100000,Number(quantity.value)+step));
          quantity.dispatchEvent(new Event('input',{bubbles:true}));
        };
        if (step === 1) stepper.append(quantity);
        stepper.append(change);
      }
      const modelField = labeled('Модель', model);
      const productName = document.createElement('div');
      productName.className = 'cart-name';
      const selectedModel = catalog.find(p => p.id === item.product);
      if (selectedModel) {
        const name = document.createElement('strong');
        name.textContent = selectedModel.title + (item.sale ? ' · остаток' : '');
        const change = document.createElement('button');
        change.type = 'button';
        change.textContent = 'Заменить';
        change.onclick = () => { productName.replaceWith(modelField); model.focus(); };
        productName.append(name,change);
      }
      row.append(picture,selectedModel ? productName : modelField);
      if (choices.length) row.append(labeled('Исполнение', variant));
      else productName.classList.add('single-model');
      const cost=document.createElement('div');
      cost.className='cart-cost';
      row.append(stepper,cost,remove);
      if (item.sale) {
        const offer = catalog.find(product => product.id === item.product)?.offer;
        if (offer) {
          const note = document.createElement('div');
          note.className = 'quote-offer';
          note.textContent = offer.text.split(' · ').slice(1).join(' · ') || offer.text;
          row.append(note);
        }
      }
      rows.append(row);
      model.addEventListener('change', () => {
        item.product = model.value;
        item.sale = false;
        item.variant = '';
        saveQuote(items);
        renderRows(index);
      });
      variant.addEventListener('change', () => {
        item.variant = variant.value;
        updatePhoto();
        updateTotal();
        saveQuote(items);
      });
      quantity.addEventListener('input', () => {
        item.quantity = quantity.validity.valid ? Number(quantity.value) : 0;
        if (item.quantity) saveQuote(items);
        updateTotal();
      });
      remove.addEventListener('click', () => {
        items.splice(index, 1);
        saveQuote(items);
        renderRows(Math.min(index, items.length - 1));
        if (!items.length) add.focus();
      });
      if (index === focusIndex) (productName.querySelector('button') || model).focus();
    });
    updateTotal();
  }

  submit.disabled = true;
  fetch(new URL('./catalog-variants.json?v=131', import.meta.url)).then((response) => {
    if (!response.ok) throw new Error();
    return response.json();
  }).then((data) => {
    catalog = data;
    const available = new Map(catalog.map((item) => [item.id, item]));
    const before = items.length;
    items = items.filter((item) => available.has(item.product));
    if (before !== items.length || (query.has('product') && !available.has(query.get('product')))) {
      status.hidden = false;
      status.textContent = 'Некоторые сохранённые модели больше недоступны в каталоге.';
    }
    const incoming = available.get(query.get('product'));
    if (incoming) {
      const variant = incoming.variants.some((item) => item.id === query.get('variant')) ? query.get('variant') : '';
      if (!addToQuote(items, incoming.id, variant, query.get('sale') === '1')) {
        status.hidden = false;
        status.textContent = 'В подборке уже 30 позиций. Удалите лишнюю и добавьте нужную модель.';
      }
    }
    for (const item of items) {
      if (item.sale && !available.get(item.product).sale) {
        status.hidden = false;
        status.textContent = 'Предложение снято с распродажи. Вы можете уточнить остаток у менеджера.';
      }
      if (item.variant && !available.get(item.product).variants.some(variant => variant.id === item.variant)) {
        item.variant = '';
        status.hidden = false;
        status.textContent = 'Одно из исполнений больше недоступно. Проверьте корзину перед отправкой.';
      }
    }
    if (saveQuote(items) && incoming) {
      const cleanUrl = new URL(location.href);
      cleanUrl.searchParams.delete('product');
      cleanUrl.searchParams.delete('variant');
      cleanUrl.searchParams.delete('sale');
      history.replaceState(null, '', cleanUrl);
    }
    renderRows();
    editor.hidden = false;
    step(false);
    submit.disabled = false;
  }).catch(() => {
    status.hidden = false;
    status.classList.add('error');
    if (form.hasAttribute('data-email-only')) {
      status.textContent = 'Не удалось загрузить список. Позвоните или напишите в отдел продаж.';
      return;
    }
    status.textContent = 'Не удалось загрузить корзину. Обновите страницу или укажите оборудование в комментарии.';
    submit.disabled = false;
  });

  if (form.hasAttribute('data-email-only')) {
    const resetOutput = () => {
      form.querySelector('#list-output').hidden = true;
      status.hidden = true;
    };
    editor.addEventListener('input', resetOutput);
    editor.addEventListener('click', event => {
      if (event.target.closest('button')) resetOutput();
    });
  }
  add.addEventListener('click', () => {
    if (items.length >= maxItems) return;
    items.push({ product: '', variant: '', quantity: 1 });
    renderRows(items.length - 1);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (contact.hidden) { next.click(); return; }
    if (submit.disabled) return;
    if (form.hasAttribute('data-email-only')) {
      status.hidden = false;
      if (!items.length) {
        status.textContent = 'Добавьте хотя бы одну позицию.';
        add.focus();
        return;
      }
      const lines = items.map(item => {
        const product = catalog.find(p => p.id === item.product);
        const variant = product.variants.find(v => v.id === item.variant);
        return [product.title, variant?.name, item.sale ? 'уточнить складской остаток · ' + product.offer.text : ''].filter(Boolean).join(', ') + ' — ' + item.quantity + ' шт.';
      });
      const output = form.querySelector('#list-output');
      output.hidden = false;
      const field = output.querySelector('textarea');
      field.value = ['Здравствуйте! Прошу сообщить цены, наличие и сроки поставки.', ...lines].join('\n');
      try {
        await navigator.clipboard.writeText(field.value);
        status.textContent = 'Список скопирован. Вставьте его в письмо и отправьте в отдел продаж.';
      } catch {
        field.select();
        status.textContent = 'Скопируйте выделенный текст и вставьте в письмо.';
      }
      return;
    }
    if (form.hasAttribute('data-demo')) {
      status.hidden = false;
      status.classList.remove('error');
      status.textContent = 'Тестовая отправка прошла. Данные никуда не переданы.';
      return;
    }
    if (editor.hidden && !form.elements.message.value.trim()) {
      status.hidden = false;
      status.classList.add('error');
      status.textContent = 'Укажите оборудование в комментарии или обновите страницу.';
      return;
    }
    const fields = new URLSearchParams(new FormData(form));
    const selection = editor.hidden ? [] : items.map(({product, variant, quantity, sale}) => ({
      product, variant, quantity, ...(sale ? {sale:true, offerVersion:catalog.find(p => p.id === product)?.offer?.version} : {})
    }));
    fields.set('items', JSON.stringify(selection));
    try {
      if (form.elements.attributionConsent.checked) {
        for (const key of params) if (query.get(key)) fields.set(key, query.get(key).slice(0,300));
      }
    } catch {}
    const payload = fields.toString();
    if (previousFields !== payload) requestKey = globalThis.crypto?.randomUUID?.() ?? '';
    previousFields = payload;
    fields.set('requestKey', requestKey);
    const controls = [...form.elements].filter((control) => !control.disabled);
    controls.forEach((control) => { control.disabled = true; });
    status.hidden = false;
    status.classList.remove('error');
    status.textContent = 'Отправляем заявку…';
    let accepted = false;
    try {
      const response = await fetch(form.action, { method: 'POST', body: fields, headers: { Accept: 'application/json' } });
      if (response.status === 429) throw new Error('Слишком много попыток. Подождите минуту и повторите отправку.');
      if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Сервис временно недоступен. Повторите отправку позже или позвоните нам.');
      const result = await response.json();
      if (response.status === 409) {
        const latest = await fetch(new URL('./catalog-variants.json?v=131', import.meta.url), {cache:'no-store'});
        if (!latest.ok) throw new Error('Обновите страницу для проверки цен.');
        const updated = await latest.json();
        if (items.some(item => !updated.some(p => p.id === item.product))) {
          throw new Error('В подборке есть снятые с продажи модели. Обновите страницу для проверки каталога.');
        }
        catalog = updated;
        renderRows();
        previousFields = '';
      }
      if (!response.ok) throw new Error(result.error || 'Не удалось отправить заявку.');
      status.textContent = 'Заявка принята. Номер обращения — ' + result.id + '.';
      form.reset();
      items = [];
      saveQuote(items);
      requestKey = '';
      previousFields = '';
      accepted = true;
      form.dispatchEvent(new CustomEvent('uraltech:request-sent', { bubbles: true }));
    } catch (error) {
      status.classList.add('error');
      status.textContent = error instanceof TypeError ? 'Не удалось отправить заявку. Попробуйте ещё раз или позвоните нам.' : error.message;
    } finally {
      controls.forEach((control) => { control.disabled = false; });
      if (accepted) renderRows();
    }
  });
}


// Public conversion hooks: no contacts or other form values are included.
for (const link of document.querySelectorAll('a[href^="tel:"], a[href^="mailto:"], .doc-list a')) {
  link.addEventListener('click', () => document.dispatchEvent(new CustomEvent('uraltech:contact-click', {
    detail: { type: link.getAttribute('href').startsWith('tel:') ? 'phone' : link.getAttribute('href').startsWith('mailto:') ? 'email' : 'document' },
  })));
}
// Carry campaign labels in internal navigation, without writing browser storage.
// Labels enter the saved lead only after the separate optional choice in the form.
const campaign = new URLSearchParams(location.search);
for (const link of document.querySelectorAll('a[href]')) {
  const target = new URL(link.href, location.href);
  if (target.origin !== location.origin || !target.pathname.endsWith('/') || target.hash) continue;
  for (const key of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','yclid','gclid']) {
    if (campaign.get(key) && !target.searchParams.has(key)) target.searchParams.set(key,campaign.get(key).slice(0,300));
  }
  link.href = target.href;
}
try { sessionStorage.removeItem('uraltech-attribution'); } catch {}
