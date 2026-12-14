package com.horrorbox.data.repository

import com.horrorbox.BuildConfig
import com.horrorbox.data.model.MovieDto
import com.horrorbox.data.network.TmdbApiService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.Locale

class MovieRepository(
    private val apiService: TmdbApiService = TmdbApiService.create(),
    private val apiKey: String = BuildConfig.TMDB_API_KEY
) {

    private fun getCurrentLanguage(): String {
        val tag = Locale.getDefault().toLanguageTag()
        return if (tag.startsWith("pt")) "pt-BR" else "en-US"
    }

    suspend fun fetchHorrorMovies(page: Int = 1): Result<List<MovieDto>> {
        return withContext(Dispatchers.IO) {
            try {
                if (apiKey.isBlank() || apiKey == "DEMO_KEY") {
                    return@withContext Result.success(getFallbackMovies())
                }
                val response = apiService.getHorrorMovies(
                    apiKey = apiKey,
                    page = page,
                    language = getCurrentLanguage()
                )
                Result.success(response.results)
            } catch (e: Exception) {
                Result.success(getFallbackMovies())
            }
        }
    }

    suspend fun getMovieDetails(movieId: Int): Result<MovieDto> {
        return withContext(Dispatchers.IO) {
            try {
                if (apiKey.isBlank() || apiKey == "DEMO_KEY") {
                    val fallback = getFallbackMovies().firstOrNull { it.id == movieId } ?: getFallbackMovies().first()
                    return@withContext Result.success(fallback)
                }
                val movie = apiService.getMovieDetails(
                    movieId = movieId,
                    apiKey = apiKey,
                    language = getCurrentLanguage()
                )
                Result.success(movie)
            } catch (e: Exception) {
                val fallback = getFallbackMovies().firstOrNull { it.id == movieId } ?: getFallbackMovies().first()
                Result.success(fallback)
            }
        }
    }

    suspend fun getMovieTrailerKey(movieId: Int): String? {
        return withContext(Dispatchers.IO) {
            try {
                if (apiKey.isBlank() || apiKey == "DEMO_KEY") {
                    return@withContext null
                }
                val response = apiService.getMovieVideos(
                    movieId = movieId,
                    apiKey = apiKey,
                    language = getCurrentLanguage()
                )
                val trailer = response.results.firstOrNull { it.site.equals("YouTube", true) && it.type.equals("Trailer", true) }
                    ?: response.results.firstOrNull { it.site.equals("YouTube", true) }
                trailer?.key
            } catch (e: Exception) {
                null
            }
        }
    }

    private fun getFallbackMovies(): List<MovieDto> {
        return listOf(
            MovieDto(
                id = 694,
                title = "O Iluminado",
                overview = "Stanley Kubrick clássico...",
                posterPath = null,
                backdropPath = null,
                releaseDate = "1980",
                voteAverage = 8.4,
                voteCount = 15000
            ),
            MovieDto(
                id = 493922,
                title = "Hereditário",
                overview = "Ari Aster terror moderno...",
                posterPath = null,
                backdropPath = null,
                releaseDate = "2018",
                voteAverage = 7.3,
                voteCount = 12000
            ),
            MovieDto(
                id = 934433,
                title = "Pânico VI",
                overview = "Ghostface em Nova York...",
                posterPath = null,
                backdropPath = null,
                releaseDate = "2023",
                voteAverage = 6.6,
                voteCount = 5000
            )
        )
    }
}
