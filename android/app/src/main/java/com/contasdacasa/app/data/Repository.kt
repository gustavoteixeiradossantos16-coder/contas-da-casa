package com.contasdacasa.app.data

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.time.YearMonth

/**
 * Guarda tudo num arquivo JSON no armazenamento interno do app.
 * Exclusões viram "lápides" (deleted = true) para a sincronização saber que algo foi apagado.
 * "dirty" lista o que mudou aqui e ainda não foi enviado para o servidor.
 */
object Repository {
    private lateinit var file: File
    private var initialized = false
    private val _data = MutableStateFlow(AppData())
    val data: StateFlow<AppData> = _data
    private val dirty = mutableSetOf<String>()

    /** Chamado a cada alteração feita neste celular (usado para disparar a sincronização). */
    var onLocalChange: (() -> Unit)? = null

    @Synchronized
    fun init(context: Context) {
        if (initialized) return
        file = File(context.applicationContext.filesDir, "dados.json")
        _data.value = load()
        initialized = true
    }

    /** Só para testes: troca o arquivo (simula outro celular). */
    @Synchronized
    internal fun initForTest(f: File) {
        file = f
        dirty.clear()
        _data.value = load()
        initialized = true
    }

    private var clock = 0L
    /** Relógio que nunca anda para trás nem repete (duas mudanças no mesmo ms). */
    @Synchronized
    private fun now(): Long {
        clock = maxOf(System.currentTimeMillis(), clock + 1)
        return clock
    }

    fun upsertBill(bill: Bill) = localUpdate { d ->
        val b = bill.copy(updatedAt = now())
        dirty += "bill:${b.id}"
        d.copy(bills = d.bills.filterNot { it.id == b.id } + b)
    }

    fun deleteBill(id: String) = localUpdate { d ->
        val t = now()
        dirty += "bill:$id"
        d.copy(
            bills = d.bills.map { if (it.id == id) it.copy(deleted = true, updatedAt = t) else it },
            payments = d.payments.map {
                if (it.billId == id && !it.deleted) {
                    dirty += "payment:${it.id}"; it.copy(deleted = true, updatedAt = t)
                } else it
            },
        )
    }

    fun markPaid(billId: String, month: YearMonth, amount: Double) = localUpdate { d ->
        val t = now()
        val p = Payment(billId, month, amount, t, Settings.value.myName, t)
        dirty += "payment:${p.id}"
        d.copy(payments = d.payments.filterNot { it.id == p.id } + p)
    }

    fun unmarkPaid(billId: String, month: YearMonth) = localUpdate { d ->
        val id = paymentId(billId, month)
        dirty += "payment:$id"
        d.copy(payments = d.payments.map { if (it.id == id) it.copy(deleted = true, updatedAt = now()) else it })
    }

    private fun localUpdate(change: (AppData) -> AppData) {
        synchronized(this) {
            val next = change(_data.value)
            save(next)
            _data.value = next
        }
        onLocalChange?.invoke()
    }

    // ---------- Sincronização ----------

    data class PendingRecord(val kind: String, val id: String, val updatedAt: Long, val json: JSONObject)

    /** Tudo que mudou aqui e precisa subir para o servidor. */
    @Synchronized
    fun pendingRecords(): List<PendingRecord> {
        val d = _data.value
        return dirty.mapNotNull { key ->
            val (kind, id) = key.split(":", limit = 2).let { it[0] to it[1] }
            when (kind) {
                "bill" -> d.bills.firstOrNull { it.id == id }?.let { PendingRecord(kind, id, it.updatedAt, billToJson(it)) }
                "payment" -> d.payments.firstOrNull { it.id == id }?.let { PendingRecord(kind, id, it.updatedAt, paymentToJson(it)) }
                else -> null
            }
        }
    }

    /** Depois do envio: tira da lista o que não mudou de novo enquanto enviava. */
    @Synchronized
    fun markPushed(sent: List<PendingRecord>) {
        val d = _data.value
        for (r in sent) {
            val current = when (r.kind) {
                "bill" -> d.bills.firstOrNull { it.id == r.id }?.updatedAt
                else -> d.payments.firstOrNull { it.id == r.id }?.updatedAt
            }
            if (current == null || current == r.updatedAt) dirty.remove("${r.kind}:${r.id}")
        }
        save(d)
    }

    /** Marca tudo para envio (ao entrar numa casa nova). */
    @Synchronized
    fun markAllDirty() {
        val d = _data.value
        d.bills.forEach { dirty += "bill:${it.id}" }
        d.payments.forEach { dirty += "payment:${it.id}" }
        save(d)
    }

    /**
     * Junta o que veio do servidor. Vence a alteração mais recente.
     * Retorna os pagamentos novos feitos no outro celular (para avisar).
     */
    @Synchronized
    fun mergeRemote(records: List<Pair<String, JSONObject>>): List<Payment> {
        var bills = _data.value.bills.associateBy { it.id }.toMutableMap()
        val payments = _data.value.payments.associateBy { it.id }.toMutableMap()
        val newPayments = mutableListOf<Payment>()
        for ((kind, json) in records) {
            when (kind) {
                "bill" -> {
                    val b = billFromJson(json)
                    val local = bills[b.id]
                    if (local == null || b.updatedAt > local.updatedAt) {
                        bills[b.id] = b
                        dirty.remove("bill:${b.id}")
                    }
                }
                "payment" -> {
                    val p = paymentFromJson(json)
                    val local = payments[p.id]
                    if (local == null || p.updatedAt > local.updatedAt) {
                        if (!p.deleted && (local == null || local.deleted)) newPayments += p
                        payments[p.id] = p
                        dirty.remove("payment:${p.id}")
                    }
                }
            }
        }
        val next = AppData(bills.values.toList(), payments.values.toList())
        save(next)
        _data.value = next
        return newPayments
    }

    // ---------- Arquivo ----------

    private fun load(): AppData {
        if (!file.exists()) return AppData()
        return try {
            val root = JSONObject(file.readText())
            val bills = root.optJSONArray("bills") ?: JSONArray()
            val payments = root.optJSONArray("payments") ?: JSONArray()
            val d = AppData(
                bills = (0 until bills.length()).map { billFromJson(bills.getJSONObject(it)) },
                payments = (0 until payments.length()).map { paymentFromJson(payments.getJSONObject(it)) },
            )
            val dirtyArr = root.optJSONArray("dirty")
            if (dirtyArr == null) {
                // Arquivo da versão 1.0: tudo precisa ser enviado.
                d.bills.forEach { dirty += "bill:${it.id}" }
                d.payments.forEach { dirty += "payment:${it.id}" }
            } else {
                for (i in 0 until dirtyArr.length()) dirty += dirtyArr.getString(i)
            }
            d
        } catch (e: Exception) {
            file.copyTo(File(file.parentFile, "dados-corrompido-${System.currentTimeMillis()}.json"), overwrite = true)
            AppData()
        }
    }

    private fun save(d: AppData) {
        val root = JSONObject()
        root.put("version", 2)
        root.put("bills", JSONArray().apply { d.bills.forEach { put(billToJson(it)) } })
        root.put("payments", JSONArray().apply { d.payments.forEach { put(paymentToJson(it)) } })
        root.put("dirty", JSONArray().apply { dirty.forEach { put(it) } })
        val text = root.toString()
        val tmp = File(file.parentFile, "dados.json.tmp")
        tmp.writeText(text)
        if (!tmp.renameTo(file)) {
            file.writeText(text)
            tmp.delete()
        }
    }

    /** JSON completo dos dados (para backup). */
    fun exportJson(): String {
        val d = _data.value
        return JSONObject().apply {
            put("app", "Contas da Casa")
            put("version", 2)
            put("bills", JSONArray().apply { d.bills.filterNot { it.deleted }.forEach { put(billToJson(it)) } })
            put("payments", JSONArray().apply { d.payments.filterNot { it.deleted }.forEach { put(paymentToJson(it)) } })
        }.toString(2)
    }
}

fun billToJson(b: Bill) = JSONObject().apply {
    put("id", b.id)
    put("name", b.name)
    put("amount", b.amount)
    put("dueDay", b.dueDay)
    put("owner", b.owner)
    put("category", b.category)
    put("startMonth", b.startMonth.toString())
    put("installments", b.installments ?: JSONObject.NULL)
    put("notes", b.notes)
    put("createdAt", b.createdAt)
    put("updatedAt", b.updatedAt)
    put("deleted", b.deleted)
}

fun billFromJson(o: JSONObject): Bill {
    val created = o.optLong("createdAt", 0L)
    return Bill(
        id = o.getString("id"),
        name = o.optString("name", "Conta"),
        amount = o.optDouble("amount", 0.0).takeUnless { it.isNaN() } ?: 0.0,
        dueDay = o.optInt("dueDay", 1),
        owner = o.optString("owner", "Casa"),
        category = o.optString("category", "Outros"),
        startMonth = YearMonth.parse(o.getString("startMonth")),
        installments = if (o.isNull("installments") || !o.has("installments")) null else o.getInt("installments"),
        notes = o.optString("notes", ""),
        createdAt = created,
        updatedAt = o.optLong("updatedAt", created),
        deleted = o.optBoolean("deleted", false),
    )
}

fun paymentToJson(p: Payment) = JSONObject().apply {
    put("id", p.id)
    put("billId", p.billId)
    put("month", p.month.toString())
    put("amount", p.amount)
    put("paidAt", p.paidAt)
    put("paidBy", p.paidBy)
    put("updatedAt", p.updatedAt)
    put("deleted", p.deleted)
}

fun paymentFromJson(o: JSONObject): Payment {
    val paidAt = o.optLong("paidAt", 0L)
    return Payment(
        billId = o.getString("billId"),
        month = YearMonth.parse(o.getString("month")),
        amount = o.optDouble("amount", 0.0).takeUnless { it.isNaN() } ?: 0.0,
        paidAt = paidAt,
        paidBy = o.optString("paidBy", ""),
        updatedAt = o.optLong("updatedAt", paidAt),
        deleted = o.optBoolean("deleted", false),
    )
}
