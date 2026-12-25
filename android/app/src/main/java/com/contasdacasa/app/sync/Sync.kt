package com.contasdacasa.app.sync

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import com.contasdacasa.app.data.Repository
import com.contasdacasa.app.data.Settings
import com.contasdacasa.app.notify.Notifier
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.util.concurrent.TimeUnit

private const val SUPABASE_URL = "https://xsmiqetqhzpvikhwbwyl.supabase.co"
private const val SUPABASE_KEY = "sb_publishable_QboNr0cD9qE8xE2_ooUQYg_8koE2OCF"

class SyncException(message: String) : Exception(message)

data class SyncStatus(
    val running: Boolean = false,
    val lastSuccess: Long = 0L,
    val error: String? = null,
)

object SyncManager {
    private val _status = MutableStateFlow(SyncStatus())
    val status: StateFlow<SyncStatus> = _status

    private const val ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"

    fun newCode(): String {
        val rnd = SecureRandom()
        val raw = (1..12).map { ALPHABET[rnd.nextInt(ALPHABET.length)] }.joinToString("")
        return raw.chunked(4).joinToString("-")
    }

    fun normalizeCode(code: String): String {
        val raw = code.uppercase().filter { it.isLetterOrDigit() }
        return raw.chunked(4).joinToString("-")
    }

    private fun rpc(function: String, body: JSONObject): String {
        val conn = (URL("$SUPABASE_URL/rest/v1/rpc/$function").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15000
            readTimeout = 30000
            doOutput = true
            setRequestProperty("apikey", SUPABASE_KEY)
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Accept", "application/json")
        }
        try {
            conn.outputStream.use { it.write(body.toString().toByteArray()) }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()?.use { it.readText() } ?: ""
            if (code !in 200..299) {
                val msg = runCatching { JSONObject(text).optString("message") }.getOrDefault(text)
                throw SyncException(
                    when {
                        msg.contains("casa_nao_encontrada") -> "Código da casa não encontrado. Confira se digitou certo."
                        msg.contains("codigo_curto") -> "Código inválido."
                        else -> "Erro no servidor ($code)."
                    }
                )
            }
            return text
        } catch (e: IOException) {
            throw SyncException("Sem conexão com a internet.")
        } finally {
            conn.disconnect()
        }
    }

    /** Cria uma casa nova com um código novo e já envia os dados deste celular. */
    fun createHousehold(context: Context): String {
        val code = newCode()
        rpc("create_household", JSONObject().put("p_code", code))
        joinConfirmed(context, code)
        return code
    }

    /** Entra numa casa existente (o código é conferido no servidor). */
    fun joinHousehold(context: Context, code: String) {
        val c = normalizeCode(code)
        if (c.filter { it.isLetterOrDigit() }.length != 12) throw SyncException("O código tem 12 letras/números.")
        rpc("sync", JSONObject().put("p_code", c).put("p_since", Long.MAX_VALUE).put("p_records", JSONArray()))
        joinConfirmed(context, c)
    }

    private fun joinConfirmed(context: Context, code: String) {
        Settings.syncCursor = 0L
        Repository.markAllDirty()
        Settings.update { it.copy(householdCode = code) }
        syncNow(context)
    }

    fun leaveHousehold() {
        Settings.update { it.copy(householdCode = null) }
        Settings.syncCursor = 0L
        _status.value = SyncStatus()
    }

    /** Envia o que mudou aqui e baixa o que mudou no outro celular. */
    @Synchronized
    fun syncNow(context: Context): Boolean {
        Settings.init(context)
        Repository.init(context)
        val code = Settings.value.householdCode ?: return false
        _status.value = _status.value.copy(running = true)
        return try {
            val pending = Repository.pendingRecords()
            val records = JSONArray()
            pending.forEach { records.put(JSONObject().put("kind", it.kind).put("data", it.json)) }
            val response = JSONObject(
                rpc(
                    "sync",
                    JSONObject().put("p_code", code).put("p_since", Settings.syncCursor).put("p_records", records)
                )
            )
            Repository.markPushed(pending)
            val arr = response.optJSONArray("records") ?: JSONArray()
            val incoming = (0 until arr.length()).map {
                val o = arr.getJSONObject(it)
                o.getString("kind") to o.getJSONObject("data")
            }
            val newPayments = Repository.mergeRemote(incoming)
            Settings.syncCursor = response.optLong("cursor", Settings.syncCursor)

            // Avisa pagamentos feitos no outro celular (das últimas 48h).
            val me = Settings.value.myName
            val recent = System.currentTimeMillis() - TimeUnit.HOURS.toMillis(48)
            val bills = Repository.data.value.bills.associateBy { it.id }
            newPayments.filter { it.paidBy.isNotBlank() && it.paidBy != me && it.paidAt > recent }
                .forEach { p -> bills[p.billId]?.let { Notifier.notifyPartnerPaid(context, it, p) } }
            newPayments.forEach { Notifier.cancelDue(context, it.billId, it.month.toString()) }

            _status.value = SyncStatus(running = false, lastSuccess = System.currentTimeMillis())
            true
        } catch (e: Exception) {
            _status.value = _status.value.copy(running = false, error = e.message ?: "Erro ao sincronizar.")
            false
        }
    }
}

class SyncWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result =
        if (SyncManager.syncNow(applicationContext) || Settings.value.householdCode == null) Result.success()
        else Result.retry()
}

object SyncScheduler {
    private val network = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    /** Sincroniza logo depois de uma alteração (espera 2s para juntar várias). */
    fun syncSoon(context: Context) {
        if (Settings.value.householdCode == null) return
        val req = OneTimeWorkRequestBuilder<SyncWorker>()
            .setConstraints(network)
            .setInitialDelay(2, TimeUnit.SECONDS)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork("sync_agora", ExistingWorkPolicy.REPLACE, req)
    }

    /** Sincroniza sozinho a cada 30 minutos, quando tiver internet. */
    fun schedulePeriodic(context: Context) {
        val req = PeriodicWorkRequestBuilder<SyncWorker>(30, TimeUnit.MINUTES).setConstraints(network).build()
        WorkManager.getInstance(context)
            .enqueueUniquePeriodicWork("sync_periodico", ExistingPeriodicWorkPolicy.KEEP, req)
    }
}
