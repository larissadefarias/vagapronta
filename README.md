# VagaPronta

**Candidaturas de emprego preenchidas em 1 clique, com seus dados guardados só no seu computador.**

A VagaPronta é uma extensão para o Google Chrome que preenche formulários de candidatura na Gupy, Vagas.com, LinkedIn, Catho, InfoJobs, Indeed, Sólides e Jobbol, anexa seu currículo e aprende suas respostas para as próximas vagas.

![Formulário preenchido pela VagaPronta](docs/img/tela-preencher.png)

## Por que confiar na VagaPronta

Uma extensão que lida com currículo, CPF e registro profissional precisa ser transparente. Por isso:

| Compromisso | Como você confere |
| --- | --- |
| **Seus dados não saem do seu computador.** Não existe servidor da VagaPronta recebendo dados. | O código não faz nenhuma chamada de rede. Veja [Como conferir](#como-conferir-você-mesmo) abaixo. |
| **Nunca envia candidatura sozinha.** Ela preenche; o clique em "Enviar" é sempre seu. | Procure no código por `.submit(`: não existe. A extensão nunca clica em botões de envio. |
| **Não lê seus e-mails.** No Gmail, ela só anexa o currículo no e-mail que você mandou abrir. | Arquivo [`extensao/gmail.js`](extensao/gmail.js), com menos de 130 linhas comentadas. |
| **Não vende nem compartilha dados.** | Não há código de anúncios, rastreamento ou estatísticas. |
| **Nenhum código vem de fora.** Tudo o que a extensão executa está neste repositório. | Sem `eval`, sem scripts carregados da internet. |
| **Só acorda em páginas de candidatura.** Funciona em qualquer site de vagas sem ativar nada, mas em lojas, bancos e redes sociais fica quieta. Só aprende respostas nos sites onde você usou "Preencher". | Função `looksLikeJobPage` em [`extensao/content.js`](extensao/content.js). Para desligar num site: clique direito → "Desativar / reativar a VagaPronta neste site". |
| **Você controla tudo.** Backup, correção e exclusão dos dados a qualquer momento. | Configurações → Backup e privacidade. |
| **Código aberto.** Qualquer pessoa pode ler, auditar e sugerir melhorias. | Este repositório, sob a licença AGPL-3.0. |

### Como conferir você mesmo

Baixe este repositório e rode, na pasta `extensao`:

```bash
# Chamadas de rede: as únicas duas leem o currículo já guardado no navegador (endereços "data:")
grep -n "fetch(\|XMLHttpRequest\|WebSocket\|sendBeacon" *.js

# Código carregado de fora ou montado na hora: nenhum resultado
grep -n "eval(\|new Function\|import(" *.js

# Envio automático de formulários: nenhum resultado
grep -n "\.submit(" *.js
```

As permissões pedidas estão em [`extensao/manifest.json`](extensao/manifest.json) e são explicadas uma a uma na [política de privacidade](docs/privacidade.html).

> **Atenção:** a versão publicada na Chrome Web Store é gerada a partir deste código. Se um dia isso mudar, este aviso será atualizado.

## O que ela faz

- Preenche nome, contato, endereço, pretensão salarial, registro profissional e outros dados.
- Anexa o currículo e os certificados quando o site pede.
- Responde perguntas comuns: disponibilidade, CNH, idiomas, anos de experiência e outras.
- **Aprende sozinha:** o que você responde num site fica guardado para as próximas vagas (pode ser desligado).
- Envia o currículo para recrutadores pelo Gmail, com a mensagem pronta.
- Organiza o histórico de candidaturas, com status e exportação para planilha.
- Uma área de vaga no plano grátis; 2 áreas no Plus e até 5 no Turbo (ex.: Enfermagem e Estágio em TI), cada uma com seu currículo. O Turbo tem candidaturas ilimitadas.

| Plano | Candidaturas | Áreas de vaga | Preço |
| --- | --- | --- | --- |
| Grátis | 10 por mês | 1 | R$ 0 |
| VagaPronta Plus | até 30 por mês | 2 | R$ 9,90/mês (lançamento) |
| VagaPronta Turbo | ilimitadas | até 5 | R$ 16,90/mês (lançamento) |

Os planos pagos são assinaturas mensais: cancele quando quiser, em 1 clique, e continue usando até o fim do mês pago.

## Instalar

A VagaPronta estará em breve na **Chrome Web Store**.

## Estrutura do código

| Arquivo | Função |
| --- | --- |
| `manifest.json` | Permissões e sites onde a extensão funciona |
| `content.js` | Botão nos sites de vagas, preenchimento, aprendizado e histórico |
| `gmail.js` | Anexa o currículo no e-mail aberto pela extensão |
| `background.js` | Menu do botão direito, abertura do Gmail e número no ícone |
| `common.js` | Perfil, planos, contador e montagem do e-mail |
| `data.js` | Áreas de vaga, perguntas frequentes, certificados e backup |
| `forms.js`, `options.*`, `onboarding.*` | Telas de configurações e de boas-vindas |
| `geo.js`, `cidades.js` | Distância entre a sua cidade e a da vaga, calculada no computador |
| `privacy.html` | Política de privacidade |

## Mascote

<img src="docs/img/mascote/duo-falando.png" alt="Duá, o mascote da VagaPronta" width="160" align="right">

O **Duá** é um tamanduá-bandeira com o crachá da VagaPronta. Ele aparece no site e nos vídeos da marca. As poses ficam em [`docs/img/mascote/`](docs/img/mascote/): falando, piscando, surpreso, comemorando, pensando e apontando.

## Créditos

Lista de municípios com coordenadas: [kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros) (licença MIT), com dados do IBGE.

## Segurança

Encontrou uma falha de segurança? Veja [SECURITY.md](SECURITY.md). Por favor, não abra uma issue pública para falhas de segurança.

## Licença

[GNU AGPL-3.0](LICENSE). Você pode ler, estudar, modificar e redistribuir o código. Quem distribuir uma versão modificada precisa manter o código aberto sob a mesma licença. O nome e o logo "VagaPronta" não fazem parte da licença do código.

A VagaPronta é independente e não tem ligação com Gupy, Vagas.com, LinkedIn, Catho, InfoJobs ou Google.
