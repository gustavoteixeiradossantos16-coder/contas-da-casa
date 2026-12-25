# Backend (Supabase)

| Arquivo | O que faz |
|---|---|
| `migrations/…_sync_schema.sql` | Tabelas `households` / `records` e as RPCs `create_household` e `sync` |
| `migrations/…_web_push.sql` | Inscrições Web Push, controle de avisos já enviados e RPCs de registro |
| `migrations/…_cron.sql` | `pg_cron` chamando a função `lembretes` a cada 15 minutos |
| `functions/lembretes/` | Edge Function (Deno) que calcula os vencimentos e envia os Web Push |

## Configurar um projeto novo

1. Rode as migrations (`supabase db push` ou cole no SQL Editor), trocando os marcadores do arquivo de cron.
2. Gere as chaves VAPID: `npx web-push generate-vapid-keys`.
3. Guarde as chaves no schema privado (nunca no repositório):
   ```sql
   insert into private.config(key, value) values
     ('vapid_public',  '<CHAVE_PUBLICA>'),
     ('vapid_private', '<CHAVE_PRIVADA>'),
     ('vapid_subject', 'mailto:voce@exemplo.com');
   ```
4. Publique a função: `supabase functions deploy lembretes`.
5. Coloque a URL do projeto, a chave publicável e a chave VAPID pública em `web/js/config.js`
   e em `android/app/src/main/java/com/contasdacasa/app/sync/Sync.kt`.
