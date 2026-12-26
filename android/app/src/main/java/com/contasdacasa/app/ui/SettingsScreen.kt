package com.contasdacasa.app.ui

import android.content.Intent
import android.net.Uri
import android.provider.Settings as AndroidSettings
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.InputChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.contasdacasa.app.BuildConfig
import com.contasdacasa.app.data.Repository
import com.contasdacasa.app.data.Settings
import com.contasdacasa.app.notify.Notifier
import com.contasdacasa.app.notify.ReminderScheduler
import com.contasdacasa.app.sync.SyncManager
import com.contasdacasa.app.sync.SyncScheduler
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen() {
    val context = LocalContext.current
    val prefs by Settings.prefs.collectAsStateWithLifecycle()
    val status by SyncManager.status.collectAsStateWithLifecycle()
    var confirmLeave by remember { mutableStateOf(false) }
    var newPerson by remember { mutableStateOf("") }

    Scaffold(
        containerColor = LocalAppColors.current.bg,
        topBar = { PageHeader("Ajustes") { SyncIndicator() } },
        contentWindowInsets = NoInsets,
    ) { pad ->
        Column(
            Modifier.padding(pad).imePadding().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // ---------- Sincronização ----------
            SectionCard("Sincronização entre celulares") {
                val code = prefs.householdCode
                if (code != null) {
                    Text("Código da casa", color = Gray, fontSize = 13.sp)
                    Text(code, fontSize = 26.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace, color = LocalAppColors.current.brandText)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { copyToClipboard(context, code, "Código") }) {
                            Icon(Icons.Default.ContentCopy, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Copiar")
                        }
                        OutlinedButton(onClick = { shareText(context, inviteText(code)) }) {
                            Icon(Icons.Default.Share, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Enviar")
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    val statusText = when {
                        status.running -> "Sincronizando…"
                        status.error != null -> "⚠️ ${status.error}"
                        status.lastSuccess > 0 -> "✅ Sincronizado às ${SimpleDateFormat("HH:mm", com.contasdacasa.app.data.BR).format(Date(status.lastSuccess))}"
                        else -> "Aguardando sincronização"
                    }
                    Text(statusText, fontSize = 14.sp, color = if (status.error != null) Red else Gray)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = { SyncScheduler.syncSoon(context) },
                            colors = ButtonDefaults.buttonColors(containerColor = Green, contentColor = LocalAppColors.current.onBrand),
                            enabled = !status.running,
                        ) { Text("Sincronizar agora") }
                        TextButton(onClick = { confirmLeave = true }) { Text("Desconectar", color = Red) }
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Os dois celulares com este código veem as mesmas contas. Sincroniza sozinho ao abrir o app, " +
                            "a cada alteração e a cada 30 minutos.",
                        fontSize = 12.sp, color = Gray,
                    )
                } else {
                    HouseholdSetup(onFinished = {})
                }
            }

            // ---------- Pessoas ----------
            SectionCard("Pessoas") {
                OutlinedTextField(
                    value = prefs.myName,
                    onValueChange = { v -> Settings.update { it.copy(myName = v.take(30)) } },
                    label = { Text("Seu nome (aparece em \"Paga por…\")") },
                    singleLine = true, modifier = Modifier.fillMaxWidth(),
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
                )
                Spacer(Modifier.height(12.dp))
                Text("Outras pessoas da casa (toque no X para remover)", fontSize = 13.sp, color = Gray)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    prefs.people.forEach { p ->
                        InputChip(
                            selected = false,
                            onClick = { Settings.update { it.copy(people = it.people - p) } },
                            label = { Text(p) },
                            trailingIcon = { Icon(Icons.Default.Close, "Remover $p", Modifier.size(18.dp)) },
                        )
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = newPerson, onValueChange = { newPerson = it.take(30) },
                        label = { Text("Adicionar pessoa") },
                        singleLine = true, modifier = Modifier.weight(1f),
                        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
                    )
                    IconButton(onClick = {
                        val n = newPerson.trim()
                        if (n.isNotEmpty()) Settings.update { if (n in it.people) it else it.copy(people = it.people + n) }
                        newPerson = ""
                    }) { Icon(Icons.Default.Add, "Adicionar") }
                }
            }

            // ---------- Avisos ----------
            SectionCard("Avisos") {
                Stepper(
                    label = "Avisar quantos dias antes",
                    value = "${prefs.daysBefore} dia${if (prefs.daysBefore > 1) "s" else ""}",
                    onMinus = { Settings.update { it.copy(daysBefore = (it.daysBefore - 1).coerceAtLeast(1)) } },
                    onPlus = { Settings.update { it.copy(daysBefore = (it.daysBefore + 1).coerceAtMost(7)) } },
                )
                Stepper(
                    label = "Horário do aviso",
                    value = "%02d:00".format(com.contasdacasa.app.data.BR, prefs.notifyHour),
                    onMinus = {
                        Settings.update { it.copy(notifyHour = (it.notifyHour - 1).coerceAtLeast(6)) }
                        ReminderScheduler.schedule(context, replace = true)
                    },
                    onPlus = {
                        Settings.update { it.copy(notifyHour = (it.notifyHour + 1).coerceAtMost(22)) }
                        ReminderScheduler.schedule(context, replace = true)
                    },
                )
                HorizontalDivider(Modifier.padding(vertical = 4.dp))
                SwitchRow("Avisar no dia do vencimento", prefs.notifyOnDueDay) { v -> Settings.update { it.copy(notifyOnDueDay = v) } }
                SwitchRow("Avisar quando atrasar", prefs.notifyOverdue) { v -> Settings.update { it.copy(notifyOverdue = v) } }
                SwitchRow("Avisar quando a outra pessoa pagar", prefs.notifyPartnerPayments) { v -> Settings.update { it.copy(notifyPartnerPayments = v) } }
                Spacer(Modifier.height(8.dp))
                OutlinedButton(onClick = {
                    if (Notifier.canNotify(context)) Notifier.notifyTest(context)
                    else context.startActivity(
                        Intent(AndroidSettings.ACTION_APP_NOTIFICATION_SETTINGS)
                            .putExtra(AndroidSettings.EXTRA_APP_PACKAGE, context.packageName)
                    )
                }) { Text("Testar notificação") }
                TextButton(onClick = {
                    runCatching {
                        context.startActivity(
                            Intent(AndroidSettings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
                        )
                    }
                }) { Text("Abrir configurações do app (bateria/notificações)") }
                Text(
                    "Dica: em celulares Xiaomi, Samsung e Motorola, deixe a bateria do app como \"Sem restrições\" " +
                        "para os avisos chegarem na hora.",
                    fontSize = 12.sp, color = Gray,
                )
            }

            // ---------- Backup ----------
            SectionCard("Backup") {
                Text(
                    "Gera um arquivo de texto com todas as contas e pagamentos, para guardar no WhatsApp, e-mail ou Drive.",
                    fontSize = 13.sp, color = Gray,
                )
                Spacer(Modifier.height(8.dp))
                OutlinedButton(onClick = { shareText(context, Repository.exportJson()) }) { Text("Exportar dados") }
            }

            Text(
                "Contas da Casa · versão ${BuildConfig.VERSION_NAME}",
                fontSize = 12.sp, color = Gray, modifier = Modifier.fillMaxWidth(),
                textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            )
            Spacer(Modifier.height(8.dp))
        }
    }

    if (confirmLeave) {
        AlertDialog(
            onDismissRequest = { confirmLeave = false },
            title = { Text("Desconectar este celular?") },
            text = { Text("As contas continuam salvas aqui, mas param de sincronizar com o outro celular. Você pode entrar de novo com o código depois.") },
            confirmButton = {
                TextButton(onClick = { SyncManager.leaveHousehold(); confirmLeave = false }) { Text("Desconectar", color = Red) }
            },
            dismissButton = { TextButton(onClick = { confirmLeave = false }) { Text("Cancelar") } },
        )
    }
}

fun inviteText(code: String) =
    "Vamos usar o Contas da Casa juntos! Instale o app, vá em Ajustes > Sincronização > \"Já tenho um código\" e digite: $code"

@Composable
private fun Stepper(label: String, value: String, onMinus: () -> Unit, onPlus: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(label, modifier = Modifier.weight(1f))
        IconButton(onClick = onMinus) { Icon(Icons.Default.Remove, "Menos") }
        Text(value, fontWeight = FontWeight.SemiBold, modifier = Modifier.width(64.dp), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        IconButton(onClick = onPlus) { Icon(Icons.Default.Add, "Mais") }
    }
}

@Composable
private fun SwitchRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 2.dp)) {
        Text(label, modifier = Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onChange, colors = SwitchDefaults.colors(checkedTrackColor = Green))
    }
}

/** Criar uma casa nova ou entrar com o código da outra pessoa. */
@Composable
fun HouseholdSetup(onFinished: (createdCode: String?) -> Unit, allowSkip: Boolean = false) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var joining by remember { mutableStateOf(false) }
    var code by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    fun run(block: () -> String?) {
        loading = true; error = null
        scope.launch {
            val result = withContext(Dispatchers.IO) { runCatching(block) }
            loading = false
            result.onSuccess { onFinished(it) }.onFailure { error = it.message ?: "Erro" }
        }
    }

    Text(
        "Para você e sua esposa verem as mesmas contas: um celular cria o código da casa e o outro entra com esse código.",
        fontSize = 14.sp, color = Gray,
    )
    Spacer(Modifier.height(12.dp))
    if (!joining) {
        Button(
            onClick = { run { SyncManager.createHousehold(context) } },
            enabled = !loading, modifier = Modifier.fillMaxWidth().height(48.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Green, contentColor = LocalAppColors.current.onBrand),
        ) { Text("Criar código da casa (primeiro celular)") }
        Spacer(Modifier.height(8.dp))
        OutlinedButton(
            onClick = { joining = true; error = null },
            enabled = !loading, modifier = Modifier.fillMaxWidth().height(48.dp),
        ) { Text("Já tenho um código (segundo celular)") }
    } else {
        OutlinedTextField(
            value = code,
            onValueChange = { v -> code = v.uppercase().filter { it.isLetterOrDigit() || it == '-' }.take(14) },
            label = { Text("Código da casa") },
            placeholder = { Text("XXXX-XXXX-XXXX") },
            singleLine = true, modifier = Modifier.fillMaxWidth(),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
            textStyle = MaterialTheme.typography.titleMedium.copy(fontFamily = FontFamily.Monospace),
        )
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = { run { SyncManager.joinHousehold(context, code); null } },
                enabled = !loading && code.count { it.isLetterOrDigit() } == 12,
                colors = ButtonDefaults.buttonColors(containerColor = Green, contentColor = LocalAppColors.current.onBrand),
            ) { Text("Entrar") }
            TextButton(onClick = { joining = false; error = null }, enabled = !loading) { Text("Voltar") }
        }
    }
    if (allowSkip) {
        TextButton(onClick = { onFinished(null) }, enabled = !loading, modifier = Modifier.fillMaxWidth()) {
            Text("Agora não (dá para fazer depois em Ajustes)")
        }
    }
    if (loading) {
        Spacer(Modifier.height(8.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
            Spacer(Modifier.width(8.dp)); Text("Conectando…")
        }
    }
    error?.let {
        Spacer(Modifier.height(8.dp))
        Text(it, color = Red)
    }
}
