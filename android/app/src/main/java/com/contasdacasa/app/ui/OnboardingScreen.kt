package com.contasdacasa.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.contasdacasa.app.data.Settings

/** Primeira abertura: nomes e sincronização. */
@Composable
fun OnboardingScreen() {
    val context = LocalContext.current
    var step by remember { mutableIntStateOf(0) }
    var name by remember { mutableStateOf(Settings.value.myName) }
    var partner by remember { mutableStateOf("") }
    var createdCode by remember { mutableStateOf<String?>(null) }

    fun finish() = Settings.update { it.copy(onboarded = true) }

    Box(Modifier.fillMaxSize().background(androidx.compose.ui.graphics.Brush.linearGradient(listOf(androidx.compose.ui.graphics.Color(0xFF2E9E62), androidx.compose.ui.graphics.Color(0xFF1F7A4D), androidx.compose.ui.graphics.Color(0xFF0F3D23))))) {
        Column(
            Modifier.fillMaxSize().safeDrawingPadding().imePadding()
                .verticalScroll(rememberScrollState()).padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Spacer(Modifier.height(24.dp))
            Text("Contas da Casa", color = Color.White, fontSize = 30.sp, fontWeight = FontWeight.Bold)
            Text(
                "Organize as contas da casa, veja o que já foi pago e receba avisos antes de vencer.",
                color = Color.White.copy(alpha = 0.85f), fontSize = 16.sp,
            )
            Spacer(Modifier.height(8.dp))
            SectionCard {
                when (step) {
                    0 -> {
                        Text("Como você se chama?", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Spacer(Modifier.height(12.dp))
                        OutlinedTextField(
                            value = name, onValueChange = { name = it.take(30) },
                            label = { Text("Seu nome") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
                        )
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(
                            value = partner, onValueChange = { partner = it.take(30) },
                            label = { Text("Nome da esposa/marido (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
                        )
                        Spacer(Modifier.height(4.dp))
                        Text("Os nomes servem para separar de quem é cada conta e mostrar quem pagou.", fontSize = 12.sp, color = Gray)
                        Spacer(Modifier.height(16.dp))
                        Button(
                            onClick = {
                                val n = name.trim(); val p = partner.trim()
                                Settings.update {
                                    it.copy(myName = n, people = (it.people + p).filter { x -> x.isNotBlank() && x != n }.distinct())
                                }
                                step = 1
                            },
                            enabled = name.isNotBlank(),
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Green, contentColor = LocalAppColors.current.onBrand),
                        ) { Text("Continuar") }
                    }
                    1 -> {
                        Text("Sincronizar com o outro celular", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Spacer(Modifier.height(8.dp))
                        HouseholdSetup(
                            onFinished = { code -> if (code != null) { createdCode = code; step = 2 } else finish() },
                            allowSkip = true,
                        )
                    }
                    else -> {
                        val code = createdCode ?: ""
                        Text("Pronto! 🎉", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Spacer(Modifier.height(8.dp))
                        Text("Este é o código da sua casa. No outro celular, instale o app e escolha \"Já tenho um código\".")
                        Spacer(Modifier.height(12.dp))
                        Text(code, fontSize = 28.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace, color = LocalAppColors.current.brandText)
                        Spacer(Modifier.height(12.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = { copyToClipboard(context, code, "Código") }) {
                                Icon(Icons.Default.ContentCopy, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Copiar")
                            }
                            OutlinedButton(onClick = { shareText(context, inviteText(code)) }) {
                                Icon(Icons.Default.Share, null, Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Enviar")
                            }
                        }
                        Spacer(Modifier.height(16.dp))
                        Button(
                            onClick = { finish() },
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Green, contentColor = LocalAppColors.current.onBrand),
                        ) { Text("Começar") }
                        Text("O código fica guardado em Ajustes.", fontSize = 12.sp, color = Gray,
                            modifier = Modifier.align(Alignment.CenterHorizontally))
                    }
                }
            }
        }
    }
}
