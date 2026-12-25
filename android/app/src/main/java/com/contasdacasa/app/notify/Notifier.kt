package com.contasdacasa.app.notify

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.contasdacasa.app.MainActivity
import com.contasdacasa.app.R
import com.contasdacasa.app.data.Bill
import com.contasdacasa.app.data.MonthEntry
import com.contasdacasa.app.data.Payment
import com.contasdacasa.app.data.ddMM
import com.contasdacasa.app.data.money

object Notifier {
    const val CHANNEL_ID = "vencimentos"
    const val CHANNEL_PAYMENTS = "pagamentos"

    fun createChannel(context: Context) {
        val nm = context.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "Vencimento de contas", NotificationManager.IMPORTANCE_HIGH)
                .apply { description = "Avisos de contas perto do vencimento" }
        )
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL_PAYMENTS, "Pagamentos da casa", NotificationManager.IMPORTANCE_DEFAULT)
                .apply { description = "Quando a outra pessoa marca uma conta como paga" }
        )
    }

    fun cancelDue(context: Context, billId: String, month: String) {
        NotificationManagerCompat.from(context).cancel(notificationId(billId, month))
    }

    fun notifyPartnerPaid(context: Context, bill: Bill, payment: Payment) {
        if (!canNotify(context) || !com.contasdacasa.app.data.Settings.value.notifyPartnerPayments) return
        val value = if (payment.amount > 0) " (${money(payment.amount)})" else ""
        val openApp = PendingIntent.getActivity(
            context, 0,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val n = NotificationCompat.Builder(context, CHANNEL_PAYMENTS)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle("✅ ${payment.paidBy} pagou ${bill.name}")
            .setContentText("Conta marcada como paga$value.")
            .setContentIntent(openApp)
            .setAutoCancel(true)
            .build()
        try {
            NotificationManagerCompat.from(context).notify(("pago" + payment.id).hashCode(), n)
        } catch (_: SecurityException) {
        }
    }

    fun notifyTest(context: Context) {
        val n = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle("Teste: os avisos estão funcionando ✅")
            .setContentText("É assim que você vai ser lembrado das contas.")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()
        try {
            NotificationManagerCompat.from(context).notify(1, n)
        } catch (_: SecurityException) {
        }
    }

    fun notificationId(billId: String, month: String): Int = (billId + month).hashCode()

    fun canNotify(context: Context): Boolean {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) return false
        return NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    fun notifyDue(context: Context, entry: MonthEntry, daysLeft: Long) {
        if (!canNotify(context)) return
        val bill = entry.bill
        val id = notificationId(bill.id, entry.month.toString())

        val title = when {
            daysLeft < 0 -> "⚠️ ${bill.name} está vencida"
            daysLeft == 0L -> "${bill.name} vence HOJE"
            daysLeft == 1L -> "${bill.name} vence amanhã"
            else -> "${bill.name} vence em $daysLeft dias"
        }
        val value = if (entry.amount > 0) " · ${money(entry.amount)}" else ""
        val text = "Vencimento ${entry.due.ddMM()}$value (${bill.owner}). Já foi paga?"

        val openApp = PendingIntent.getActivity(
            context, id,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setContentIntent(openApp)
            .setAutoCancel(true)
            .addAction(0, "✅ Já paguei", actionIntent(context, PaymentActionReceiver.ACTION_PAID, entry, id, 1))
            .addAction(0, "Ainda não", actionIntent(context, PaymentActionReceiver.ACTION_NOT_YET, entry, id, 2))
            .build()

        try {
            NotificationManagerCompat.from(context).notify(id, notification)
        } catch (_: SecurityException) {
        }
    }

    private fun actionIntent(context: Context, action: String, entry: MonthEntry, notifId: Int, slot: Int): PendingIntent {
        val intent = Intent(context, PaymentActionReceiver::class.java).apply {
            this.action = action
            putExtra(PaymentActionReceiver.EXTRA_BILL_ID, entry.bill.id)
            putExtra(PaymentActionReceiver.EXTRA_MONTH, entry.month.toString())
            putExtra(PaymentActionReceiver.EXTRA_NOTIF_ID, notifId)
        }
        return PendingIntent.getBroadcast(
            context, notifId * 4 + slot, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}
