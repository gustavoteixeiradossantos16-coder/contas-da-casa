package com.contasdacasa.app.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.contasdacasa.app.data.AppData
import com.contasdacasa.app.data.BR
import com.contasdacasa.app.data.Repository
import com.contasdacasa.app.data.money
import java.time.YearMonth
import java.time.format.TextStyle
import kotlin.math.abs

private val PALETTE = listOf(
    Color(0xFF2E7D32), Color(0xFF1565C0), Color(0xFFEF6C00), Color(0xFF6A1B9A),
    Color(0xFFC62828), Color(0xFF00838F), Color(0xFFF9A825), Color(0xFF4E342E),
    Color(0xFFAD1457), Color(0xFF558B2F), Color(0xFF283593), Color(0xFF757575),
)

private data class Slice(val label: String, val value: Double, val color: Color)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChartsScreen(month: YearMonth, onMonthChange: (YearMonth) -> Unit) {
    val data by Repository.data.collectAsStateWithLifecycle()
    var range by remember { mutableIntStateOf(6) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Gráficos", fontWeight = FontWeight.Bold) },
                actions = { SyncIndicator() },
                colors = greenBarColors(),
            )
        },
        contentWindowInsets = NoInsets,
    ) { pad ->
        Column(
            Modifier.padding(pad).verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            MonthSelector(month, onMonthChange)

            val entries = remember(data, month) { data.entriesFor(month) }
            val total = entries.sumOf { it.amount }
            val prevTotal = remember(data, month) { data.entriesFor(month.minusMonths(1)).sumOf { it.amount } }

            // Resumo + comparação com o mês anterior
            SectionCard {
                Row {
                    Column(Modifier.weight(1f)) {
                        Text("Total do mês", color = Gray, fontSize = 13.sp)
                        Text(money(total), fontWeight = FontWeight.Bold, fontSize = 24.sp)
                    }
                    if (prevTotal > 0) {
                        val diff = (total - prevTotal) / prevTotal * 100
                        Column(horizontalAlignment = Alignment.End) {
                            Text("vs. mês anterior", color = Gray, fontSize = 13.sp)
                            Text(
                                (if (diff >= 0) "▲ " else "▼ ") + String.format(BR, "%.0f%%", abs(diff)),
                                color = if (diff > 0) Red else Green,
                                fontWeight = FontWeight.Bold, fontSize = 20.sp,
                            )
                        }
                    }
                }
            }

            // Por categoria (rosca)
            SectionCard("Gastos por categoria") {
                val slices = entries.groupBy { it.bill.category }
                    .map { (c, l) -> c to l.sumOf { it.amount } }
                    .filter { it.second > 0 }
                    .sortedByDescending { it.second }
                    .mapIndexed { i, (c, v) -> Slice(c, v, PALETTE[i % PALETTE.size]) }
                if (slices.isEmpty()) {
                    EmptyChart()
                } else {
                    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                        Donut(slices, Modifier.size(200.dp))
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("Total", color = Gray, fontSize = 13.sp)
                            Text(money(slices.sumOf { it.value }), fontWeight = FontWeight.Bold, fontSize = 17.sp)
                        }
                    }
                    Spacer(Modifier.height(16.dp))
                    Legend(slices)
                }
            }

            // Por pessoa (barras pago x falta)
            SectionCard("Por pessoa") {
                val byOwner = entries.groupBy { it.bill.owner }
                    .map { (o, l) -> Triple(o, l.filter { it.paid }.sumOf { it.amount }, l.filterNot { it.paid }.sumOf { it.amount }) }
                    .sortedByDescending { it.second + it.third }
                if (byOwner.isEmpty() || byOwner.all { it.second + it.third == 0.0 }) {
                    EmptyChart()
                } else {
                    val max = byOwner.maxOf { it.second + it.third }.coerceAtLeast(0.01)
                    byOwner.forEach { (owner, paid, open) ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(owner, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(money(paid + open), fontWeight = FontWeight.SemiBold)
                        }
                        Spacer(Modifier.height(4.dp))
                        Row(
                            Modifier.fillMaxWidth().height(14.dp).clip(RoundedCornerShape(7.dp))
                                .background(MaterialTheme3.track)
                        ) {
                            val pf = (paid / max).toFloat()
                            val of = (open / max).toFloat()
                            if (pf > 0) Box(Modifier.fillMaxHeight().weight(pf).background(Green))
                            if (of > 0) Box(Modifier.fillMaxHeight().weight(of).background(Orange))
                            val rest = 1f - pf - of
                            if (rest > 0.001f) Spacer(Modifier.weight(rest))
                        }
                        Text(
                            "Pago ${money(paid)} · Falta ${money(open)}",
                            fontSize = 12.sp, color = Gray,
                        )
                        Spacer(Modifier.height(12.dp))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        LegendDot(Green, "Pago")
                        LegendDot(Orange, "Falta pagar")
                    }
                }
            }

            // Evolução mensal
            SectionCard("Evolução mensal") {
                SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                    listOf(6, 12).forEachIndexed { i, n ->
                        SegmentedButton(
                            selected = range == n, onClick = { range = n },
                            shape = SegmentedButtonDefaults.itemShape(i, 2),
                        ) { Text("$n meses") }
                    }
                }
                Spacer(Modifier.height(16.dp))
                MonthlyBars(data, month, range)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    LegendDot(Green, "Pago")
                    LegendDot(Color(0xFFA5D6A7), "Não pago")
                }
                val months = (0 until range).map { month.minusMonths(it.toLong()) }
                val totals = months.map { m -> data.entriesFor(m).sumOf { it.amount } }.filter { it > 0 }
                if (totals.isNotEmpty()) {
                    Spacer(Modifier.height(8.dp))
                    Text(
                        "Média: ${money(totals.average())} por mês · Maior: ${money(totals.max())}",
                        fontSize = 13.sp, color = Gray,
                    )
                }
            }

            // Maiores contas do mês
            SectionCard("Maiores contas do mês") {
                val top = entries.filter { it.amount > 0 }.sortedByDescending { it.amount }.take(5)
                if (top.isEmpty()) EmptyChart()
                top.forEachIndexed { i, e ->
                    Row(Modifier.padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("${i + 1}.", color = Gray, modifier = Modifier.width(24.dp))
                        Text(e.bill.name, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(money(e.amount), fontWeight = FontWeight.SemiBold)
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
        }
    }
}

private object MaterialTheme3 {
    val track = Color(0xFFEEEEEE)
}

@Composable
private fun EmptyChart() {
    Text(
        "Sem valores neste mês.",
        color = Gray, textAlign = TextAlign.Center,
        modifier = Modifier.fillMaxWidth().padding(vertical = 16.dp),
    )
}

@Composable
private fun Donut(slices: List<Slice>, modifier: Modifier) {
    val total = slices.sumOf { it.value }.toFloat()
    Canvas(modifier) {
        val stroke = size.minDimension * 0.18f
        val d = size.minDimension - stroke
        val topLeft = Offset((size.width - d) / 2, (size.height - d) / 2)
        var startAngle = -90f
        val gap = if (slices.size > 1) 1.5f else 0f
        slices.forEach { s ->
            val sweep = s.value.toFloat() / total * 360f
            drawArc(
                color = s.color,
                startAngle = startAngle + gap / 2,
                sweepAngle = (sweep - gap).coerceAtLeast(0.5f),
                useCenter = false,
                topLeft = topLeft,
                size = Size(d, d),
                style = Stroke(width = stroke),
            )
            startAngle += sweep
        }
    }
}

@Composable
private fun Legend(slices: List<Slice>) {
    val total = slices.sumOf { it.value }
    slices.forEach { s ->
        Row(Modifier.padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(12.dp).clip(CircleShape).background(s.color))
            Spacer(Modifier.width(8.dp))
            Text(s.label, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(String.format(BR, "%.0f%%", s.value / total * 100), color = Gray, fontSize = 13.sp)
            Spacer(Modifier.width(12.dp))
            Text(money(s.value), fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun LegendDot(color: Color, label: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(10.dp).clip(CircleShape).background(color))
        Spacer(Modifier.width(6.dp))
        Text(label, fontSize = 13.sp, color = Gray)
    }
}

@Composable
private fun MonthlyBars(data: AppData, selected: YearMonth, count: Int) {
    val months = (count - 1 downTo 0).map { selected.minusMonths(it.toLong()) }
    val values = months.map { m ->
        val e = data.entriesFor(m)
        e.filter { it.paid }.sumOf { it.amount } to e.sumOf { it.amount }
    }
    val max = values.maxOf { it.second }.coerceAtLeast(1.0)
    val paidColor = Green
    val totalColor = Color(0xFFA5D6A7)

    Canvas(Modifier.fillMaxWidth().height(160.dp)) {
        val slot = size.width / count
        val barW = slot * 0.6f
        // linhas de grade
        for (i in 0..3) {
            val y = size.height * i / 4f
            drawLine(Color(0xFFE0E0E0), Offset(0f, y), Offset(size.width, y), strokeWidth = 1f)
        }
        values.forEachIndexed { i, (paid, total) ->
            val x = slot * i + (slot - barW) / 2
            val hTotal = (total / max * size.height).toFloat()
            val hPaid = (paid / max * size.height).toFloat()
            val r = CornerRadius(barW / 4, barW / 4)
            if (hTotal > 0) drawRoundRect(totalColor, Offset(x, size.height - hTotal), Size(barW, hTotal), r)
            if (hPaid > 0) drawRoundRect(paidColor, Offset(x, size.height - hPaid), Size(barW, hPaid), r)
        }
    }
    Row(Modifier.fillMaxWidth()) {
        months.forEach { m ->
            Text(
                m.month.getDisplayName(TextStyle.SHORT, BR).replace(".", "").take(3),
                modifier = Modifier.weight(1f),
                textAlign = TextAlign.Center,
                fontSize = if (count > 6) 10.sp else 12.sp,
                fontWeight = if (m == selected) FontWeight.Bold else FontWeight.Normal,
                color = if (m == selected) Green else Gray,
            )
        }
    }
}
