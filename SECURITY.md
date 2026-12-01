# Segurança da VagaPronta

## Como avisar sobre uma falha

Se você encontrar uma falha de segurança ou de privacidade, envie um e-mail para **contato.vagapronta@gmail.com** com:

- o que acontece e como reproduzir;
- a versão da extensão (em `chrome://extensions`);
- se possível, a sugestão de correção.

Por favor, **não abra uma issue pública** antes da correção: isso protege quem já usa a extensão. A resposta inicial é dada em até 7 dias.

## Compromissos

1. **Sem servidor de dados.** A extensão não envia dados pessoais para nenhum servidor da VagaPronta. Os dados ficam em `chrome.storage.local`, no computador da pessoa.
2. **Sem envio automático.** A extensão preenche formulários, mas nunca clica em "Enviar" no lugar da pessoa.
3. **Sem leitura de e-mails.** No Gmail, o código só procura a janela de escrever e o clique em "Enviar".
4. **Sem código remoto.** Todo o código executado está neste repositório; não há `eval` nem scripts carregados da internet.
5. **Sem rastreamento.** Não há anúncios, estatísticas ou rastreadores. Se um dia houver estatísticas de uso, elas serão anônimas, opcionais e anunciadas antes.
6. **Permissões mínimas.** Cada permissão tem uma razão explicada na [política de privacidade](docs/privacidade.html). Nenhuma permissão nova será adicionada sem aparecer no histórico de versões.
7. **Mudança de dono.** Se o projeto for vendido ou passar para outra pessoa, isso será avisado aqui e dentro da extensão antes de qualquer atualização.

## Únicas exceções de dados fora do computador

| O quê | Para onde | Por quê |
| --- | --- | --- |
| Contador de candidaturas (datas e códigos numéricos, sem dados pessoais) | Conta Google da pessoa, pela sincronização do próprio Chrome | Manter o limite do plano correto entre computadores |
| E-mail e pagamento, só de quem compra um plano | ExtensionPay e Stripe | Processar o pagamento; a VagaPronta não recebe dados de cartão |
