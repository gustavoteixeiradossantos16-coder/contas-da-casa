package com.contasdacasa.app.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.CloudSync
import androidx.compose.material.icons.filled.CreditCard
import androidx.compose.material.icons.filled.DirectionsCar
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LocalFireDepartment
import androidx.compose.material.icons.filled.PlayCircleOutline
import androidx.compose.material.icons.filled.Sell
import androidx.compose.material.icons.filled.SentimentSatisfied
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material.icons.filled.Smartphone
import androidx.compose.material.icons.filled.WaterDrop
import androidx.compose.material.icons.filled.Wifi
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBarColors
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.contasdacasa.app.data.Settings
import com.contasdacasa.app.data.label
import com.contasdacasa.app.sync.SyncManager
import com.contasdacasa.app.sync.SyncScheduler
import java.time.YearMonth

/** Telas dentro das abas: a barra inferior já cuida do espaço de baixo. */
val NoInsets = WindowInsets(0, 0, 0, 0)

/** Barra superior clara, no mesmo tom do fundo (nome mantido por compatibilidade). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun greenBarColors(): TopAppBarColors = TopAppBarDefaults.topAppBarColors(
    containerColor = LocalAppColors.current.bg,
    scrolledContainerColor = LocalAppColors.current.surface,
    titleContentColor = LocalAppColors.current.text,
    navigationIconContentColor = LocalAppColors.current.text,
    actionIconContentColor = LocalAppColors.current.muted,
)

// ---------- Categorias: ícone e cor (iguais aos da versão web) ----------
data class CategoryStyle(val icon: ImageVector, val color: Color)

private val CATEGORY_STYLES = mapOf(
    "Moradia" to CategoryStyle(Icons.Default.Home, Color(0xFF2F855A)),
    "Energia" to CategoryStyle(Icons.Default.Bolt, Color(0xFFD69E2E)),
    "Água" to CategoryStyle(Icons.Default.WaterDrop, Color(0xFF3182CE)),
    "Gás" to CategoryStyle(Icons.Default.LocalFireDepartment, Color(0xFFDD6B20)),
    "Internet" to CategoryStyle(Icons.Default.Wifi, Color(0xFF5A67D8)),
    "Telefone" to CategoryStyle(Icons.Default.Smartphone, Color(0xFF319795)),
    "Cartão de crédito" to CategoryStyle(Icons.Default.CreditCard, Color(0xFF805AD5)),
    "Mercado" to CategoryStyle(Icons.Default.ShoppingCart, Color(0xFF38A169)),
    "Saúde" to CategoryStyle(Icons.Default.FavoriteBorder, Color(0xFFE53E3E)),
    "Educação" to CategoryStyle(Icons.AutoMirrored.Filled.MenuBook, Color(0xFF2B6CB0)),
    "Transporte" to CategoryStyle(Icons.Default.DirectionsCar, Color(0xFF4A5568)),
    "Seguro" to CategoryStyle(Icons.Default.Shield, Color(0xFF2C7A7B)),
    "Assinaturas" to CategoryStyle(Icons.Default.PlayCircleOutline, Color(0xFFB83280)),
    "Empréstimo" to CategoryStyle(Icons.Default.AccountBalance, Color(0xFF975A16)),
    "Lazer" to CategoryStyle(Icons.Default.SentimentSatisfied, Color(0xFFC05621)),
    "Outros" to CategoryStyle(Icons.Default.Sell, Color(0xFF718096)),
)

fun categoryStyle(name: String): CategoryStyle = CATEGORY_STYLES[name] ?: CATEGORY_STYLES.getValue("Outros")

@Composable
fun CategoryAvatar(category: String, size: Dp = 40.dp) {
    val s = categoryStyle(category)
    Box(
        Modifier.size(size).clip(RoundedCornerShape(size * 0.3f)).background(s.color.copy(alpha = 0.14f)),
        contentAlignment = Alignment.Center,
    ) { Icon(s.icon, null, tint = s.color, modifier = Modifier.size(size * 0.5f)) }
}

/** Etiqueta arredondada (status da conta). */
@Composable
fun Pill(text: String, fg: Color, bg: Color, icon: ImageVector? = null) {
    Row(
        Modifier.clip(RoundedCornerShape(50)).background(bg).padding(horizontal = 8.dp, vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) { Icon(icon, null, tint = fg, modifier = Modifier.size(12.dp)); Spacer(Modifier.width(3.dp)) }
        Text(text, color = fg, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
    }
}

/** Seletor de mês em formato de pílula. Tocar no nome volta para o mês atual. */
@Composable
fun MonthSelector(month: YearMonth, onChange: (YearMonth) -> Unit) {
    val c = LocalAppColors.current
    Surface(
        shape = RoundedCornerShape(14.dp), color = c.surface, border = BorderStroke(1.dp, c.border),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(3.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = { onChange(month.minusMonths(1)) }) {
                Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, "Mês anterior", tint = c.muted)
            }
            Row(
                Modifier.weight(1f).clip(RoundedCornerShape(10.dp))
                    .then(if (month != YearMonth.now()) Modifier.clickableNoRipple { onChange(YearMonth.now()) } else Modifier)
                    .padding(vertical = 10.dp),
                horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Default.CalendarMonth, null, tint = c.muted, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(8.dp))
                Text(month.label(), fontWeight = FontWeight.SemiBold, color = c.text)
            }
            IconButton(onClick = { onChange(month.plusMonths(1)) }) {
                Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, "Próximo mês", tint = c.muted)
            }
        }
    }
}

/** Ícone de nuvem na barra de cima: mostra se está sincronizado. Toque para sincronizar. */
@Composable
fun SyncIndicator() {
    val context = LocalContext.current
    val c = LocalAppColors.current
    val prefs by Settings.prefs.collectAsStateWithLifecycle()
    val status by SyncManager.status.collectAsStateWithLifecycle()
    if (prefs.householdCode == null) return
    IconButton(onClick = {
        SyncScheduler.syncSoon(context)
        Toast.makeText(context, status.error ?: "Sincronizando…", Toast.LENGTH_SHORT).show()
    }) {
        when {
            status.running -> CircularProgressIndicator(Modifier.size(20.dp), color = c.brand, strokeWidth = 2.dp)
            status.error != null -> Icon(Icons.Default.CloudOff, "Sem sincronizar", tint = c.danger)
            status.lastSuccess > 0 -> Icon(Icons.Default.CloudDone, "Sincronizado", tint = c.brand)
            else -> Icon(Icons.Default.CloudSync, "Sincronizar", tint = c.muted)
        }
    }
}

@Composable
fun SectionCard(title: String? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = LocalAppColors.current
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = c.surface, contentColor = c.text),
        border = BorderStroke(1.dp, c.border),
        shape = RoundedCornerShape(16.dp),
    ) {
        Column(Modifier.padding(18.dp)) {
            if (title != null) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(12.dp))
            }
            content()
        }
    }
}

fun Modifier.clickableNoRipple(onClick: () -> Unit): Modifier = this.clickable(onClick = onClick)

fun copyToClipboard(context: Context, text: String, what: String = "Copiado") {
    val cm = context.getSystemService(ClipboardManager::class.java)
    cm.setPrimaryClip(ClipData.newPlainText(what, text))
    Toast.makeText(context, "$what copiado", Toast.LENGTH_SHORT).show()
}

fun shareText(context: Context, text: String) {
    val send = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_TEXT, text)
    }
    context.startActivity(Intent.createChooser(send, "Compartilhar"))
}
