package com.horrorbox.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.horrorbox.data.model.MovieDto
import com.horrorbox.data.repository.MovieRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed interface DetailUiState {
    object Loading : DetailUiState
    data class Success(val movie: MovieDto) : DetailUiState
    data class Error(val message: String) : DetailUiState
}

class DetailViewModel(
    private val movieId: Int,
    private val repository: MovieRepository = MovieRepository()
) : ViewModel() {

    private val _uiState = MutableStateFlow<DetailUiState>(DetailUiState.Loading)
    val uiState: StateFlow<DetailUiState> = _uiState.asStateFlow()

    private val _trailerKey = MutableStateFlow<String?>(null)
    val trailerKey: StateFlow<String?> = _trailerKey.asStateFlow()

    init {
        loadMovieDetails()
    }

    private fun loadMovieDetails() {
        viewModelScope.launch {
            _uiState.value = DetailUiState.Loading
            val result = repository.getMovieDetails(movieId)
            val trailer = repository.getMovieTrailerKey(movieId)
            _trailerKey.value = trailer

            result.onSuccess { movie ->
                _uiState.value = DetailUiState.Success(movie)
            }.onFailure { error ->
                _uiState.value = DetailUiState.Error(error.message ?: "Erro ao carregar detalhes")
            }
        }
    }
}
