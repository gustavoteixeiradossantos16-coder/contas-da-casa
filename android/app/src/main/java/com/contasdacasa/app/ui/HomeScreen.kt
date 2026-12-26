package com.contasdacasa.app.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.contasdacasa.app.data.MonthEntry
import com.contasdacasa.app.data.Repository
import com.contasdacasa.app.data.Settings
import com.contasdacasa.app.data.ddMM
import com.contasdacasa.app.data.dueText
import com.contasdacasa.app.data.money
import com.contasdacasa.app.data.moneyInput
import com.contasdacasa.app.data.parseMoney
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HomeScreen(
    month: YearMonth,
    onMonthChange: (YearMonth) -> Unit,
    onAdd: () -> Unit,
    onEdit: (String) -> Unit,
) {
    val c = LocalAppColors.current
    val data by Repository.data.collectAsStateWithLifecycle()
    val prefs by Settings.prefs.collectAsStateWithLifecycle()
    val daysBefore = prefs.daysBefore.toLong()
    var ownerFilter by remember { mutableStateOf<String?>(null) }
    var payFor by remember { mutableStateOf<MonthEntry?>(null) }
    val today = LocalDate.now()

    val all = remember(data, month) { data.entriesFor(month) }
    val owners = remember(all) { all.map { it.bill.owner }.distinct().sorted() }
    if (ownerFilter != null && ownerFilter !in owners) ownerFilter = null
    val entries = if (ownerFilter == null) all else all.filter { it.bill.owner == ownerFilter }

    val late = entries.filter { !it.paid && it.daysLeft(today) < 0 }
    val open = entries.filter { !it.paid && it.daysLeft(today) >= 0 }
    val paid = entries.filter { it.paid }

    Scaffold(
        containerColor = c.bg,
        topBar = { PageHeader("Contas") { SyncIndicator() } },
        floatingActionButton = {
            FloatingActionButton(
                onClick = onAdd, containerColor = c.brand, contentColor = c.onBrand,
                shape = RoundedCornerShape(18.dp),
            ) { Icon(Icons.Default.Add, "Nova conta", Modifier.size(26.dp)) }
        },
        contentWindowInsets = NoInsets,
    ) { pad ->
        LazyColumn(
            modifier = Modifier.padding(pad),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 100.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            item { MonthSelector(month, onMonthChange) }
            item { SummaryCard(entries, today, ownerFilter, daysBefore) }
            if (owners.size > 1) {
                item {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OwnerChip("Todos", ownerFilter == null) { ownerFilter = null }
                        owners.forEach { o -> OwnerChip(o, ownerFilter == o) { ownerFilter = o } }
                    }
                }
            }
            if (entries.isEmpty()) {
                item { EmptyState(onAdd) }
            }
            billGroup("Vencidas", late, c.danger, today, daysBefore, onEdit) { payFor = it }
            billGroup("A pagar", open, c.faint, today, daysBefore, onEdit) { payFor = it }
            billGroup("Pagas", paid, c.brand, today, daysBefore, onEdit) { payFor = it }
        }
    }

    payFor?.let { e ->
        PaySheet(
            entry = e,
            onDismiss = { payFor = null },
            onConfirm = { amount ->
                Repository.markPaid(e.bill.id, e.month, amount)
                payFor = null
            },
        )
    }
}

/** Cabeçalho grande, claro, com ações à direita. */
@Composable
fun PageHeader(title: String, actions: @Composable () -> Unit = {}) {
    val c = LocalAppColors.current
    Row(
        Modifier.fillMaxWidth().background(c.bg)
            .statusBarsPadding()
            .padding(start = 20.dp, end = 8.dp, top = 12.dp, bottom = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            title, modifier = Modifier.weight(1f), color = c.text,
            fontSize = 28.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.5).sp,
        )
        actions()
    }
}

@Composable
private fun OwnerChip(label: String, selected: Boolean, onClick: () -> Unit) {
    val c = LocalAppColors.current
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(50),
        color = if (selected) c.brandSoft else c.surface,
        border = if (selected) null else BorderStroke(1.dp, c.border),
    ) {
        Text(
            label, modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp),
            color = if (selected) c.brandText else c.muted, fontSize = 14.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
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
    val white = Color.White

    Box(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp))
            .background(Brush.linearGradient(SummaryGradient))
            .padding(20.dp),
    ) {
        Column {
            Row {
                Text(if (owner == null) "Falta pagar" else "Falta pagar · $owner", color = white.copy(alpha = 0.82f), fontSize = 14.sp, modifier = Modifier.weight(1f))
                Text("${(fraction * 100).toInt()}% pago", color = white.copy(alpha = 0.82f), fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            }
            Text(money(openValue), color = white, fontSize = 34.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.5).sp)
            Spacer(Modifier.height(12.dp))
            Box(Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(50)).background(white.copy(alpha = 0.2f))) {
                Box(Modifier.fillMaxWidth(fraction).height(8.dp).clip(RoundedCornerShape(50)).background(Color(0xFF9BE3B9)))
            }
            Spacer(Modifier.height(8.dp))
            Text("${paid.size} de ${entries.size} contas pagas", color = white, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            Spacer(Modifier.height(14.dp))
            HorizontalDivider(color = white.copy(alpha = 0.16f))
            Spacer(Modifier.height(12.dp))
            Row {
                SummaryItem("Pago", money(paidValue), Modifier.weight(1f))
                SummaryItem("Total do mês", money(total), Modifier.weight(1f))
            }
            if (overdue > 0 || soon > 0) {
                Spacer(Modifier.height(14.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (overdue > 0) SolidChip("$overdue vencida${if (overdue > 1) "s" else ""}", Color(0xFF9B1C1C), Color(0xFFFFE4E4), true)
                    if (soon > 0) SolidChip("$soon vence${if (soon > 1) "m" else ""} em breve", Color(0xFF8A4B08), Color(0xFFFFF1D6), false)
                }
            }
        }
    }
}

@Composable
private fun SummaryItem(title: String, value: String, modifier: Modifier) {
    Column(modifier) {
        Text(title, color = Color.White.copy(alpha = 0.7f), fontSize = 12.5.sp)
        Text(value, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 17.sp)
    }
}

@Composable
private fun SolidChip(text: String, fg: Color, bg: Color, warning: Boolean) {
    Row(
        Modifier.clip(RoundedCornerShape(50)).background(bg).padding(horizontal = 10.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(if (warning) Icons.Outlined.WarningAmber else Icons.Outlined.Schedule, null, tint = fg, modifier = Modifier.size(14.dp))
        Spacer(Modifier.width(5.dp))
        Text(text, color = fg, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
    }
}

private fun LazyListScope.billGroup(
    title: String,
    list: List<MonthEntry>,
    titleColor: Color,
    today: LocalDate,
    daysBefore: Long,
    onEdit: (String) -> Unit,
    onPay: (MonthEntry) -> Unit,
) {
    if (list.isEmpty()) return
    item(key = "h-$title") {
        Row(Modifier.padding(horizontal = 4.dp).padding(top = 4.dp)) {
            Text(title.uppercase(), color = titleColor, fontSize = 12.5.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.5.sp, modifier = Modifier.weight(1f))
            Text("${list.size} · ${money(list.sumOf { it.amount })}", color = titleColor, fontSize = 12.5.sp, fontWeight = FontWeight.Bold)
        }
    }
    item(key = "g-$title") {
        val c = LocalAppColors.current
        Surface(shape = RoundedCornerShape(16.dp), color = c.surface, border = BorderStroke(1.dp, c.border)) {
            Column {
                list.forEachIndexed { i, e ->
                    if (i > 0) HorizontalDivider(color = c.border)
                    BillRow(
                        entry = e, today = today, daysBefore = daysBefore,
                        onClick = { onEdit(e.bill.id) },
                        onToggle = { if (e.paid) Repository.unmarkPaid(e.bill.id, e.month) else onPay(e) },
                    )
                }
            }
        }
    }
}

@Composable
private fun BillRow(entry: MonthEntry, today: LocalDate, daysBefore: Long, onClick: () -> Unit, onToggle: () -> Unit) {
    val c = LocalAppColors.current
    val days = entry.daysLeft(today)
    val late = !entry.paid && days < 0
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick)
            .padding(start = 14.dp, top = 12.dp, bottom = 12.dp, end = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (late) Box(Modifier.width(3.dp).height(40.dp).clip(RoundedCornerShape(2.dp)).background(c.danger))
        if (late) Spacer(Modifier.width(8.dp))
        CategoryAvatar(entry.bill.category)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    entry.bill.name, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, maxLines = 1,
                    overflow = TextOverflow.Ellipsis, color = if (entry.paid) c.muted else c.text,
                    modifier = Modifier.weight(1f, fill = false),
                )
                entry.bill.installmentLabel(entry.month)?.let {
                    Spacer(Modifier.width(6.dp))
                    Text(it, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = c.muted,
                        modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(c.surface2).padding(horizontal = 6.dp, vertical = 1.dp))
                }
            }
            Text("Dia ${entry.due.dayOfMonth.toString().padStart(2, '0')} · ${entry.bill.owner}", fontSize = 13.sp, color = c.muted, maxLines = 1)
            Spacer(Modifier.height(4.dp))
            when {
                entry.paid -> {
                    val p = entry.payment!!
                    val day = Instant.ofEpochMilli(p.paidAt).atZone(ZoneId.systemDefault()).toLocalDate()
                    val by = if (p.paidBy.isNotBlank()) " por ${p.paidBy}" else ""
                    Pill("Paga$by · ${day.ddMM()}", c.brand, c.brandSoft, Icons.Default.Check)
                }
                days < 0 -> Pill(dueText(days), c.danger, c.dangerSoft)
                days <= daysBefore -> Pill(dueText(days), c.warn, c.warnSoft)
                else -> Pill(dueText(days), c.muted, c.surface2)
            }
        }
        Spacer(Modifier.width(8.dp))
        Text(
            if (entry.amount > 0) money(entry.amount) else "A definir",
            fontWeight = if (entry.paid) FontWeight.SemiBold else FontWeight.Bold,
            color = if (entry.paid) c.muted else c.text, fontSize = 15.sp,
        )
        Spacer(Modifier.width(10.dp))
        CheckButton(entry.paid, onToggle)
    }
}

@Composable
private fun CheckButton(checked: Boolean, onClick: () -> Unit) {
    val c = LocalAppColors.current
    val bg by animateColorAsState(if (checked) c.brand else Color.Transparent, label = "check")
    Box(
        Modifier.size(34.dp).clip(CircleShape).background(bg)
            .border(2.dp, if (checked) c.brand else c.border, CircleShape)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        if (checked) Icon(Icons.Default.Check, "Desmarcar pagamento", tint = c.onBrand, modifier = Modifier.size(18.dp))
    }
}

@Composable
private fun EmptyState(onAdd: () -> Unit) {
    val c = LocalAppColors.current
    Surface(shape = RoundedCornerShape(16.dp), color = c.surface, border = BorderStroke(1.dp, c.border)) {
        Column(Modifier.fillMaxWidth().padding(vertical = 40.dp, horizontal = 20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.size(60.dp).clip(RoundedCornerShape(18.dp)).background(c.brandSoft), contentAlignment = Alignment.Center) {
                Icon(Icons.Default.ReceiptLong, null, tint = c.brandText, modifier = Modifier.size(28.dp))
            }
            Spacer(Modifier.height(14.dp))
            Text("Nenhuma conta neste mês", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = c.text)
            Spacer(Modifier.height(6.dp))
            Text(
                "Cadastre aluguel, luz, cartões e o que mais vencer todo mês. O app avisa antes do vencimento.",
                color = c.muted, textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(18.dp))
            Button(onClick = onAdd, colors = ButtonDefaults.buttonColors(containerColor = c.brand, contentColor = c.onBrand), shape = RoundedCornerShape(12.dp)) {
                Icon(Icons.Default.Add, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Cadastrar conta")
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PaySheet(entry: MonthEntry, onDismiss: () -> Unit, onConfirm: (Double) -> Unit) {
    val c = LocalAppColors.current
    val ctx = LocalContext.current
    var text by remember { mutableStateOf(moneyInput(entry.bill.amount)) }
    val value = parseMoney(text)
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = c.surface) {
        Column(Modifier.padding(horizontal = 20.dp).padding(bottom = 24.dp)) {
            Text("Marcar como paga", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = c.text)
            Spacer(Modifier.height(16.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                CategoryAvatar(entry.bill.category)
                Spacer(Modifier.width(12.dp))
                Column {
                    Text(entry.bill.name, fontWeight = FontWeight.SemiBold, color = c.text)
                    Text(
                        "Vencimento ${entry.due.ddMM()} · previsto ${if (entry.bill.amount > 0) money(entry.bill.amount) else "a definir"}",
                        fontSize = 13.sp, color = c.muted,
                    )
                }
            }
            if (entry.bill.notes.isNotBlank()) {
                Spacer(Modifier.height(14.dp))
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(c.surface2).padding(start = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(entry.bill.notes, fontSize = 12.5.sp, color = c.muted, modifier = Modifier.weight(1f).padding(vertical = 10.dp), maxLines = 3, overflow = TextOverflow.Ellipsis)
                    TextButton(onClick = { copyToClipboard(ctx, entry.bill.notes, "Código") }) {
                        Icon(Icons.Default.ContentCopy, null, Modifier.size(16.dp)); Spacer(Modifier.width(4.dp)); Text("Copiar")
                    }
                }
            }
            Spacer(Modifier.height(16.dp))
            OutlinedTextField(
                value = text, onValueChange = { text = it },
                label = { Text("Valor pago") }, prefix = { Text("R$ ") },
                singleLine = true, modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                isError = text.isNotBlank() && value == null, shape = RoundedCornerShape(12.dp),
            )
            Spacer(Modifier.height(20.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                TextButton(onClick = onDismiss) { Text("Cancelar", color = c.muted) }
                Spacer(Modifier.width(8.dp))
                Button(
                    onClick = { onConfirm(value ?: 0.0) }, enabled = text.isBlank() || value != null,
                    colors = ButtonDefaults.buttonColors(containerColor = c.brand, contentColor = c.onBrand),
                    shape = RoundedCornerShape(12.dp),
                ) { Icon(Icons.Default.Check, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Confirmar") }
            }
        }
    }
}
