package com.contasdacasa.app.notify

import android.content.Context
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import com.contasdacasa.app.data.Repository
import com.contasdacasa.app.data.Settings
import com.contasdacasa.app.sync.SyncManager
import java.time.Duration
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.YearMonth
import java.util.concurrent.TimeUnit


object ReminderChecker {
    /**
     * Para cada conta não paga, manda no máximo um aviso de cada tipo:
     *  - "antes": quando faltam X dias (configurável) (ou menos, se o celular ficou desligado)
     *  - "hoje":  no dia do vencimento
     *  - "atraso": depois que venceu
     */
    fun run(context: Context) {
        Settings.init(context)
        Repository.init(context)
        val cfg = Settings.value
        val today = LocalDate.now()
        val current = YearMonth.from(today)
        val prefs = context.getSharedPreferences("lembretes", Context.MODE_PRIVATE)
        val sent = prefs.getStringSet("enviados", emptySet())!!.toMutableSet()
        val data = Repository.data.value

        for (month in listOf(current.minusMonths(1), current, current.plusMonths(1))) {
            for (entry in data.entriesFor(month)) {
                if (entry.paid) continue
                val days = entry.daysLeft(today)
                val kind = when {
                    days in 1..cfg.daysBefore -> "antes"
                    days == 0L && cfg.notifyOnDueDay -> "hoje"
                    days < 0 && cfg.notifyOverdue -> "atraso"
                    else -> null
                } ?: continue
                val key = "${entry.bill.id}|${entry.month}|$kind"
                if (sent.add(key)) Notifier.notifyDue(context, entry, days)
            }
        }

        // Limpa registros antigos (mais de 3 meses).
        val oldest = current.minusMonths(3)
        sent.removeAll { k ->
            runCatching { YearMonth.parse(k.split("|")[1]).isBefore(oldest) }.getOrDefault(true)
        }
        prefs.edit().putStringSet("enviados", sent).apply()
    }
}

class ReminderWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        // Baixa primeiro o que o outro celular marcou, para não avisar conta que já foi paga.
        runCatching { SyncManager.syncNow(applicationContext) }
        ReminderChecker.run(applicationContext)
        return Result.success()
    }
}

object ReminderScheduler {
    /** Verificação diária no horário escolhido (padrão 9h). */
    fun schedule(context: Context, replace: Boolean = false) {
        Settings.init(context)
        val now = LocalDateTime.now()
        var next = now.toLocalDate().atTime(Settings.value.notifyHour, 0)
        if (!next.isAfter(now)) next = next.plusDays(1)
        val request = PeriodicWorkRequestBuilder<ReminderWorker>(1, TimeUnit.DAYS)
            .setInitialDelay(Duration.between(now, next))
            .build()
        WorkManager.getInstance(context)
            .enqueueUniquePeriodicWork(
                "lembretes_diarios",
                if (replace) ExistingPeriodicWorkPolicy.CANCEL_AND_REENQUEUE else ExistingPeriodicWorkPolicy.KEEP,
                request,
            )
    }

    /** Verifica agora (ao abrir o app ou salvar uma conta). */
    fun checkNow(context: Context) {
        WorkManager.getInstance(context).enqueueUniqueWork(
            "checar_agora", ExistingWorkPolicy.REPLACE,
            OneTimeWorkRequestBuilder<ReminderWorker>().build(),
        )
    }
}
