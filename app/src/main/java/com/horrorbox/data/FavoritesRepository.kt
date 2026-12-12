package com.horrorbox.data

import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import java.time.Instant

/**
 * Watchlist do usuário logado, em tempo real.
 *
 * Sem internet, a escrita aparece na hora nos Flows, mas a função `suspend` só retorna quando o
 * servidor confirma. Por isso, não trave a tela esperando o retorno.
 */
class FavoritesRepository(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance(),
) {
    /** Favoritos do usuário logado, do mais novo para o mais antigo. Vazio se não houver login. */
    @OptIn(ExperimentalCoroutinesApi::class)
    val favorites: Flow<List<Favorite>> = auth.userFlow()
        .map { it?.uid }
        .distinctUntilChanged()
        .flatMapLatest { uid ->
            if (uid == null) {
                flowOf(emptyList())
            } else {
                combine(
                    favoritesOf(uid).snapshots(uid),
                    notesOf(uid).snapshots(uid),
                ) { favorites, notes ->
                    val noteById = notes.associate { it.id to it.getString("text") }
                    favorites
                        .mapNotNull { it.toFavorite(noteById[it.id]) }
                        .sortedByDescending { it.addedAt }
                }
            }
        }

    fun isFavorite(mediaType: MediaType, tmdbId: Long): Flow<Boolean> {
        val id = Favorite.idOf(mediaType, tmdbId)
        return favorites.map { list -> list.any { it.id == id } }.distinctUntilChanged()
    }

    /** Salva na watchlist. Se já estiver salvo, não altera nada. */
    suspend fun add(favorite: Favorite) {
        val ref = favoritesOf(requireUid()).document(favorite.id)
        if (ref.get().await().exists()) return
        ref.set(
            mapOf(
                "tmdbId" to favorite.tmdbId,
                "mediaType" to favorite.mediaType.key,
                "title" to favorite.title,
                "posterPath" to favorite.posterPath,
                "year" to favorite.year,
                "genre" to favorite.genre,
                "rating" to favorite.rating,
                "status" to favorite.status.key,
                "watchedAt" to watchedAtFor(favorite.status),
                "addedAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp(),
            )
        ).await()
    }

    /** [id] é o [Favorite.id]. */
    suspend fun setStatus(id: String, status: FavoriteStatus) {
        favoritesOf(requireUid()).document(id).update(
            "status", status.key,
            "watchedAt", watchedAtFor(status),
            "updatedAt", FieldValue.serverTimestamp(),
        ).await()
    }

    /** Salva a anotação privada (até 2000 caracteres). Texto em branco apaga a anotação. */
    suspend fun setNote(id: String, text: String) {
        val ref = notesOf(requireUid()).document(id)
        if (text.isBlank()) {
            ref.delete().await()
        } else {
            ref.set(mapOf("text" to text.trim(), "updatedAt" to FieldValue.serverTimestamp())).await()
        }
    }

    /** Remove o favorito e a anotação dele. */
    suspend fun remove(id: String) {
        val uid = requireUid()
        db.batch()
            .delete(favoritesOf(uid).document(id))
            .delete(notesOf(uid).document(id))
            .commit()
            .await()
    }

    private fun favoritesOf(uid: String) = db.collection("users").document(uid).collection("favorites")

    private fun notesOf(uid: String) = db.collection("users").document(uid).collection("notes")

    private fun requireUid() = checkNotNull(auth.currentUser) { "Nenhum usuário logado" }.uid

    private fun watchedAtFor(status: FavoriteStatus) =
        if (status == FavoriteStatus.WATCHED) FieldValue.serverTimestamp() else null

    private fun CollectionReference.snapshots(uid: String): Flow<List<DocumentSnapshot>> = callbackFlow {
        val registration = addSnapshotListener { snapshot, error ->
            when {
                snapshot != null -> trySend(snapshot.documents)
                // No logout o servidor recusa a escuta antiga. Isso é esperado, não é erro.
                auth.currentUser?.uid == uid -> close(error)
            }
        }
        awaitClose { registration.remove() }
    }
}

/** Retorna `null` se o registro estiver corrompido, para um item ruim não derrubar a lista. */
private fun DocumentSnapshot.toFavorite(note: String?): Favorite? {
    return Favorite(
        tmdbId = get("tmdbId") as? Long ?: return null,
        mediaType = MediaType.fromKey(get("mediaType") as? String) ?: return null,
        title = get("title") as? String ?: return null,
        posterPath = get("posterPath") as? String,
        year = (get("year") as? Number)?.toInt(),
        genre = get("genre") as? String,
        rating = (get("rating") as? Number)?.toDouble(),
        status = FavoriteStatus.fromKey(get("status") as? String) ?: return null,
        watchedAt = instant("watchedAt"),
        addedAt = instant("addedAt"),
        note = note,
    )
}

private fun DocumentSnapshot.instant(field: String): Instant? =
    (get(field, ESTIMATE) as? Timestamp)?.toDate()?.toInstant()
