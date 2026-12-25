package com.contasdacasa.app.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files
import java.time.YearMonth

/** Servidor falso com as mesmas regras da função sync do Supabase. */
private class FakeServer {
    data class Row(val kind: String, val data: JSONObject, val updatedAt: Long, var seq: Long)
    val rows = mutableMapOf<String, Row>()
    var seq = 0L

    fun sync(since: Long, records: List<Pair<String, JSONObject>>): Pair<List<Pair<String, JSONObject>>, Long> {
        for ((kind, data) in records) {
            val key = kind + ":" + data.getString("id")
            val u = data.getLong("updatedAt")
            val ex = rows[key]
            if (ex == null || ex.updatedAt < u) rows[key] = Row(kind, JSONObject(data.toString()), u, ++seq)
        }
        val out = rows.values.filter { it.seq > since }.sortedBy { it.seq }
        return out.map { it.kind to JSONObject(it.data.toString()) } to (out.maxOfOrNull { it.seq } ?: since)
    }
}

/** Um "celular": arquivo próprio + cursor próprio. */
private class Device(val name: String, val server: FakeServer) {
    val file: File = Files.createTempFile("dados-$name", ".json").toFile().also { it.delete() }
    var cursor = 0L

    fun <T> use(block: () -> T): T {
        Repository.initForTest(file)
        return block()
    }

    fun sync(): List<Payment> = use {
        val pending = Repository.pendingRecords()
        val (incoming, c) = server.sync(cursor, pending.map { it.kind to it.json })
        Repository.markPushed(pending)
        val newPayments = Repository.mergeRemote(incoming)
        cursor = c
        newPayments
    }
}

class SyncLogicTest {
    private val dec = YearMonth.of(2026, 12)

    private fun bill(id: String, name: String, amount: Double = 100.0) =
        Bill(id, name, amount, 10, "Casa", "Energia", dec, null)

    @Test
    fun twoPhonesStayInSync() {
        val server = FakeServer()
        val a = Device("a", server)
        val b = Device("b", server)

        a.use {
            Repository.upsertBill(bill("luz", "Luz"))
            Repository.upsertBill(bill("agua", "Água", 80.0))
            Repository.markPaid("luz", dec, 120.0)
        }
        a.sync()
        assertTrue("nada pendente depois de sincronizar", a.use { Repository.pendingRecords().isEmpty() })

        b.use { Repository.upsertBill(bill("cartao", "Cartão")) }
        val newForB = b.sync()
        assertEquals(1, newForB.size) // pagamento da luz é novo para B

        b.use {
            val d = Repository.data.value
            assertEquals(3, d.entriesFor(dec).size)
            assertEquals(120.0, d.payment("luz", dec)!!.amount, 0.001)
            // B desmarca a luz e apaga a água
            Repository.unmarkPaid("luz", dec)
            Repository.deleteBill("agua")
        }
        b.sync()

        val newForA = a.sync()
        assertTrue(newForA.isEmpty())
        a.use {
            val d = Repository.data.value
            assertNull("luz desmarcada no outro celular", d.payment("luz", dec))
            assertEquals(listOf("Cartão", "Luz"), d.entriesFor(dec).map { it.bill.name }.sorted())
        }

        // Depois que tudo assenta, os dois celulares têm os mesmos dados
        a.sync(); b.sync()
        val aView = a.use { Repository.data.value.entriesFor(dec).map { it.bill.name to it.paid }.toSet() }
        val bView = b.use { Repository.data.value.entriesFor(dec).map { it.bill.name to it.paid }.toSet() }
        assertEquals(aView, bView)
    }

    @Test
    fun latestEditWins() {
        val server = FakeServer()
        val a = Device("a", server)
        val b = Device("b", server)
        a.use { Repository.upsertBill(bill("net", "Internet")) }
        a.sync(); b.sync()

        b.use { Repository.upsertBill(Repository.data.value.bills.first().copy(amount = 90.0)) }
        Thread.sleep(5)
        a.use { Repository.upsertBill(Repository.data.value.bills.first().copy(amount = 110.0)) }
        b.sync() // B envia primeiro (mais antigo)
        a.sync() // A envia depois (mais novo) e deve vencer
        b.sync()
        assertEquals(110.0, a.use { Repository.data.value.bills.first().amount }, 0.001)
        assertEquals(110.0, b.use { Repository.data.value.bills.first().amount }, 0.001)
    }

    @Test
    fun localChangeDuringSyncIsNotLost() {
        val server = FakeServer()
        val a = Device("a", server)
        a.use { Repository.upsertBill(bill("gas", "Gás")) }
        val pending = a.use { Repository.pendingRecords() }
        // muda de novo antes de confirmar o envio
        a.use { Repository.upsertBill(Repository.data.value.bills.first().copy(name = "Gás encanado")) }
        a.use { Repository.markPushed(pending) }
        assertFalse(a.use { Repository.pendingRecords().isEmpty() })
    }

    @Test
    fun dataSurvivesReopen() {
        val server = FakeServer()
        val a = Device("a", server)
        a.use { Repository.upsertBill(bill("aluguel", "Aluguel", 1500.0)); Repository.markPaid("aluguel", dec, 1500.0) }
        val again = a.use { Repository.data.value }
        a.use { } // reabre o arquivo
        assertEquals(again.bills, a.use { Repository.data.value.bills })
        assertEquals(1, a.use { Repository.pendingRecords().size } - 1) // bill + payment pendentes
    }
}
