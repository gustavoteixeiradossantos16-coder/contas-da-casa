package com.contasdacasa.app

import android.Manifest
import android.app.Application
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material.icons.filled.PieChart
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.contasdacasa.app.data.Repository
import com.contasdacasa.app.data.Settings
import com.contasdacasa.app.notify.Notifier
import com.contasdacasa.app.notify.ReminderScheduler
import com.contasdacasa.app.sync.SyncScheduler
import com.contasdacasa.app.ui.AppTheme
import com.contasdacasa.app.ui.BillEditScreen
import com.contasdacasa.app.ui.ChartsScreen
import com.contasdacasa.app.ui.GreenLight
import com.contasdacasa.app.ui.HomeScreen
import com.contasdacasa.app.ui.OnboardingScreen
import com.contasdacasa.app.ui.SettingsScreen
import java.time.YearMonth

class ContasApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Settings.init(this)
        Repository.init(this)
        Repository.onLocalChange = { SyncScheduler.syncSoon(this) }
        Notifier.createChannel(this)
        ReminderScheduler.schedule(this)
        SyncScheduler.schedulePeriodic(this)
    }
}

class MainActivity : ComponentActivity() {
    private val askNotifications =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) ReminderScheduler.checkNow(this)
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge() // ícones da barra de status seguem o tema (claro/escuro)
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= 33 && !Notifier.canNotify(this)) {
            askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        ReminderScheduler.checkNow(this)
        setContent { AppTheme { AppRoot() } }
    }
}

private enum class Tab(val label: String, val icon: ImageVector) {
    BILLS("Contas", Icons.AutoMirrored.Filled.ReceiptLong),
    CHARTS("Gráficos", Icons.Default.PieChart),
    SETTINGS("Ajustes", Icons.Default.Settings),
}

@Composable
private fun AppRoot() {
    val context = LocalContext.current
    val prefs by Settings.prefs.collectAsStateWithLifecycle()
    var tab by remember { mutableStateOf(Tab.BILLS) }
    var editing by remember { mutableStateOf<String?>(null) }
    var isEditing by remember { mutableStateOf(false) }
    var month by remember { mutableStateOf(YearMonth.now()) }

    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { SyncScheduler.syncSoon(context) }

    if (!prefs.onboarded) {
        OnboardingScreen()
        return
    }

    if (isEditing) {
        BackHandler { isEditing = false }
        BillEditScreen(billId = editing, defaultMonth = month, onDone = { isEditing = false })
        return
    }

    BackHandler(enabled = tab != Tab.BILLS) { tab = Tab.BILLS }

    Scaffold(
        bottomBar = {
            NavigationBar(containerColor = com.contasdacasa.app.ui.LocalAppColors.current.surface) {
                Tab.entries.forEach { t ->
                    NavigationBarItem(
                        selected = tab == t,
                        onClick = { tab = t },
                        icon = { Icon(t.icon, null) },
                        label = { Text(t.label) },
                        colors = NavigationBarItemDefaults.colors(
                            indicatorColor = GreenLight,
                            selectedIconColor = com.contasdacasa.app.ui.LocalAppColors.current.brandText,
                            selectedTextColor = com.contasdacasa.app.ui.LocalAppColors.current.brandText,
                        ),
                    )
                }
            }
        },
    ) { pad ->
        Box(Modifier.padding(bottom = pad.calculateBottomPadding())) {
            when (tab) {
                Tab.BILLS -> HomeScreen(
                    month = month,
                    onMonthChange = { month = it },
                    onAdd = { editing = null; isEditing = true },
                    onEdit = { editing = it; isEditing = true },
                )
                Tab.CHARTS -> ChartsScreen(month = month, onMonthChange = { month = it })
                Tab.SETTINGS -> SettingsScreen()
            }
        }
    }
}
