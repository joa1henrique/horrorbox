package com.horrorbox.data

import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await

/** Idiomas aceitos pelo backend. */
enum class AppLanguage(val key: String) { PT("pt"), EN("en") }

/** Login e perfil. As funções `suspend` lançam FirebaseException quando falham. */
class AuthRepository(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance(),
) {
    /** Usuário logado, ou `null`. Emite de novo a cada login e logout. */
    val currentUser: Flow<FirebaseUser?> = auth.userFlow()

    suspend fun signUp(
        name: String,
        email: String,
        password: String,
        language: AppLanguage = AppLanguage.PT,
    ) {
        val user = auth.createUserWithEmailAndPassword(email.trim(), password).await().user!!
        createProfile(user, name, language)
    }

    suspend fun signIn(email: String, password: String) {
        val user = auth.signInWithEmailAndPassword(email.trim(), password).await().user!!
        // Se a internet caiu no meio do cadastro, a conta existe mas o perfil não.
        if (!profileOf(user.uid).get().await().exists()) createProfile(user, name = "", AppLanguage.PT)
    }

    fun signOut() = auth.signOut()

    suspend fun sendPasswordReset(email: String) {
        auth.sendPasswordResetEmail(email.trim()).await()
    }

    /** Confere a senha do usuário logado. É a alternativa para quando a biometria não funciona. */
    suspend fun reauthenticate(password: String) {
        val user = requireUser()
        user.reauthenticate(EmailAuthProvider.getCredential(user.email!!, password)).await()
    }

    suspend fun setLanguage(language: AppLanguage) {
        profileOf(requireUser().uid).update(
            "language", language.key,
            "updatedAt", FieldValue.serverTimestamp(),
        ).await()
    }

    private suspend fun createProfile(user: FirebaseUser, name: String, language: AppLanguage) {
        profileOf(user.uid).set(
            mapOf(
                "displayName" to name.trim().ifEmpty { user.email!!.substringBefore('@') }.take(80),
                "email" to user.email,
                "language" to language.key,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp(),
            )
        ).await()
    }

    private fun profileOf(uid: String) = db.collection("users").document(uid)

    private fun requireUser() = checkNotNull(auth.currentUser) { "Nenhum usuário logado" }
}

internal fun FirebaseAuth.userFlow(): Flow<FirebaseUser?> = callbackFlow {
    val listener = FirebaseAuth.AuthStateListener { trySend(it.currentUser) }
    addAuthStateListener(listener)
    awaitClose { removeAuthStateListener(listener) }
}
