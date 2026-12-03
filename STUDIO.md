# AURORA Studio 2.2 — Creative Control

Editor manual, desktop, sem IA e sem novos serviços pagos. Mantém a interface em três painéis. Os projetos existentes continuam no armazenamento local.

- Conteúdo: duplicar capítulos, reordenar e editar textos. Links internos acompanham a reordenação.
- Menu de projeto: duplicar, salvar/importar backup .aurora e excluir com confirmação. Importação cria uma cópia nova, sem sobrescrever outros projetos.
- Histórico: desfazer/refazer alterações do projeto durante a sessão, limitado a 30 entradas e 16 milhões de caracteres de snapshots. Ctrl+Z e Ctrl+Shift+Z fora dos campos de texto. Exclusão integral do projeto não é desfeita. Mídias necessárias ao histórico não são descartadas durante a sessão.
- Layout: 6 composições (original, cinema, editorial, invertido, central e minimal), deslocamento independente de título, descrição, identificador e marca, guias de centro e logotipo PNG.
- Botões: ação original, link HTTP/HTTPS externo ou navegação para capítulo.
- Mídia: reutilização de fotos e vídeos vinculados a projetos existentes; brilho, contraste, saturação, temperatura (sépia) e desfoque por cena.
- Motion: presets de entrada, duração, atraso, zoom e pan em imagens estáticas. Respeita preferência por movimento reduzido.
- Exportação HTML/ZIP: mantém os recursos acima, com adaptação básica para telas menores. Posicionamento livre é desktop. Logo no cabeçalho; se deslocado em um capítulo, aparece também naquela cena.
- Backup contém dados do projeto e MP4 locais (até 50 MB cada, 150 MB no total, arquivo de backup até 220 MB). Imagens importadas como data URLs são preservadas; URLs externas e recursos dos modelos continuam dependentes de seus endereços. Importação exige espaço local disponível.
- Limitações: armazenamento local, não há login, sincronização, IA ou publicação automática; a biblioteca de mídias reutiliza arquivos vinculados a projetos, não é um armazenamento independente. Histórico não persiste após fechar/recarregar o editor. Limites do navegador continuam válidos.

Validação: sintaxe JS do editor/exportador, referências de controles, dados de layout/motion/filtros/links no HTML gerado, sanitização de importação e remapeamento de capítulos. Testes interativos completos em navegador ainda necessários.
