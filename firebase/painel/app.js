import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js';
import {
  getAuth, connectAuthEmulator, onAuthStateChanged, setPersistence, browserSessionPersistence,
  signInWithEmailAndPassword, sendPasswordResetEmail, signOut,
} from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js';
import {
  getFirestore, connectFirestoreEmulator, collection, collectionGroup, doc, getDoc, onSnapshot, writeBatch, Timestamp,
} from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js';
import { t, lang, setLang, locale, translatePage } from './i18n.js';

const $ = (id) => document.getElementById(id);
const STATUSES = ['to_watch', 'watching', 'watched'];

let auth, db;
let favorites = [];        // registros de todas as watchlists
let users = new Map();     // uid -> perfil
let unsubscribes = [];
let pendingRemoval = null;
let loginError = null;     // função, para traduzir de novo ao trocar o idioma
let loginInfo = null;
let dataError = null;

// ---------- Início e login ----------

async function start() {
  translatePage();
  // O Firebase Hosting entrega a configuração do projeto neste endereço.
  const response = await fetch('/__/firebase/init.json').catch(() => null);
  if (!response?.ok) {
    $('loading').textContent = t('noConfig');
    return;
  }
  const config = await response.json();
  const app = initializeApp(config);
  auth = getAuth(app);
  db = getFirestore(app);
  if (config.projectId.startsWith('demo-')) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  await setPersistence(auth, browserSessionPersistence);
  onAuthStateChanged(auth, onUser);
}

async function onUser(user) {
  stopListening();
  if (!user) return showLogin();
  try {
    const admin = await getDoc(doc(db, 'admins', user.uid));
    if (auth.currentUser?.uid !== user.uid) return;
    if (admin.exists()) return showDashboard(user);
    loginError = () => t('notAdmin');
  } catch (error) {
    loginError = () => errorText(error);
  }
  await signOut(auth);
}

function showOnly(id) {
  for (const section of ['loading', 'login', 'dashboard']) $(section).hidden = section !== id;
  $('logout').hidden = id !== 'dashboard';
}

function showLogin() {
  $('confirm').close();
  $('admin-email').textContent = '';
  $('login').password.value = '';
  $('login').querySelector('[type=submit]').disabled = false;
  renderLoginMessages();
  showOnly('login');
}

function renderLoginMessages() {
  $('login-error').textContent = loginError?.() ?? '';
  $('login-info').textContent = loginInfo?.() ?? '';
}

$('login').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('[type=submit]');
  loginError = null;
  loginInfo = null;
  renderLoginMessages();
  submit.disabled = true;
  try {
    await signInWithEmailAndPassword(auth, form.email.value.trim(), form.password.value);
  } catch (error) {
    loginError = () => errorText(error);
    renderLoginMessages();
    submit.disabled = false;
  }
});

$('forgot').addEventListener('click', async () => {
  const input = $('login').email;
  const email = input.value.trim();
  loginError = null;
  loginInfo = null;
  if (!email || !input.checkValidity()) {
    loginError = () => t(email ? 'badEmail' : 'typeEmail');
    renderLoginMessages();
    input.focus();
    return;
  }
  renderLoginMessages();
  $('forgot').disabled = true;
  auth.languageCode = lang === 'pt' ? 'pt-BR' : 'en';
  try {
    await sendPasswordResetEmail(auth, email);
    loginInfo = () => t('resetSent');
  } catch (error) {
    // A mensagem é a mesma quando a conta não existe, para não revelar quem tem cadastro.
    if (error.code === 'auth/user-not-found') loginInfo = () => t('resetSent');
    else loginError = () => (error.code === 'auth/invalid-email' ? t('badEmail') : errorText(error));
  }
  $('forgot').disabled = false;
  renderLoginMessages();
});

$('logout').addEventListener('click', () => signOut(auth));

function errorText(error) {
  switch (error.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return t('badLogin');
    case 'auth/too-many-requests':
      return t('tooMany');
    case 'auth/network-request-failed':
    case 'unavailable':
      return t('network');
    default:
      return t('generic', error.code ?? error.message);
  }
}

// ---------- Dados em tempo real ----------

function showDashboard(user) {
  loginError = null;
  loginInfo = null;
  dataError = null;
  $('admin-email').textContent = user.email;
  const onError = (error) => {
    dataError = () => errorText(error);
    render();
  };
  // Sem orderBy de propósito: ele esconderia registros corrompidos que não têm a data.
  unsubscribes = [
    onSnapshot(collectionGroup(db, 'favorites'), (snapshot) => {
      favorites = snapshot.docs.map(toRecord).sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0));
      render();
      showOnly('dashboard');
    }, (error) => { onError(error); showOnly('dashboard'); }),
    onSnapshot(collection(db, 'users'), (snapshot) => {
      users = new Map(snapshot.docs.map((d) => [d.id, d.data()]));
      render();
    }, onError),
  ];
}

function stopListening() {
  unsubscribes.forEach((unsubscribe) => unsubscribe());
  unsubscribes = [];
  favorites = [];
  users = new Map();
}

function toRecord(snapshot) {
  const d = snapshot.data();
  const isText = (value) => typeof value === 'string' && value !== '';
  const addedAt = d.addedAt instanceof Timestamp ? d.addedAt.toDate() : null;
  const corrupt = !isText(d.title) || !STATUSES.includes(d.status) || !addedAt
    || snapshot.id !== `${d.mediaType}_${d.tmdbId}` || !['movie', 'tv'].includes(d.mediaType);
  return {
    ref: snapshot.ref,
    id: snapshot.id,
    uid: snapshot.ref.parent.parent.id,
    title: isText(d.title) ? d.title : null,
    genre: isText(d.genre) ? d.genre : null,
    year: Number.isInteger(d.year) ? d.year : null,
    rating: typeof d.rating === 'number' ? d.rating : null,
    poster: /^\/[\w-]+\.(jpg|png|svg|webp)$/.test(d.posterPath) ? d.posterPath : null,
    isTv: d.mediaType === 'tv',
    status: corrupt ? 'corrupt' : d.status,
    addedAt,
  };
}

// ---------- Tela ----------

/** Cria um elemento. Os textos entram como texto puro, nunca como HTML. */
function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((child) => child != null));
  return el;
}

const titleOf = (record) => record.title ?? t('untitled');
const userName = (uid) => users.get(uid)?.displayName || t('unknownUser');
const userEmail = (uid) => users.get(uid)?.email || uid;

function render() {
  $('data-error').textContent = dataError?.() ?? '';
  renderStats();
  renderFilters();

  const search = $('search').value.trim().toLocaleLowerCase();
  const uid = $('filter-user').value;
  const status = $('filter-status').value;
  const visible = favorites.filter((r) =>
    (!uid || r.uid === uid)
    && (!status || r.status === status)
    && (!search || [titleOf(r), r.genre, userName(r.uid), userEmail(r.uid)]
      .some((text) => text?.toLocaleLowerCase().includes(search))));

  $('count').textContent = t('count', visible.length, favorites.length);
  $('rows').replaceChildren(...(visible.length
    ? visible.map(renderRow)
    : [h('tr', {}, h('td', { className: 'empty', colSpan: 6, textContent: t(favorites.length ? 'noMatch' : 'empty') }))]));
}

function renderStats() {
  const saves = new Map();
  for (const r of favorites) {
    if (r.status === 'corrupt') continue;
    const entry = saves.get(r.id) ?? { title: r.title, count: 0 };
    entry.count++;
    saves.set(r.id, entry);
  }
  const top = [...saves.values()].sort((a, b) => b.count - a.count)[0];
  $('stat-records').textContent = favorites.length;
  $('stat-users').textContent = users.size;
  $('stat-top').textContent = top ? t('topCount', top.title, top.count) : '–';
  $('stat-corrupt').textContent = favorites.filter((r) => r.status === 'corrupt').length;
}

function renderFilters() {
  const uids = [...new Set([...users.keys(), ...favorites.map((r) => r.uid)])]
    .sort((a, b) => userName(a).localeCompare(userName(b)));
  fillSelect($('filter-user'), uids.map((uid) => [uid, `${userName(uid)} (${userEmail(uid)})`]));
  fillSelect($('filter-status'), [...STATUSES, 'corrupt'].map((status) => [status, t(status)]));
}

function fillSelect(select, options) {
  const current = select.value;
  select.replaceChildren(...[['', t('all')], ...options].map(([value, text]) => new Option(text, value)));
  select.value = options.some(([value]) => value === current) ? current : '';
}

function renderRow(record) {
  const details = [record.year, record.genre, record.isTv ? t('tv') : null].filter(Boolean).join(' · ');
  const poster = record.poster
    ? h('img', { className: 'poster', src: `https://image.tmdb.org/t/p/w92${record.poster}`, alt: '', loading: 'lazy' })
    : h('span', { className: 'poster' });
  const button = h('button', { type: 'button', className: 'quiet', textContent: t('remove'), onclick: () => askRemoval(record) });
  button.ariaLabel = t('removeItem', titleOf(record), userName(record.uid));

  const cell = (label, ...children) => {
    const td = h('td', {}, ...children);
    td.dataset.label = t(label);
    return td;
  };
  return h('tr', { className: record.status === 'corrupt' ? 'corrupt' : '' },
    h('td', { className: 'movie-cell' }, h('div', { className: 'movie' }, poster,
      h('div', {}, h('strong', { textContent: titleOf(record) }), h('small', { textContent: details || record.id })))),
    cell('user', userName(record.uid), h('small', { textContent: userEmail(record.uid) })),
    cell('status', h('span', { className: `status-${record.status}`, textContent: t(record.status) })),
    cell('rating', record.rating?.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) ?? '–'),
    cell('addedAt', record.addedAt?.toLocaleDateString(locale()) ?? '–'),
    h('td', {}, button));
}

// ---------- Remoção ----------

function askRemoval(record) {
  pendingRemoval = record;
  $('confirm-error').textContent = '';
  $('confirm-text').textContent = t('confirmText', titleOf(record), userName(record.uid));
  $('confirm').showModal();
  $('confirm-cancel').focus();
}

$('confirm-cancel').addEventListener('click', () => $('confirm').close());

$('confirm-ok').addEventListener('click', async () => {
  const { ref, uid, id } = pendingRemoval;
  $('confirm-ok').disabled = true;
  $('confirm-error').textContent = '';
  try {
    const batch = writeBatch(db);
    batch.delete(ref);
    batch.delete(doc(db, 'users', uid, 'notes', id));
    await batch.commit();
    $('confirm').close();
    showToast(t('removed'));
  } catch (error) {
    $('confirm-error').textContent = errorText(error);
  } finally {
    $('confirm-ok').disabled = false;
  }
});

let toastTimer;
function showToast(text) {
  $('toast').textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 4000);
}

// ---------- Filtros e idioma ----------

for (const id of ['search', 'filter-user', 'filter-status']) $(id).addEventListener('input', render);

for (const button of document.querySelectorAll('[data-lang]')) {
  button.addEventListener('click', () => {
    if (button.dataset.lang === lang) return;
    setLang(button.dataset.lang);
    translatePage();
    renderLoginMessages();
    render();
  });
}

start();
