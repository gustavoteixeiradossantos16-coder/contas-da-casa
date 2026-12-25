package com.contasdacasa.app.notify

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.core.app.NotificationManagerCompat
import com.contasdacasa.app.data.Repository
import java.time.YearMonth

/** Trata os botões "Já paguei" e "Ainda não" da notificação. */
class PaymentActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        com.contasdacasa.app.data.Settings.init(context)
        Repository.init(context)
        val billId = intent.getStringExtra(EXTRA_BILL_ID) ?: return
        val month = intent.getStringExtra(EXTRA_MONTH)?.let { YearMonth.parse(it) } ?: return
        val notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 0)

        when (intent.action) {
            ACTION_PAID -> {
                val bill = Repository.data.value.bills.firstOrNull { it.id == billId }
                if (bill != null) {
                    Repository.markPaid(billId, month, bill.amount)
                    Toast.makeText(context, "${bill.name} marcada como paga ✅", Toast.LENGTH_SHORT).show()
                }
            }
            ACTION_NOT_YET -> {
                Toast.makeText(context, "Ok! Vou lembrar de novo.", Toast.LENGTH_SHORT).show()
            }
        }
        NotificationManagerCompat.from(context).cancel(notifId)
    }

    companion object {
        const val ACTION_PAID = "com.contasdacasa.app.ACTION_PAID"
        const val ACTION_NOT_YET = "com.contasdacasa.app.ACTION_NOT_YET"
        const val EXTRA_BILL_ID = "billId"
        const val EXTRA_MONTH = "month"
        const val EXTRA_NOTIF_ID = "notifId"
    }
}
