package com.horrorbox.ui.viewmodel

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.horrorbox.data.model.MovieDto
import com.horrorbox.data.repository.MovieRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed interface HomeUiState {
    object Loading : HomeUiState
    data class Success(
        val movies: List<MovieDto>,
        val hasMore: Boolean = true,
        val unmaskedMovies: List<MovieDto> = emptyList()
    ) : HomeUiState
    data class Error(val message: String) : HomeUiState
}

class HomeViewModel(
    private val repository: MovieRepository = MovieRepository()
) : ViewModel() {

    private val _uiState = MutableStateFlow<HomeUiState>(HomeUiState.Loading)
    val uiState: StateFlow<HomeUiState> = _uiState.asStateFlow()

    private var currentPage = 1
    private val allMovies = mutableListOf<MovieDto>()
    private var isLoadingMore = false

    var searchQuery by mutableStateOf("")
        private set

    var selectedCategory by mutableStateOf("Todos")
        private set

    init {
        loadMovies()
    }

    fun updateSearchQuery(query: String) {
        searchQuery = query
        updateFilteredList()
    }

    fun updateCategory(category: String) {
        selectedCategory = category
        updateFilteredList()
    }

    fun loadMovies(page: Int = 1) {
        if (isLoadingMore) return
        viewModelScope.launch {
            if (page == 1) {
                _uiState.value = HomeUiState.Loading
            } else {
                isLoadingMore = true
            }

            val result = repository.fetchHorrorMovies(page = page)
            result.onSuccess { movies ->
                if (page == 1) {
                    allMovies.clear()
                }
                allMovies.addAll(movies)
                currentPage = page
                isLoadingMore = false
                updateFilteredList()
            }.onFailure { error ->
                isLoadingMore = false
                if (allMovies.isEmpty()) {
                    _uiState.value = HomeUiState.Error(error.message ?: "Erro ao carregar filmes")
                } else {
                    updateFilteredList()
                }
            }
        }
    }

    fun loadMore() {
        loadMovies(currentPage + 1)
    }

    private fun updateFilteredList() {
        val filtered = allMovies.filter { movie ->
            val matchesSearch = searchQuery.isBlank() || movie.title.contains(searchQuery, ignoreCase = true)
            val matchesCategory = when (selectedCategory) {
                "Todos" -> true
                "Psicológico" -> movie.overview.contains("psicológ", true) || movie.overview.contains("ment", true) || movie.title.contains("psicológ", true)
                "Slasher" -> movie.overview.contains("assassin", true) || movie.overview.contains("serial", true) || movie.overview.contains("slasher", true)
                "Sobrenatural" -> movie.overview.contains("sobrenatural", true) || movie.overview.contains("fantasm", true) || movie.overview.contains("espírito", true)
                "Folk Horror" -> movie.overview.contains("folk", true) || movie.overview.contains("ritual", true) || movie.overview.contains("seita", true)
                "Monstros" -> movie.overview.contains("monstr", true) || movie.overview.contains("criatur", true) || movie.overview.contains("zumbi", true)
                "Clássicos" -> (movie.releaseDate?.take(4)?.toInt() ?: 2020) < 2000
                else -> true
            }
            matchesSearch && matchesCategory
        }
        _uiState.value = HomeUiState.Success(
            movies = filtered,
            hasMore = currentPage < 10,
            unmaskedMovies = allMovies.toList()
        )
    }
}
