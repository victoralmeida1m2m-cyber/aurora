# AURORA Studio 2.0 — editor visual

Branch experimental, separada da main. Abra o Studio pela URL de preview da branch ou sirva index.html por HTTP.

## Edição
- Conteúdo: nome, capítulos, títulos, descrição, narrativa e ordem.
- Design: 15 opções de fontes de título/texto, 6 paletas, cores individuais, escala, tracking e intensidade de sombra. Fontes externas têm fallback local.
- Botões: História e Ação com estilos independentes (contorno, sólido, cápsula, vidro, texto, relevo), preenchimento, texto, borda e tamanho. Rótulo e posicionamento por capítulo. Desktop e celular independentes. Ative o modo mover para arrastar na prévia, ou use a grade/controles de posição.
- Mídia: URL de imagem, upload de imagem otimizado, URL de vídeo e envio direto de MP4 de até 50 MiB. O vídeo é validado no navegador e persistido em IndexedDB. Recomenda-se MP4 H.264.

## Exportação
A prévia completa e o HTML exportado usam o mesmo gerador de experiência com as configurações de design. Os MP4 locais são incorporados ao HTML exportado; limite de 150 MiB de vídeos locais por exportação, com tamanho final maior devido ao Base64. Mídias por URL continuam externas. Fontes Google exigem conexão e possuem alternativas. A prévia completa usa URLs de Blob temporárias.

## Limites
Não há backend, upload para nuvem, autenticação nem cobrança. Projetos são locais (localStorage) e MP4 são locais (IndexedDB), vinculados ao navegador/origem. Limpar dados do site apaga os projetos locais; exporte antes. Não há sincronização entre dispositivos. A Vercel fornece prévia da branch; não há publicação automática dos sites dos clientes.

O AURORA original permanece na main e em experience.html. VESPER e Refúgio continuam disponíveis como modelos de teste.
