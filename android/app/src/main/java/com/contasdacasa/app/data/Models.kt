package com.contasdacasa.app.data

import java.time.LocalDate
import java.time.YearMonth
import java.time.temporal.ChronoUnit
import kotlin.math.min

/**
 * Uma conta cadastrada.
 * installments = null  -> repete todo mês
 * installments = 1     -> só uma vez (no mês startMonth)
 * installments = N > 1 -> parcelada em N meses a partir de startMonth
 */
data class Bill(
    val id: String,
    val name: String,
    val amount: Double,
    val dueDay: Int,
    val owner: String,
    val category: String,
    val startMonth: YearMonth,
    val installments: Int?,
    val notes: String = "",
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis(),
    val deleted: Boolean = false,
) {
    fun occursIn(month: YearMonth): Boolean {
        if (deleted || month.isBefore(startMonth)) return false
        val n = installments ?: return true
        return ChronoUnit.MONTHS.between(startMonth, month) < n
    }

    fun installmentLabel(month: YearMonth): String? {
        val n = installments ?: return null
        if (n <= 1) return null
        return "${ChronoUnit.MONTHS.between(startMonth, month) + 1}/$n"
    }

    fun dueDate(month: YearMonth): LocalDate =
        month.atDay(min(dueDay, month.lengthOfMonth()))
}

data class Payment(
    val billId: String,
    val month: YearMonth,
    val amount: Double,
    val paidAt: Long,
    val paidBy: String = "",
    val updatedAt: Long = System.currentTimeMillis(),
    val deleted: Boolean = false,
) {
    val id: String get() = paymentId(billId, month)
}

fun paymentId(billId: String, month: YearMonth) = "$billId|$month"

data class AppData(
    val bills: List<Bill> = emptyList(),
    val payments: List<Payment> = emptyList(),
) {
    val activeBills: List<Bill> get() = bills.filterNot { it.deleted }

    fun payment(billId: String, month: YearMonth): Payment? =
        payments.firstOrNull { it.billId == billId && it.month == month && !it.deleted }

    fun entriesFor(month: YearMonth): List<MonthEntry> =
        bills.filter { it.occursIn(month) }
            .map { MonthEntry(it, month, it.dueDate(month), payment(it.id, month)) }
            .sortedWith(compareBy<MonthEntry>({ it.paid }, { it.due }, { it.bill.name.lowercase() }))

    fun owners(people: List<String> = emptyList()): List<String> =
        (DEFAULT_OWNERS + people + activeBills.map { it.owner }).map { it.trim() }.filter { it.isNotBlank() }.distinct()
}

/** Uma conta dentro de um mês específico. */
data class MonthEntry(
    val bill: Bill,
    val month: YearMonth,
    val due: LocalDate,
    val payment: Payment?,
) {
    val paid: Boolean get() = payment != null
    val amount: Double get() = payment?.amount ?: bill.amount
    fun daysLeft(today: LocalDate = LocalDate.now()): Long = ChronoUnit.DAYS.between(today, due)
}

val DEFAULT_OWNERS = listOf("Casa")

val CATEGORIES = listOf(
    "Moradia", "Energia", "Água", "Gás", "Internet", "Telefone",
    "Cartão de crédito", "Mercado", "Saúde", "Educação", "Transporte",
    "Seguro", "Assinaturas", "Empréstimo", "Lazer", "Outros",
)
