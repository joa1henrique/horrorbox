import { test, before, beforeEach, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import {
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch,
  collection, collectionGroup, serverTimestamp, Timestamp, setLogLevel,
} from 'firebase/firestore';

setLogLevel('silent');
let env, ana, bia, admin, anon;

const favorite = (over = {}) => ({
  tmdbId: 694, mediaType: 'movie', title: 'O Iluminado', posterPath: '/abc123.jpg', year: 1980,
  genre: 'Psicológico', rating: 8.2, status: 'to_watch', watchedAt: null,
  addedAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
});
const profile = (over = {}) => ({
  displayName: 'Ana', email: 'ana@test.com', language: 'pt',
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
});
const FAV = 'users/ana/favorites/movie_694';
const NOTE = 'users/ana/notes/movie_694';

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-horrorbox',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
  ana = env.authenticatedContext('ana', { email: 'ana@test.com' }).firestore();
  bia = env.authenticatedContext('bia', { email: 'bia@test.com' }).firestore();
  admin = env.authenticatedContext('root', { email: 'root@test.com' }).firestore();
  anon = env.unauthenticatedContext().firestore();
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'admins/root'), { email: 'root@test.com' }));
});
after(() => env.cleanup());

test('dono cria, lê, atualiza e remove o próprio favorito', async () => {
  await assertSucceeds(setDoc(doc(ana, FAV), favorite()));
  await assertSucceeds(getDocs(collection(ana, 'users/ana/favorites')));
  await assertSucceeds(updateDoc(doc(ana, FAV), {
    status: 'watched', watchedAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await assertSucceeds(deleteDoc(doc(ana, FAV)));
});

test('campos opcionais podem faltar', async () => {
  const { posterPath, year, genre, rating, watchedAt, ...minimal } = favorite();
  await assertSucceeds(setDoc(doc(ana, FAV), minimal));
});

test('outro usuário e visitante não acessam a watchlist', async () => {
  await setDoc(doc(ana, FAV), favorite());
  for (const db of [bia, anon]) {
    await assertFails(getDoc(doc(db, FAV)));
    await assertFails(setDoc(doc(db, FAV), favorite()));
    await assertFails(deleteDoc(doc(db, FAV)));
    await assertFails(getDocs(collectionGroup(db, 'favorites')));
  }
});

test('favorito inválido é recusado', async () => {
  const invalid = [
    { title: '' }, { title: 5 }, { tmdbId: '694' }, { tmdbId: 1 }, { mediaType: 'tv' },
    { status: 'visto' }, { rating: 11 }, { year: '1980' }, { extra: true },
    { posterPath: 'https://site.com/x.jpg' }, { addedAt: Timestamp.fromMillis(0) },
  ];
  for (const over of invalid) {
    await assertFails(setDoc(doc(ana, FAV), favorite(over)));
  }
});

test('addedAt não muda depois de criado', async () => {
  await setDoc(doc(ana, FAV), favorite());
  await assertFails(updateDoc(doc(ana, FAV), { addedAt: Timestamp.fromMillis(0), updatedAt: serverTimestamp() }));
});

test('admin lista e remove favoritos de todos, mas não cria nem edita', async () => {
  await setDoc(doc(ana, FAV), favorite());
  await setDoc(doc(ana, NOTE), { text: 'segredo', updatedAt: serverTimestamp() });
  await assertSucceeds(getDocs(collectionGroup(admin, 'favorites')));
  await assertSucceeds(getDocs(collection(admin, 'users')));
  await assertFails(updateDoc(doc(admin, FAV), { title: 'x', updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(admin, 'users/ana/favorites/movie_1'), favorite({ tmdbId: 1 })));
  const batch = writeBatch(admin);
  batch.delete(doc(admin, FAV));
  batch.delete(doc(admin, NOTE));
  await assertSucceeds(batch.commit());
});

test('anotação privada só o dono lê', async () => {
  await assertSucceeds(setDoc(doc(ana, NOTE), { text: 'segredo', updatedAt: serverTimestamp() }));
  await assertSucceeds(getDoc(doc(ana, NOTE)));
  await assertFails(getDoc(doc(bia, NOTE)));
  await assertFails(getDoc(doc(admin, NOTE)));
});

test('ninguém vira admin sozinho', async () => {
  await assertFails(setDoc(doc(ana, 'admins/ana'), { email: 'ana@test.com' }));
  await assertFails(setDoc(doc(admin, 'admins/ana'), { email: 'ana@test.com' }));
  await assertSucceeds(getDoc(doc(ana, 'admins/ana')));
  await assertFails(getDoc(doc(ana, 'admins/root')));
});

test('perfil: só o dono escreve, com o próprio e-mail e idioma válido', async () => {
  await assertSucceeds(setDoc(doc(ana, 'users/ana'), profile()));
  await assertSucceeds(updateDoc(doc(ana, 'users/ana'), { language: 'en', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(ana, 'users/ana'), { language: 'fr', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(ana, 'users/ana'), { email: 'x@test.com', updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(bia, 'users/ana'), profile({ email: 'bia@test.com' })));
  await assertFails(getDoc(doc(bia, 'users/ana')));
});
