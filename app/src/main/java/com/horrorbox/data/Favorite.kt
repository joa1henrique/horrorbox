package com.horrorbox.data

import java.time.Instant

enum class MediaType(val key: String) {
    MOVIE("movie"),
    TV("tv");

    companion object {
        fun fromKey(key: String?) = entries.find { it.key == key }
    }
}

enum class FavoriteStatus(val key: String) {
    TO_WATCH("to_watch"),
    WATCHING("watching"),
    WATCHED("watched");

    companion object {
        fun fromKey(key: String?) = entries.find { it.key == key }
    }
}

/**
 * Filme ou série salvo na watchlist.
 *
 * Para adicionar, preencha só os dados que vêm do TMDb. [watchedAt], [addedAt] e [note] são
 * preenchidos pelo [FavoritesRepository] na leitura.
 */
data class Favorite(
    val tmdbId: Long,
    val mediaType: MediaType,
    val title: String,
    /** `poster_path` do TMDb, com a barra: "/abc.jpg". */
    val posterPath: String? = null,
    val year: Int? = null,
    val genre: String? = null,
    /** `vote_average` do TMDb, de 0 a 10. */
    val rating: Double? = null,
    val status: FavoriteStatus = FavoriteStatus.TO_WATCH,
    val watchedAt: Instant? = null,
    val addedAt: Instant? = null,
    /** Anotação privada. Só o dono consegue ler. */
    val note: String? = null,
) {
    val id: String get() = idOf(mediaType, tmdbId)

    companion object {
        fun idOf(mediaType: MediaType, tmdbId: Long) = "${mediaType.key}_$tmdbId"
    }
}
