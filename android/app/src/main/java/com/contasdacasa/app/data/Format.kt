package com.contasdacasa.app.data

import java.text.NumberFormat
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.time.format.TextStyle
import java.util.Locale

val BR: Locale = Locale("pt", "BR")
private val currency = NumberFormat.getCurrencyInstance(BR)
private val dayMonth = DateTimeFormatter.ofPattern("dd/MM", BR)

fun money(v: Double): String = currency.format(v)

fun LocalDate.ddMM(): String = format(dayMonth)

fun YearMonth.label(): String =
    month.getDisplayName(TextStyle.FULL, BR).replaceFirstChar { it.uppercase(BR) } + " de " + year

fun YearMonth.shortLabel(): String =
    month.getDisplayName(TextStyle.SHORT, BR).replace(".", "").replaceFirstChar { it.uppercase(BR) } + "/" + year

/** Aceita "1.234,56", "150,90", "150.90" e "150". */
fun parseMoney(text: String): Double? {
    val t = text.trim().replace("R$", "").replace(" ", "")
    if (t.isEmpty()) return null
    val normalized = if (t.contains(',')) t.replace(".", "").replace(',', '.') else t
    return normalized.toDoubleOrNull()
}

fun moneyInput(v: Double): String =
    if (v == 0.0) "" else String.format(BR, "%.2f", v)

fun dueText(daysLeft: Long): String = when {
    daysLeft < -1 -> "Venceu há ${-daysLeft} dias"
    daysLeft == -1L -> "Venceu ontem"
    daysLeft == 0L -> "Vence hoje"
    daysLeft == 1L -> "Vence amanhã"
    else -> "Vence em $daysLeft dias"
}
