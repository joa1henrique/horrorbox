# Backend Firebase e painel web

- **Firebase Auth**: login por e-mail e senha, usado pelo app e pelo painel.
- **Cloud Firestore**: perfis e watchlists, protegidos por [regras](firestore.rules).
- **Painel web** (`painel/`): tabela com os favoritos de todos os usuários e remoção, só para admin. Português e inglês.
- **Código Kotlin** (`app/src/main/java/com/horrorbox/data/`): o que o app Android chama.

Tudo cabe no plano gratuito (Spark) do Firebase.

## Testar no computador

```
cd firebase
npm install
npm run dev     # painel em http://localhost:5000, já com dados de exemplo
npm test        # testes das regras de segurança
```

## Como o projeto real foi configurado

**Já está feito**: o projeto é o `horroboxd` e o `google-services.json` está em `app/`. Para rodar o app não é preciso repetir nada. Os passos ficam aqui como referência.

No [Console do Firebase](https://console.firebase.google.com):

1. Crie o projeto.
2. **Authentication** → Método de login → ative **E-mail/senha**.
3. **Firestore Database** → Criar banco → modo de **produção**, região `southamerica-east1` (São Paulo).
4. Configurações do projeto → Seus apps → adicione um app **Web** (pode ignorar o código que ele mostra).
5. No mesmo lugar, adicione um app **Android** com o pacote `com.horrorbox`. Baixe o `google-services.json` e coloque em `app/`.

No terminal, dentro de `firebase/`:

```
npx firebase login
npm run deploy
```

O último comando publica as regras e o painel. Só funciona para quem tem acesso ao projeto no Console.

O painel fica em **https://horrorboxd.web.app**. O endereço antigo, `horroboxd.web.app`, só redireciona para ele. O ID do projeto continua `horroboxd`, porque não pode ser alterado.

## Usar no app Android

São duas classes: `AuthRepository` e `FavoritesRepository`. As telas não precisam falar direto com o Firebase.

| Tela | O que chamar |
|---|---|
| Login e cadastro (**ainda não existem no app**) | `auth.signIn(email, senha)`, `auth.signUp(nome, email, senha)`, `auth.sendPasswordReset(email)` |
| Decidir entre login e início | `auth.currentUser` (Flow, `null` = deslogado) |
| Detalhes: botão de favorito | `favorites.isFavorite(tipo, tmdbId)`, `favorites.add(...)`, `favorites.remove(id)` |
| Watchlist: lista e contadores | `favorites.favorites` (Flow em tempo real) |
| Watchlist: marcar como assistido | `favorites.setStatus(id, FavoriteStatus.WATCHED)` |
| Watchlist: anotação privada | `favorites.setNote(id, texto)` |
| Biometria falhou ou não existe | `auth.reauthenticate(senha)`; se não lançar erro, libere a lista |
| Idioma | `auth.setLanguage(AppLanguage.EN)` |

Exemplo de ViewModel para a tela de detalhes:

```kotlin
class DetailViewModel(private val tmdbId: Long) : ViewModel() {
    private val repository = FavoritesRepository()

    val isFavorite = repository.isFavorite(MediaType.MOVIE, tmdbId)
        .catch { emit(false) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), false)

    fun toggleFavorite(movie: TmdbMovie) = viewModelScope.launch {
        try {
            if (isFavorite.value) {
                repository.remove(Favorite.idOf(MediaType.MOVIE, tmdbId))
            } else {
                repository.add(
                    Favorite(
                        tmdbId = movie.id,
                        mediaType = MediaType.MOVIE,
                        title = movie.title,
                        posterPath = movie.posterPath,                       // "/abc.jpg", como vem do TMDb
                        year = movie.releaseDate.take(4).toIntOrNull(),
                        genre = movie.genres.firstOrNull()?.name,
                        rating = movie.voteAverage,
                    )
                )
            }
        } catch (e: FirebaseException) {
            // mostrar mensagem de erro
        }
    }
}
```

Cuidados:

- **Sempre trate erro.** As funções `suspend` lançam `FirebaseException` (senha errada, sem internet etc.).
- **Sem internet**, uma escrita aparece na hora no Flow, mas a função só retorna quando a conexão volta. Não prenda a tela num "carregando" esperando por ela.
- Adicionar, remover e anotar exigem usuário logado.
- Falta `<uses-permission android:name="android.permission.INTERNET" />` no manifesto do app? O Firebase já a inclui sozinho, mas vale declarar por causa do TMDb.

## Modelo de dados

```
users/{uid}                   displayName, email, language ("pt" | "en"), createdAt, updatedAt
users/{uid}/favorites/{id}    tmdbId, mediaType ("movie" | "tv"), title, posterPath, year, genre,
                              rating, status ("to_watch" | "watching" | "watched"),
                              watchedAt, addedAt, updatedAt
users/{uid}/notes/{id}        text, updatedAt
admins/{uid}                  email
```

`{id}` é `movie_694` ou `tv_72844`, então o mesmo título não entra duas vezes na lista.

| | Dono | Admin | Outros |
|---|---|---|---|
| Perfil | lê, cria, edita | lê | nada |
| Favoritos | lê, cria, edita, remove | lê, remove | nada |
| Anotações | lê, cria, edita, remove | só remove, **não lê** | nada |

A anotação fica separada do favorito porque as regras do Firestore liberam o documento inteiro ou nada. Junto, o admin conseguiria ler.
