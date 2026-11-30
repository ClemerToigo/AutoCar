import { request } from './auth.js';
const grid = document.querySelector('#services-grid');
const status = document.querySelector('#services-status');
const empty = document.querySelector('#services-empty');
const access = document.querySelector('#services-access');
const previous = document.querySelector('#previous-page');
const next = document.querySelector('#next-page');
let page = 1, pages = 1, sequence = 0;
const money = (value) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
async function load() {
  const number = ++sequence; grid.replaceChildren(); empty.hidden = true; access.hidden = true;
  document.querySelector('#services-pagination').hidden = true; status.textContent = 'Carregando serviços…';
  try {
    const data = await request(`/servicos?page=${page}&limit=12`, { base: '/api/publico', authenticated: false });
    if (number !== sequence) return;
    pages = data.pages;
    if (page > pages) { page = pages; return load(); }
    for (const service of data.items) {
      const card = document.createElement('article'); card.className = 'store-card store-service-card';
      const title = document.createElement('h3'); title.textContent = service.nome;
      const description = document.createElement('p'); description.textContent = service.descricao || 'Consulte a equipe AutoCar para saber mais.';
      const price = document.createElement('strong'); price.className = 'store-card-price'; price.textContent = money(service.preco);
      card.append(title, description, price); grid.append(card);
    }
    status.textContent = ''; empty.hidden = data.items.length > 0;
    document.querySelector('#services-pagination').hidden = pages <= 1;
    document.querySelector('#page-indicator').textContent = `Página ${page} de ${pages}`;
    previous.disabled = page <= 1; next.disabled = page >= pages;
  } catch (error) {
    if (number !== sequence) return;
    status.textContent = ''; access.hidden = false;
    document.querySelector('#services-access-message').textContent = error.message || 'Não foi possível carregar os serviços.';
  }
}
previous.addEventListener('click', () => { if (page > 1) { page--; load(); } });
next.addEventListener('click', () => { if (page < pages) { page++; load(); } });
document.querySelector('#current-year').textContent = new Date().getFullYear();
load();
