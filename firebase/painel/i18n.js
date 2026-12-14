const pt = {
  panel: 'Painel administrativo', language: 'Idioma', loading: 'Carregando…', logout: 'Sair',
  loginTitle: 'Entrar no painel',
  email: 'E-mail', password: 'Senha', login: 'Entrar',
  forgot: 'Esqueci minha senha', typeEmail: 'Digite seu e-mail para receber o link.', badEmail: 'Digite um e-mail válido.',
  resetSent: 'Confira seu e-mail e a caixa de spam.',
  badLogin: 'E-mail ou senha incorretos.', notAdmin: 'Esta conta não é de administrador.',
  tooMany: 'Muitas tentativas. Espere alguns minutos e tente de novo.',
  network: 'Sem conexão com o servidor. Verifique a internet e tente de novo.',
  noConfig: 'O Firebase não está configurado neste endereço. Veja firebase/README.md.',
  generic: 'Algo deu errado ({0}).',
  title: 'Watchlists dos usuários',
  statRecords: 'Registros salvos', statUsers: 'Usuários cadastrados', statTop: 'Mais salvo', statCorrupt: 'Corrompidos',
  topCount: '{0} ({1}×)',
  search: 'Buscar', searchHint: 'Título, gênero ou usuário', user: 'Usuário', status: 'Status',
  all: 'Todos', to_watch: 'Para ver', watching: 'Assistindo', watched: 'Assistido', corrupt: 'Corrompido',
  movie: 'Filme ou série', rating: 'Nota', addedAt: 'Adicionado em', actions: 'Ações',
  tv: 'Série', untitled: 'Sem título', unknownUser: 'Usuário sem perfil',
  count: 'Mostrando {0} de {1}', empty: 'Nenhum favorito foi salvo ainda.', noMatch: 'Nenhum registro com esses filtros.',
  remove: 'Remover', removeItem: 'Remover {0} da lista de {1}', cancel: 'Cancelar',
  confirmTitle: 'Remover este registro?',
  confirmText: '“{0}” vai sair da lista de {1}, junto com a anotação privada, se houver. Não dá para desfazer.',
  removed: 'Registro removido.',
};
const en = {
  panel: 'Admin panel', language: 'Language', loading: 'Loading…', logout: 'Sign out',
  loginTitle: 'Sign in to the panel',
  email: 'Email', password: 'Password', login: 'Sign in',
  forgot: 'Forgot my password', typeEmail: 'Enter your email to receive the link.', badEmail: 'Enter a valid email.',
  resetSent: 'Check your email and your spam folder.',
  badLogin: 'Wrong email or password.', notAdmin: 'This account is not an administrator.',
  tooMany: 'Too many attempts. Wait a few minutes and try again.',
  network: 'Cannot reach the server. Check your connection and try again.',
  noConfig: 'Firebase is not set up at this address. See firebase/README.md.',
  generic: 'Something went wrong ({0}).',
  title: 'User watchlists',
  statRecords: 'Saved records', statUsers: 'Registered users', statTop: 'Most saved', statCorrupt: 'Corrupted',
  topCount: '{0} ({1}×)',
  search: 'Search', searchHint: 'Title, genre or user', user: 'User', status: 'Status',
  all: 'All', to_watch: 'To watch', watching: 'Watching', watched: 'Watched', corrupt: 'Corrupted',
  movie: 'Movie or series', rating: 'Rating', addedAt: 'Added on', actions: 'Actions',
  tv: 'Series', untitled: 'Untitled', unknownUser: 'User without profile',
  count: 'Showing {0} of {1}', empty: 'No favorites have been saved yet.', noMatch: 'No records match these filters.',
  remove: 'Remove', removeItem: 'Remove {0} from {1}’s list', cancel: 'Cancel',
  confirmTitle: 'Remove this record?',
  confirmText: '“{0}” will be removed from {1}’s list, along with its private note, if any. This cannot be undone.',
  removed: 'Record removed.',
};
const dictionaries = { pt, en };

export let lang = localStorage.getItem('lang') ?? (navigator.language.startsWith('pt') ? 'pt' : 'en');
if (!dictionaries[lang]) lang = 'pt';

export function setLang(value) {
  lang = value;
  localStorage.setItem('lang', value);
}

export const locale = () => (lang === 'pt' ? 'pt-BR' : 'en-US');

export const t = (key, ...args) => dictionaries[lang][key].replace(/\{(\d)\}/g, (_, i) => args[i]);

export function translatePage() {
  document.documentElement.lang = locale();
  document.title = `HorrorBoxd · ${t('panel')}`;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
  for (const el of document.querySelectorAll('[data-i18n-label]')) el.ariaLabel = t(el.dataset.i18nLabel);
  for (const el of document.querySelectorAll('[data-lang]')) el.ariaPressed = String(el.dataset.lang === lang);
}
