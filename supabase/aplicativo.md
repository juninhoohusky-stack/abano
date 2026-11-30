# Ligar os avisos no celular

Tudo é feito no painel do Supabase. **Nenhuma chave precisa ser copiada ou colada:** o servidor cria as chaves sozinho e guarda no Vault.

Enquanto estes passos não forem feitos, o site funciona normalmente e mostra "Os avisos no celular ficam disponíveis em breve".

## 1. Rodar o SQL
1. Abra o Supabase, vá em **SQL Editor** e crie uma consulta nova.
2. Cole todo o conteúdo de `supabase/avisos_celular.sql` e clique em **Run**.
3. As três primeiras linhas do resultado devem mostrar **ok**. "Chaves de envio" ainda mostra **AGUARDANDO A FUNÇÃO**, e é normal.

## 2. Publicar a função de envio
1. No menu, abra **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Nome: `enviar-avisos` (exatamente assim).
3. Apague o exemplo, cole todo o conteúdo de `supabase/functions/enviar-avisos/index.ts` e publique (**Deploy**).
4. Abra a função, vá em **Settings** (ou **Details**) e **desligue** "Verify JWT" (pode aparecer como "Enforce JWT Verification"). Salve.

É seguro desligar: a função só atende quem tem a senha que fica no Vault, e quem chama é só o banco.

## 3. Conferir
Espere 1 a 2 minutos e rode de novo o SQL do passo 1. As quatro linhas devem mostrar **ok**.

## 4. Testar no seu celular
1. Instale o Abanô seguindo `abano.com.br/aplicativo.html`.
2. Abra pelo ícone, entre na conta, vá em **Minha conta → Avisos no celular** e toque em **Ligar avisos**.
3. Toque em **Enviar aviso de teste**, feche o Abanô e espere até 1 minuto.

## Se não chegar
- "Chaves de envio" continua AGUARDANDO: confira o nome da função e se "Verify JWT" está desligado. Veja também **Edge Functions → enviar-avisos → Logs**.
- Está tudo ok, mas não chega: confira se o modo Não perturbe está desligado e se as notificações do Abanô estão permitidas nos ajustes do celular.

## Desligar tudo em uma emergência
No SQL Editor:

    select cron.unschedule(jobid) from cron.job where jobname in ('abano-push', 'abano-push-resumo');

Para religar, rode `avisos_celular.sql` de novo.
