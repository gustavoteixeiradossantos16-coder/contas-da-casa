package com.contasdacasa.app.data

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

data class Prefs(
    val myName: String = "",
    val people: List<String> = emptyList(),
    val householdCode: String? = null,
    val onboarded: Boolean = false,
    val notifyHour: Int = 9,
    val daysBefore: Int = 2,
    val notifyOnDueDay: Boolean = true,
    val notifyOverdue: Boolean = true,
    val notifyPartnerPayments: Boolean = true,
)

object Settings {
    private lateinit var sp: SharedPreferences
    private val _prefs = MutableStateFlow(Prefs())
    val prefs: StateFlow<Prefs> = _prefs
    val value: Prefs get() = _prefs.value

    @Synchronized
    fun init(context: Context) {
        if (::sp.isInitialized) return
        sp = context.applicationContext.getSharedPreferences("config", Context.MODE_PRIVATE)
        _prefs.value = read()
    }

    private fun read() = Prefs(
        myName = sp.getString("myName", "") ?: "",
        people = (sp.getString("people", "") ?: "").split("\n").filter { it.isNotBlank() },
        householdCode = sp.getString("householdCode", null),
        onboarded = sp.getBoolean("onboarded", false),
        notifyHour = sp.getInt("notifyHour", 9),
        daysBefore = sp.getInt("daysBefore", 2),
        notifyOnDueDay = sp.getBoolean("notifyOnDueDay", true),
        notifyOverdue = sp.getBoolean("notifyOverdue", true),
        notifyPartnerPayments = sp.getBoolean("notifyPartnerPayments", true),
    )

    @Synchronized
    fun update(change: (Prefs) -> Prefs) {
        val p = change(_prefs.value)
        sp.edit()
            .putString("myName", p.myName)
            .putString("people", p.people.joinToString("\n"))
            .putString("householdCode", p.householdCode)
            .putBoolean("onboarded", p.onboarded)
            .putInt("notifyHour", p.notifyHour)
            .putInt("daysBefore", p.daysBefore)
            .putBoolean("notifyOnDueDay", p.notifyOnDueDay)
            .putBoolean("notifyOverdue", p.notifyOverdue)
            .putBoolean("notifyPartnerPayments", p.notifyPartnerPayments)
            .apply()
        _prefs.value = p
    }

    // Estado interno da sincronização (não aparece na tela).
    var syncCursor: Long
        get() = sp.getLong("syncCursor", 0L)
        set(v) { sp.edit().putLong("syncCursor", v).apply() }
}
