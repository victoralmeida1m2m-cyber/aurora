# Homologação funcional do Aurora Studio 6.0.3

15 de dezembro de 2026 · Candidato aurora-6.0.3-rc · Ambiente isolado Linux

O editor foi exercitado com projetos temporários no Chrome 159.0.8154.59 e no Firefox 162.0 para desktop. O arquivo index.html testado corresponde ao objeto Git `21d6f277ab762f88a62e7d77808c84647c6dec8d`. A base anterior foi `85bc95f32802e87b023b43352021d085f43df45a`.

## Evidências de aceitação

| Área | Cenários aprovados | Ambiente |
| --- | --- | --- |
| Edição | Texto, forma, ordem, desfazer, refazer, duplicar página, reabrir, exportar PNG e JPG | Chrome e Firefox |
| Interface | Marca, sete painéis, menu expandido e recolhido, busca, capa e persistência da galeria em larguras de 1.024 a 1.920 px | Chrome e Firefox |
| Recuperação | Cópia preservando o original e detecção de escrita conflitante em outra aba | Chrome e Firefox |
| Projeto extenso | 100 páginas, 2.060 objetos, 80 na primeira página, backup, reabertura e limite de páginas | Chrome e Firefox |
| Mídia | MP4 H.264, reprodução em cena clássica e livre, sinal de áudio decodificado via Web Audio, volume a 35%, pausa e retomada | Chrome e Firefox |
| Prévia e portabilidade | Pausa ao sair de cena, retorno silencioso, MP4 idêntico no HTML e ZIP, reimportação do backup | Chrome e Firefox |
| Campanha de vídeo | Quatro arquivos do repositório com áudio AAC, backup de cerca de 46 MB restaurado, comparação byte a byte do ZIP e PNG de 1.080 × 1.350 px | Chrome e Firefox |
| PDF | Quatro páginas em orientação retrato, tamanho conferido com pdfinfo | Chrome |
| Regressão | 16 testes de estabilidade, sintaxe, 12 casos de sobreposição e 12 especificações de movimento | Node.js |

## Correções desta rodada

- A prévia e o HTML exportado pausam os vídeos livres fora da área visível. O retorno começa sem som. A prévia silencia a mídia do editor.
- O editor reutiliza as miniaturas que continuam válidas ao trocar de página. O tempo de troca varia conforme a carga da máquina.
- O carregamento da UnifrakturCook solicita o peso 700 e outras 16 famílias respeitam os limites de peso publicados. As escolhas do projeto são mantidas.

## Repetição

Use Node.js 24, Python 3, unzip, poppler-utils, PulseAudio, Puppeteer Core 24.35.0 e navegadores com suporte a H.264 e AAC. Defina CHROME_BIN e FIREFOX_BIN com os caminhos dos executáveis. Rode na raiz do repositório em Linux com saída de áudio disponível, inclusive virtual.

```bash
set -e
node tests/release-unit.mjs
node --test tests/stability-603.mjs
for engine in chrome firefox
do
  for mode in media classic heavy large workspace editing
  do
    node tests/acceptance-603.mjs "$engine" "$mode"
  done
done
```

## Limites da homologação

O teste automatizado mediu o sinal digital com saída virtual. A inspeção de PDF conferiu tamanho e quantidade de páginas. A bateria não incluiu escuta em caixas físicas, comparação visual pixel a pixel, Safari, aparelhos móveis ou projetos privados. Acessar um endereço de prévia usa armazenamento próprio do navegador. Para levar mídias a outro domínio, use o backup completo .aurora e preserve o original.

A promoção à produção depende das verificações do commit no GitHub Actions indicadas em [SAAS-READINESS.md](SAAS-READINESS.md). A operação comercial continua pendente de autenticação, isolamento entre contas, persistência em nuvem, cobrança e demais requisitos do documento.
