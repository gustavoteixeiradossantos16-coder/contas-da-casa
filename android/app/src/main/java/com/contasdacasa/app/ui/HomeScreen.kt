package com.contasdacasa.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.contasdacasa.app.data.MonthEntry
import com.contasdacasa.app.data.Repository
import com.contasdacasa.app.data.ddMM
import com.contasdacasa.app.data.dueText
import com.contasdacasa.app.data.label
import com.contasdacasa.app.data.money
import com.contasdacasa.app.data.moneyInput
import com.contasdacasa.app.data.parseMoney
import com.contasdacasa.app.data.Settings
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.ui.platform.LocalContext
import java.time.LocalDate
import java.time.YearMonth

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class, ExperimentalFoundationApi::class)
@Composable
fun HomeScreen(
    month: YearMonth,
    onMonthChange: (YearMonth) -> Unit,
    onAdd: () -> Unit,
    onEdit: (String) -> Unit,
) {
    val data by Repository.data.collectAsStateWithLifecycle()
    val prefs by Settings.prefs.collectAsStateWithLifecycle()
    val daysBefore = prefs.daysBefore.toLong()
    var ownerFilter by remember { mutableStateOf<String?>(null) }
    var payDialog by remember { mutableStateOf<MonthEntry?>(null) }
    val today = LocalDate.now()

    val all = remember(data, month) { data.entriesFor(month) }
    val owners = remember(all) { all.map { it.bill.owner }.distinct().sorted() }
    if (ownerFilter != null && ownerFilter !in owners) ownerFilter = null
    val entries = if (ownerFilter == null) all else all.filter { it.bill.owner == ownerFilter }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Contas da Casa", fontWeight = FontWeight.Bold) },
                actions = { SyncIndicator() },
                colors = greenBarColors(),
            )
        },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = onAdd,
                icon = { Icon(Icons.Default.Add, null) },
                text = { Text("Nova conta") },
                containerColor = Green,
                contentColor = Color.White,
            )
        },
        contentWindowInsets = NoInsets,
    ) { pad ->
        LazyColumn(
            modifier = Modifier.padding(pad),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item { MonthSelector(month, onMonthChange) }
            item { SummaryCard(entries, today, ownerFilter, daysBefore) }
            if (owners.size > 1) {
                item {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(selected = ownerFilter == null, onClick = { ownerFilter = null }, label = { Text("Todos") })
                        owners.forEach { o ->
                            FilterChip(selected = ownerFilter == o, onClick = { ownerFilter = o }, label = { Text(o) })
                        }
                    }
                }
            }
            if (entries.isEmpty()) {
                item {
                    Text(
                        "Nenhuma conta neste mês.\nToque em \"Nova conta\" para cadastrar.",
                        modifier = Modifier.fillMaxWidth().padding(vertical = 40.dp),
                        textAlign = TextAlign.Center,
                        color = Gray,
                    )
                }
            }
            items(entries, key = { it.bill.id }) { e ->
                BillRow(
                    entry = e,
                    today = today,
                    daysBefore = daysBefore,
                    onClick = { onEdit(e.bill.id) },
                    onToggle = {
                        if (e.paid) Repository.unmarkPaid(e.bill.id, e.month) else payDialog = e
                    },
                    modifier = Modifier.animateItem(),
                )
            }
        }
    }

    payDialog?.let { e ->
        PayDialog(
            entry = e,
            onDismiss = { payDialog = null },
            onConfirm = { amount ->
                Repository.markPaid(e.bill.id, e.month, amount)
                payDialog = null
            },
        )
    }
}

@Composable
private fun SummaryCard(entries: List<MonthEntry>, today: LocalDate, owner: String?, daysBefore: Long) {
    val total = entries.sumOf { it.amount }
    val paid = entries.filter { it.paid }
    val open = entries.filterNot { it.paid }
    val paidValue = paid.sumOf { it.amount }
    val openValue = open.sumOf { it.amount }
    val overdue = open.count { it.daysLeft(today) < 0 }
    val soon = open.count { it.daysLeft(today) in 0..daysBefore }
    val fraction = if (entries.isEmpty()) 0f else paid.size.toFloat() / entries.size

    Card(
        colors = CardDefaults.cardColors(containerColor = GreenDark),
        shape = RoundedCornerShape(20.dp),
    ) {
        Column(Modifier.padding(20.dp)) {
            Text(
                if (owner == null) "Falta pagar" else "Falta pagar · $owner",
                color = Color.White.copy(alpha = 0.8f),
            )
            Text(money(openValue), color = Color.White, fontSize = 32.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(12.dp))
            LinearProgressIndicator(
                progress = { fraction },
                modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(4.dp)),
                color = Color(0xFF81C784),
                trackColor = Color.White.copy(alpha = 0.2f),
                drawStopIndicator = {},
            )
            Spacer(Modifier.height(8.dp))
            Text(
                "${paid.size} de ${entries.size} contas pagas",
                color = Color.White, fontWeight = FontWeight.SemiBold,
            )
            Spacer(Modifier.height(12.dp))
            Row(Modifier.fillMaxWidth()) {
                SummaryItem("Pago", money(paidValue), Modifier.weight(1f))
                SummaryItem("Total do mês", money(total), Modifier.weight(1f))
            }
            if (overdue > 0 || soon > 0) {
                Spacer(Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (overdue > 0) Badge("$overdue vencida${if (overdue > 1) "s" else ""}", Red)
                    if (soon > 0) Badge("$soon vence${if (soon > 1) "m" else ""} em breve", Orange)
                }
            }
        }
    }
}

@Composable
private fun SummaryItem(title: String, value: String, modifier: Modifier) {
    Column(modifier) {
        Text(title, color = Color.White.copy(alpha = 0.7f), fontSize = 13.sp)
        Text(value, color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
    }
}

@Composable
private fun Badge(text: String, color: Color) {
    Text(
        text,
        color = Color.White,
        fontSize = 13.sp,
        fontWeight = FontWeight.SemiBold,
        modifier = Modifier.clip(RoundedCornerShape(50)).background(color).padding(horizontal = 10.dp, vertical = 4.dp),
    )
}

@Composable
private fun BillRow(
    entry: MonthEntry,
    today: LocalDate,
    daysBefore: Long,
    onClick: () -> Unit,
    onToggle: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val days = entry.daysLeft(today)
    val (statusText, statusColor, statusBg) = when {
        entry.paid -> Triple("Paga", Green, GreenLight)
        days < 0 -> Triple(dueText(days), Red, RedLight)
        days <= daysBefore -> Triple(dueText(days), Orange, OrangeLight)
        else -> Triple(dueText(days), Gray, MaterialTheme.colorScheme.surfaceVariant)
    }
    Card(
        onClick = onClick,
        modifier = modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = if (!entry.paid && days < 0) BorderStroke(1.dp, Red.copy(alpha = 0.5f)) else null,
        shape = RoundedCornerShape(16.dp),
    ) {
        Row(Modifier.padding(horizontal = 8.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onToggle) {
                if (entry.paid) {
                    Box(Modifier.size(28.dp).clip(CircleShape).background(Green), contentAlignment = Alignment.Center) {
                        Icon(Icons.Default.Check, "Desmarcar", tint = Color.White, modifier = Modifier.size(18.dp))
                    }
                } else {
                    Box(Modifier.size(28.dp).border(2.dp, Gray.copy(alpha = 0.6f), CircleShape))
                }
            }
            Spacer(Modifier.width(4.dp))
            Column(Modifier.weight(1f)) {
                val inst = entry.bill.installmentLabel(entry.month)
                Text(
                    entry.bill.name + (inst?.let { " ($it)" } ?: ""),
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 16.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    textDecoration = if (entry.paid) TextDecoration.LineThrough else null,
                    color = if (entry.paid) Gray else Color.Unspecified,
                )
                Text(
                    "Dia ${entry.due.ddMM()} · ${entry.bill.owner} · ${entry.bill.category}",
                    fontSize = 13.sp, color = Gray, maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
                entry.payment?.let { p ->
                    val by = if (p.paidBy.isNotBlank()) " por ${p.paidBy}" else ""
                    val day = java.time.Instant.ofEpochMilli(p.paidAt).atZone(java.time.ZoneId.systemDefault()).toLocalDate()
                    Text("Paga$by em ${day.ddMM()}", fontSize = 12.sp, color = Green, maxLines = 1)
                }
            }
            Spacer(Modifier.width(8.dp))
            Column(horizontalAlignment = Alignment.End) {
                Text(
                    if (entry.amount > 0) money(entry.amount) else "A definir",
                    fontWeight = FontWeight.Bold, fontSize = 15.sp,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    statusText,
                    color = statusColor, fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.clip(RoundedCornerShape(50)).background(statusBg)
                        .padding(horizontal = 8.dp, vertical = 2.dp),
                )
            }
            Spacer(Modifier.width(8.dp))
        }
    }
}

@Composable
private fun PayDialog(entry: MonthEntry, onDismiss: () -> Unit, onConfirm: (Double) -> Unit) {
    var text by remember { mutableStateOf(moneyInput(entry.bill.amount)) }
    val value = parseMoney(text)
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Marcar como paga") },
        text = {
            Column {
                Text("${entry.bill.name} — vencimento ${entry.due.ddMM()}")
                if (entry.bill.notes.isNotBlank()) {
                    val ctx = LocalContext.current
                    Spacer(Modifier.height(8.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(entry.bill.notes, fontSize = 13.sp, color = Gray, modifier = Modifier.weight(1f), maxLines = 3, overflow = TextOverflow.Ellipsis)
                        IconButton(onClick = { copyToClipboard(ctx, entry.bill.notes, "Código") }) {
                            Icon(Icons.Default.ContentCopy, "Copiar")
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = text,
                    onValueChange = { text = it },
                    label = { Text("Valor pago (R$)") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    isError = text.isNotBlank() && value == null,
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onConfirm(value ?: 0.0) }, enabled = text.isBlank() || value != null) {
                Text("Confirmar")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}
