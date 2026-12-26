package com.contasdacasa.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.contasdacasa.app.data.Bill
import com.contasdacasa.app.data.CATEGORIES
import com.contasdacasa.app.data.Repository
import com.contasdacasa.app.data.Settings
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.material.icons.filled.ContentCopy
import com.contasdacasa.app.data.moneyInput
import com.contasdacasa.app.data.parseMoney
import com.contasdacasa.app.data.shortLabel
import com.contasdacasa.app.notify.ReminderScheduler
import java.time.YearMonth
import java.util.UUID

private enum class Repeat(val label: String) { MONTHLY("Todo mês"), INSTALLMENTS("Parcelada"), ONCE("Uma vez") }

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun BillEditScreen(billId: String?, defaultMonth: YearMonth, onDone: () -> Unit) {
    val context = LocalContext.current
    val data by Repository.data.collectAsStateWithLifecycle()
    val existing = remember(billId) { data.bills.firstOrNull { it.id == billId } }
    val prefs by Settings.prefs.collectAsStateWithLifecycle()
    val owners = remember { data.owners(listOf(prefs.myName) + prefs.people) }

    var name by remember { mutableStateOf(existing?.name ?: "") }
    var amount by remember { mutableStateOf(existing?.let { moneyInput(it.amount) } ?: "") }
    var day by remember { mutableStateOf(existing?.dueDay?.toString() ?: "") }
    var owner by remember { mutableStateOf(existing?.owner ?: owners.first()) }
    var customOwner by remember { mutableStateOf("") }
    var notes by remember { mutableStateOf(existing?.notes ?: "") }
    var category by remember { mutableStateOf(existing?.category ?: CATEGORIES.first()) }
    var repeat by remember {
        mutableStateOf(
            when (existing?.installments) {
                null -> Repeat.MONTHLY
                1 -> Repeat.ONCE
                else -> Repeat.INSTALLMENTS
            }
        )
    }
    var installments by remember { mutableStateOf(existing?.installments?.takeIf { it > 1 }?.toString() ?: "") }
    var start by remember { mutableStateOf(existing?.startMonth ?: defaultMonth) }
    var showErrors by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }

    val amountValue = if (amount.isBlank()) 0.0 else parseMoney(amount)
    val dayValue = day.toIntOrNull()?.takeIf { it in 1..31 }
    val instValue = installments.toIntOrNull()?.takeIf { it in 2..360 }
    val finalOwner = customOwner.trim().ifEmpty { owner }
    val nameOk = name.isNotBlank()
    val valid = nameOk && amountValue != null && dayValue != null &&
        (repeat != Repeat.INSTALLMENTS || instValue != null)

    fun save() {
        if (!valid) { showErrors = true; return }
        Repository.upsertBill(
            Bill(
                id = existing?.id ?: UUID.randomUUID().toString(),
                name = name.trim(),
                amount = amountValue!!,
                dueDay = dayValue!!,
                owner = finalOwner,
                category = category,
                startMonth = start,
                notes = notes.trim(),
                installments = when (repeat) {
                    Repeat.MONTHLY -> null
                    Repeat.ONCE -> 1
                    Repeat.INSTALLMENTS -> instValue
                },
                createdAt = existing?.createdAt ?: System.currentTimeMillis(),
            )
        )
        ReminderScheduler.checkNow(context)
        onDone()
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(if (existing == null) "Nova conta" else "Editar conta") },
                navigationIcon = {
                    IconButton(onClick = onDone) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Voltar") }
                },
                actions = {
                    if (existing != null) {
                        IconButton(onClick = { confirmDelete = true }) { Icon(Icons.Default.Delete, "Excluir") }
                    }
                },
                colors = greenBarColors(),
            )
        },
    ) { pad ->
        Column(
            Modifier.padding(pad).imePadding().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            OutlinedTextField(
                value = name, onValueChange = { name = it },
                label = { Text("Nome da conta (ex: Luz, Nubank, Aluguel)") },
                singleLine = true, modifier = Modifier.fillMaxWidth(),
                isError = showErrors && !nameOk,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = amount, onValueChange = { amount = it },
                    label = { Text("Valor (R$)") },
                    placeholder = { Text("0,00") },
                    supportingText = { Text("Pode deixar vazio se varia") },
                    singleLine = true, modifier = Modifier.weight(1f),
                    isError = amountValue == null,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                )
                OutlinedTextField(
                    value = day, onValueChange = { v -> day = v.filter { it.isDigit() }.take(2) },
                    label = { Text("Dia do vencimento") },
                    supportingText = { Text("1 a 31") },
                    singleLine = true, modifier = Modifier.weight(1f),
                    isError = (showErrors || day.isNotEmpty()) && dayValue == null,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                )
            }

            SectionTitle("De quem é a conta?")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                owners.forEach { o ->
                    FilterChip(
                        selected = customOwner.isBlank() && owner == o,
                        onClick = { owner = o; customOwner = "" },
                        label = { Text(o) },
                    )
                }
            }
            OutlinedTextField(
                value = customOwner, onValueChange = { customOwner = it },
                label = { Text("Ou digite outro nome") },
                singleLine = true, modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
            )

            SectionTitle("Categoria")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CATEGORIES.forEach { c ->
                    FilterChip(selected = category == c, onClick = { category = c }, label = { Text(c) })
                }
            }

            SectionTitle("Repetição")
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                Repeat.entries.forEachIndexed { i, r ->
                    SegmentedButton(
                        selected = repeat == r,
                        onClick = { repeat = r },
                        shape = SegmentedButtonDefaults.itemShape(i, Repeat.entries.size),
                    ) { Text(r.label) }
                }
            }
            if (repeat == Repeat.INSTALLMENTS) {
                OutlinedTextField(
                    value = installments, onValueChange = { v -> installments = v.filter { it.isDigit() }.take(3) },
                    label = { Text("Número de parcelas") },
                    singleLine = true, modifier = Modifier.fillMaxWidth(),
                    isError = (showErrors || installments.isNotEmpty()) && instValue == null,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                )
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    when (repeat) {
                        Repeat.MONTHLY -> "A partir de:"
                        Repeat.INSTALLMENTS -> "1ª parcela em:"
                        Repeat.ONCE -> "Mês:"
                    },
                    modifier = Modifier.weight(1f),
                )
                IconButton(onClick = { start = start.minusMonths(1) }) {
                    Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, "Mês anterior")
                }
                Text(start.shortLabel(), fontWeight = FontWeight.SemiBold)
                IconButton(onClick = { start = start.plusMonths(1) }) {
                    Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, "Próximo mês")
                }
            }

            SectionTitle("Código de barras, PIX ou observação (opcional)")
            OutlinedTextField(
                value = notes, onValueChange = { notes = it },
                placeholder = { Text("Cole aqui o código para pagar depois") },
                modifier = Modifier.fillMaxWidth(),
                minLines = 2, maxLines = 5,
                trailingIcon = {
                    if (notes.isNotBlank()) IconButton(onClick = { copyToClipboard(context, notes, "Código") }) {
                        Icon(Icons.Default.ContentCopy, "Copiar")
                    }
                },
            )

            Text(
                "🔔 Você recebe um aviso ${prefs.daysBefore} dia${if (prefs.daysBefore > 1) "s" else ""} antes do vencimento " +
                    "perguntando se a conta já foi paga (dá para mudar em Ajustes).",
                style = MaterialTheme.typography.bodySmall, color = Gray,
            )

            if (showErrors && !valid) {
                Text("Preencha o nome e o dia do vencimento corretamente.", color = Red)
            }
            Button(
                onClick = ::save,
                modifier = Modifier.fillMaxWidth().height(52.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Green, contentColor = LocalAppColors.current.onBrand),
            ) { Text("Salvar", fontWeight = FontWeight.Bold) }
            Spacer(Modifier.height(24.dp))
        }
    }

    if (confirmDelete && existing != null) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text("Excluir conta?") },
            text = { Text("\"${existing.name}\" e todo o histórico de pagamentos dela serão apagados.") },
            confirmButton = {
                TextButton(onClick = {
                    Repository.deleteBill(existing.id)
                    confirmDelete = false
                    onDone()
                }) { Text("Excluir", color = Red) }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Cancelar") } },
        )
    }
}

@Composable
private fun SectionTitle(text: String) {
    Text(text, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
}
