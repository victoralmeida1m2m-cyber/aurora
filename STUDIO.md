# AURORA Studio 2.0.2

Editor no-code separado do site principal. Projetos permanecem armazenados no navegador.

- No celular, imagem/vídeo ficam em uma área própria, acima dos textos. Enquadramento sem corte por padrão, com opção de preencher e ajustar o foco. O tamanho da área acompanha as dimensões reais da mídia. Títulos não usam hifenização automática.
- Exportar HTML: incorpora os MP4 locais e valida a quantidade de bytes codificados; tenta reprodução pelo endereço de dados e, em caso de falha, por Blob. Há controle manual de reprodução.
- Exportar ZIP: inclui index.html e os MP4 locais em media/video-01.mp4 etc. Extraia e hospede os arquivos juntos, mantendo a estrutura. URLs externas e fontes externas continuam dependendo da conexão.
- O visualizador de documentos do iPhone pode não permitir reproduzir um MP4 dentro de um HTML único. A opção recomendada para clientes é publicar o pacote em HTTP/HTTPS e compartilhar o link.
- Limites: 50 MB por MP4, 150 MB de vídeos locais por exportação. Recomenda-se H.264, yuv420p, MP4 com faststart. Não há conversão automática de codec.
- Não há upload na nuvem, autenticação, publicação automática de clientes ou sincronização entre dispositivos. Preserve os dados do site no navegador; limpar o armazenamento apaga os projetos locais.

A main e os cenários originais do AURORA foram preservados.
