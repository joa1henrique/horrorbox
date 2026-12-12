// Preenche os EMULADORES locais com dados de exemplo. Nunca toca no projeto real:
// os endereços abaixo são fixos em 127.0.0.1 e o projeto é "demo-horrorbox".
// Os logins abaixo só existem no emulador.
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, Timestamp, setLogLevel } from 'firebase/firestore';

setLogLevel('silent');
const PROJECT = 'demo-horrorbox';
const AUTH = `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`;
const PASSWORD = 'terror123';

const users = [
  { uid: 'seed-admin', email: 'admin@horroboxd.test', displayName: 'Admin' },
  { uid: 'seed-ana', email: 'ana@horroboxd.test', displayName: 'Ana Lima' },
  { uid: 'seed-caio', email: 'caio@horroboxd.test', displayName: 'Caio Souza' },
];
const daysAgo = (n) => Timestamp.fromMillis(Date.now() - n * 86_400_000);
const favorite = (tmdbId, title, year, genre, rating, status, days, mediaType = 'movie') => ({
  tmdbId, mediaType, title, posterPath: null, year, genre, rating, status,
  watchedAt: status === 'watched' ? daysAgo(days - 1) : null, addedAt: daysAgo(days), updatedAt: daysAgo(days),
});
const favorites = {
  'seed-ana': [
    favorite(694, 'O Iluminado', 1980, 'Psicológico', 8.2, 'watched', 12),
    favorite(493922, 'Hereditário', 2018, 'Sobrenatural', 7.3, 'to_watch', 3),
    favorite(530385, 'Midsommar: O Mal Não Espera a Noite', 2019, 'Folk Horror', 7.1, 'watching', 1),
  ],
  'seed-caio': [
    favorite(694, 'O Iluminado', 1980, 'Psicológico', 8.2, 'to_watch', 8),
    favorite(30497, 'O Massacre da Serra Elétrica', 1974, 'Slasher', 7.3, 'watched', 20),
    favorite(72844, 'A Maldição da Residência Hill', 2018, 'Sobrenatural', 8.1, 'watching', 5, 'tv'),
  ],
};

for (const { uid, email, displayName } of users) {
  const res = await fetch(AUTH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId: uid, email, displayName, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`Auth: ${await res.text()}`);
}

const env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { host: '127.0.0.1', port: 8080 } });
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  for (const { uid, email, displayName } of users) {
    await setDoc(doc(db, 'users', uid), { displayName, email, language: 'pt', createdAt: daysAgo(30), updatedAt: daysAgo(30) });
  }
  await setDoc(doc(db, 'admins/seed-admin'), { email: users[0].email });
  for (const [uid, list] of Object.entries(favorites)) {
    for (const f of list) await setDoc(doc(db, 'users', uid, 'favorites', `${f.mediaType}_${f.tmdbId}`), f);
  }
  await setDoc(doc(db, 'users/seed-ana/notes/movie_694'), { text: 'Rever no escuro total.', updatedAt: daysAgo(11) });
  // Registro corrompido de propósito, para demonstrar a remoção pelo painel.
  await setDoc(doc(db, 'users/seed-caio/favorites/movie_0'), { tmdbId: 'abc', title: '', status: '???' });
});
await env.cleanup();

console.log('\nDados de exemplo prontos.');
console.log('Painel:        http://localhost:5000');
console.log('Emulator UI:   http://localhost:4000');
console.log('Logins de teste: veja scripts/seed.js\n');
if (process.argv.includes('--wait')) {
  console.log('Ctrl+C para encerrar.');
  setInterval(() => {}, 1 << 30);
}
