
import { request, getToken } from './auth.js';

const PAGE_SIZE = 12;
const state = { page: 1, pages: 1, query: '' };

const form = document.querySelector('#catalog-filters');
const searchInput = document.querySelector('#vehicle-search');
const grid = document.querySelector('#vehicle-grid');
const status = document.querySelector('#catalog-status');
const count = document.querySelector('#vehicle-count');
const empty = document.querySelector('#catalog-empty');
const access = document.querySelector('#catalog-access');
const accessMessage = document.querySelector('#catalog-access-message');
const pagination = document.querySelector('#catalog-pagination');
const previousButton = document.querySelector('#previous-page');
const nextButton = document.querySelector('#next-page');
const pageIndicator = document.querySelector('#page-indicator');

const money = (value) => Number(value).toLocaleString('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

function showAccessMessage(error) {
  grid.replaceChildren();
  pagination.hidden = true;
  empty.hidden = true;
  access.hidden = false;
  status.textContent = '';

  if (error.status === 401 || error.status === 403) {
    accessMessage.textContent = 'O servidor atual restringe a consulta de veículos a contas de administrador. A listagem pública para visitantes ainda não está disponibilizada no backend deste projeto.';
  } else {
    accessMessage.textContent = error.message || 'Não foi possível consultar o estoque agora. Tente novamente mais tarde.';
  }
}

function createVehicleCard(vehicle) {
  const article = document.createElement('article');
  article.className = 'store-card';

  const link = document.createElement('a');
  link.className = 'store-card-link';
  link.href = `/pages/veiculo-detalhes.html?id=${encodeURIComponent(vehicle.id)}`;
  link.setAttribute('aria-label', `Ver detalhes de ${vehicle.marca?.nome || ''} ${vehicle.modelo}`);

  const imageWrap = document.createElement('div');
  imageWrap.className = 'store-card-image';

  const image = document.createElement('img');
  image.src = /^\/media\/[a-f0-9-]{36}\.webp$/.test(vehicle.foto || '')
    ? vehicle.foto
    : '/assets/images/veiculos/sem-foto.svg';
  image.alt = `${vehicle.marca?.nome || ''} ${vehicle.modelo}`;
  image.loading = 'lazy';
  image.addEventListener('error', () => {
    image.src = '/assets/images/veiculos/sem-foto.svg';
  }, { once: true });
  imageWrap.append(image);

  const body = document.createElement('div');
  body.className = 'store-card-body';

  const category = document.createElement('span');
  category.className = 'store-card-category';
  category.textContent = vehicle.categoria?.nome || 'Veículo';

  const title = document.createElement('h3');
  title.textContent = `${vehicle.marca?.nome || ''} ${vehicle.modelo}`.trim();

  const metadata = document.createElement('p');
  metadata.className = 'store-card-meta';
  metadata.textContent = `${vehicle.ano} • ${Number(vehicle.quilometragem || 0).toLocaleString('pt-BR')} km`;

  const footer = document.createElement('div');
  footer.className = 'store-card-footer';

  const price = document.createElement('strong');
  price.className = 'store-card-price';
  price.textContent = money(vehicle.preco);

  const detail = document.createElement('span');
  detail.className = 'store-card-action';
  detail.textContent = 'Ver detalhes →';

  footer.append(price, detail);
  body.append(category, title, metadata, footer);
  link.append(imageWrap, body);
  article.append(link);
  return article;
}

async function loadVehicles() {
  access.hidden = true;
  empty.hidden = true;
  status.textContent = 'Carregando veículos...';
  count.textContent = '';
  grid.replaceChildren();

  if (!getToken()) {
    showAccessMessage({ status: 401 });
    return;
  }

  const params = new URLSearchParams({
    page: String(state.page),
    limit: String(PAGE_SIZE),
    status: 'DISPONIVEL',
  });
  if (state.query) params.set('q', state.query);

  try {
    const result = await request(`/veiculos?${params.toString()}`, { base: '/api' });
    const vehicles = Array.isArray(result.items) ? result.items : [];

    vehicles.forEach((vehicle) => grid.append(createVehicleCard(vehicle)));

    state.pages = Math.max(1, Number(result.pages) || 1);
    count.textContent = `${result.total || 0} ${(result.total || 0) === 1 ? 'veículo disponível' : 'veículos disponíveis'}`;
    status.textContent = '';
    empty.hidden = vehicles.length > 0;
    pagination.hidden = state.pages <= 1;
    pageIndicator.textContent = `Página ${state.page} de ${state.pages}`;
    previousButton.disabled = state.page <= 1;
    nextButton.disabled = state.page >= state.pages;
  } catch (error) {
    showAccessMessage(error);
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  state.query = searchInput.value.trim();
  state.page = 1;
  loadVehicles();
});

document.querySelector('#clear-search').addEventListener('click', () => {
  searchInput.value = '';
  state.query = '';
  state.page = 1;
  loadVehicles();
});

previousButton.addEventListener('click', () => {
  if (state.page > 1) {
    state.page -= 1;
    loadVehicles();
  }
});

nextButton.addEventListener('click', () => {
  if (state.page < state.pages) {
    state.page += 1;
    loadVehicles();
  }
});

document.querySelector('#current-year').textContent = new Date().getFullYear();
loadVehicles();
