package com.contasdacasa.app.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/** Cores do app (mesmo design system da versão web), em versão clara e escura. */
@Immutable
data class AppColors(
    val brand: Color,
    val brandStrong: Color,
    val brandSoft: Color,
    val brandText: Color,
    val onBrand: Color,
    val bg: Color,
    val surface: Color,
    val surface2: Color,
    val text: Color,
    val muted: Color,
    val faint: Color,
    val border: Color,
    val danger: Color,
    val dangerSoft: Color,
    val warn: Color,
    val warnSoft: Color,
)

private val Light = AppColors(
    brand = Color(0xFF1F7A4D), brandStrong = Color(0xFF14532D), brandSoft = Color(0xFFE7F4EC),
    brandText = Color(0xFF17603C), onBrand = Color.White,
    bg = Color(0xFFF5F7F6), surface = Color.White, surface2 = Color(0xFFF0F3F1),
    text = Color(0xFF13201A), muted = Color(0xFF5E6B65), faint = Color(0xFF8A958F), border = Color(0xFFE3E8E5),
    danger = Color(0xFFC93B3B), dangerSoft = Color(0xFFFCEBEB), warn = Color(0xFFB45309), warnSoft = Color(0xFFFEF3E2),
)

private val Dark = AppColors(
    brand = Color(0xFF3DBE7E), brandStrong = Color(0xFF0F3D23), brandSoft = Color(0xFF16301F),
    brandText = Color(0xFF6FD8A2), onBrand = Color(0xFF06210F),
    bg = Color(0xFF0D1210), surface = Color(0xFF151C19), surface2 = Color(0xFF1C2521),
    text = Color(0xFFE7EDEA), muted = Color(0xFF9CA8A2), faint = Color(0xFF6F7B75), border = Color(0xFF26302C),
    danger = Color(0xFFF07171), dangerSoft = Color(0xFF3A1D1D), warn = Color(0xFFF2A65A), warnSoft = Color(0xFF3A2A16),
)

val LocalAppColors = staticCompositionLocalOf { Light }

/** Atalhos usados nas telas (acompanham o tema claro/escuro). */
val Green: Color @Composable @ReadOnlyComposable get() = LocalAppColors.current.brand
val GreenDark: Color @Composable @ReadOnlyComposable get() = LocalAppColors.current.brandStrong
val GreenLight: Color @Composable @ReadOnlyComposable get() = LocalAppColors.current.brandSoft
val Red: Color @Composable @ReadOnlyComposable get() = LocalAppColors.current.danger
val RedLight: Color @Composable @ReadOnlyComposable get() = LocalAppColors.current.dangerSoft
val Orange: Color @Composable @ReadOnlyComposable get() = LocalAppColors.current.warn
val OrangeLight: Color @Composable @ReadOnlyComposable get() = LocalAppColors.current.warnSoft
val Gray: Color @Composable @ReadOnlyComposable get() = LocalAppColors.current.muted

/** Gradiente do cartão de resumo (igual nos dois temas). */
val SummaryGradient = listOf(Color(0xFF2E9E62), Color(0xFF1F7A4D), Color(0xFF14532D))

private val typography = Typography().let { t ->
    t.copy(
        headlineMedium = t.headlineMedium.copy(fontWeight = FontWeight.Bold, letterSpacing = (-0.5).sp),
        titleLarge = t.titleLarge.copy(fontWeight = FontWeight.SemiBold),
        titleMedium = t.titleMedium.copy(fontWeight = FontWeight.Bold),
        labelLarge = TextStyle(fontSize = 15.sp, fontWeight = FontWeight.SemiBold),
    )
}

@Composable
fun AppTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val c = if (dark) Dark else Light
    val scheme = if (dark) {
        darkColorScheme(
            primary = c.brand, onPrimary = c.onBrand, primaryContainer = c.brandSoft, onPrimaryContainer = c.brandText,
            secondary = c.brand, background = c.bg, onBackground = c.text, surface = c.surface, onSurface = c.text,
            surfaceVariant = c.surface2, onSurfaceVariant = c.muted, outline = c.border, outlineVariant = c.border,
            surfaceContainer = c.surface, surfaceContainerHigh = c.surface2, surfaceContainerLow = c.surface,
            error = c.danger,
        )
    } else {
        lightColorScheme(
            primary = c.brand, onPrimary = c.onBrand, primaryContainer = c.brandSoft, onPrimaryContainer = c.brandText,
            secondary = c.brand, background = c.bg, onBackground = c.text, surface = c.surface, onSurface = c.text,
            surfaceVariant = c.surface2, onSurfaceVariant = c.muted, outline = c.border, outlineVariant = c.border,
            surfaceContainer = c.surface, surfaceContainerHigh = c.surface, surfaceContainerLow = c.surface,
            error = c.danger,
        )
    }
    CompositionLocalProvider(LocalAppColors provides c) {
        MaterialTheme(colorScheme = scheme, typography = typography, content = content)
    }
}
