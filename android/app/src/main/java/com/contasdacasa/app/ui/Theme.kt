package com.contasdacasa.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val Green = Color(0xFF2E7D32)
val GreenDark = Color(0xFF1B5E20)
val GreenLight = Color(0xFFE8F5E9)
val Red = Color(0xFFC62828)
val RedLight = Color(0xFFFFEBEE)
val Orange = Color(0xFFE65100)
val OrangeLight = Color(0xFFFFF3E0)
val Gray = Color(0xFF616161)

private val colors = lightColorScheme(
    primary = Green,
    onPrimary = Color.White,
    primaryContainer = GreenLight,
    onPrimaryContainer = GreenDark,
    secondary = Color(0xFF00695C),
    background = Color(0xFFF5F7F5),
    surface = Color.White,
    surfaceVariant = Color(0xFFEEF2EE),
    error = Red,
)

@Composable
fun AppTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = colors, content = content)
}
