# Guia de desenvolvimento do Atlas

## Cartografia contínua por cena ou evento

- Antes de registrar, importar ou revisar cena ou evento com efeito espacial, aplique a [skill de cartografia contínua](.agents/skills/atlas-cartografia-continua/SKILL.md). A regra vale para as projeções da Aventura Solo Web e do Foundry; os dados permanecem na campanha.

## Responsabilidades

- Apenas mudanças estruturais ou funcionais justificam uma nova versão do módulo. Novos lugares, posições, informações e correções dentro do contrato vigente são dados da campanha. Propague essas mudanças em tempo real sem recompilar, reinstalar ou reiniciar o Atlas. Preserve a última versão válida quando a fonte estiver inconsistente.

- Escreva em português brasileiro. Preserve identificadores de APIs externas, GeoJSON e arquivos exigidos pelo Foundry.
- Mantenha a matemática e a validação em atlas/nucleo.js sem depender de DOM, Foundry, Toril ou D&D. O renderizador compartilhado fica em atlas/mapa.js. A integração da mesa fica em modulo.js e persistencia.js.
- O estilo e a geografia de Toril pertencem ao Atlas, em atlas/estilo.js e geografia/toril. O Web consome diretamente o motor. O calendário ativo pertence ao Calendaria. Consultar datas históricas nunca altera o relógio.
- O repositório da campanha é a fonte canônica. A extensão v1 associa um ID de local à sua primeira revelação no episódio indicado. Use o histórico do JSON para localizar a data na Linha do Tempo. Divergências bloqueiam a projeção. Confira a transcrição, a cronologia e o dossiê antes de fixar informações.
- Nunca grave personagens, registros privados, credenciais ou transcrições no repositório público, no ZIP ou nos testes. Use dados fictícios para testes de unidade.
- Registros (NPCs, itens, documentos e demais dossiês) vêm de registros.mjs e ficam só em diários do mundo: um do mestre com tudo e um por personagem, com o jogador dono da ficha (ou o usuário indicado por nome em `observadores`, vindo do arquivo local do foundry-mcp, nunca do repositório) como observador e acesso padrão nenhum. O jogador recebe apenas as entradas de histórico dos acontecimentos de que o personagem participou, nunca a visão geral nem o estado do mestre. Teste o filtro com dados fictícios em testes/registros.test.mjs.
- Contrato de registros v2 (registros.mjs): cada ficha leva o nome que o grupo conhece no capítulo gravado (`nomes` do almanaque); o jogador nunca recebe o nome verdadeiro antes da revelação, e o mestre vê os dois (`conhecido_como`). Combates levam os segmentos até o capítulo (quando, onde, quem lutou, desfecho) e cada personagem recebe só os de que participou. `herois` traz por personagem os capítulos vividos, o caminho a pé das rotas e as batalhas. A Página do Herói lê a ficha viva e os itens do ator só quando quem consulta é o mestre ou o dono da ficha.
- Missões, pistas, escritos, relatos do passado e o quadro de investigação ficam no painel próprio (atlas/missoes.js, com a parte pura em atlas/investigacao.js), irmão do Diário e montado do mesmo códice. O almanaque do capítulo pode trazer `escritos` (palavras de um documento, com `leitores`) e, em cada pista, `item` (documento ou objeto de que ela saiu), `trecho` (palavras exatas, quando o item tem texto) e `missoes`. Texto e trecho só chegam a quem leu, e registros.mjs recusa item que ainda não apareceu, documento lido sem trecho e trecho que não está no texto conhecido até o capítulo.
- O mapa da campanha (pontos, áreas, árvores, trechos e eventos) vem de campanha/cartografia/rotas/epNN.json e epNN-eventos.json e viaja dentro do mesmo diário de cada visão: o mestre recebe tudo e cada personagem só os trechos de que participou, os pontos que visitou ou conhece e os eventos de que participou. Árvores são ilustrativas e ficam só onde a transcrição descreve vegetação. Trechos estimados levam a base escrita e linha tracejada quando previstos.
- Fontes e camadas só existem em atlas/estilo.js (nenhum addSource ou addLayer fora dele); a matemática geográfica (PES, RAD, planoLocal, distância) só em nucleo.js. testes/arquitetura.test.mjs impõe essas regras.
- O Atlas mantém a arte compartilhada em atlas/arte.js e atlas/estilo.js. Câmera, camadas e ferramentas são únicas. Não copie estilos para adaptadores. Os testes de integração devem usar o mesmo componente nos dois clientes.
- O cenário (copas, colinas, pastos, cercas, edificações ao longe) só entra no mapa por descrição da transcrição, com a passagem em `base`, e aparece conforme os trechos do personagem passam dentro de `visao_pes`. Nunca invente rio, barranco ou plantação que o texto não cite; o formato já os comporta (vocabulário em TERRENOS, AREAS, LINHAS, PAREDES e COBERTURAS de atlas/arte.js). Um tipo novo exige desenho próprio em atlas/texturas.js, camada em atlas/estilo.js e quadro em atlas/legenda.js; a legenda mostra sempre todas as opções e os testes cobram as três partes.
- Toda silhueta do mapa precisa representar uma coisa real e nunca vazar para dentro de outra: sem construções, campos, currais, cercas, pastos, colinas ou árvores sobrepostos. Cormanthor não é redesenhada: o Toril GIS já traz a silhueta; só árvores isoladas na borda. Rode validar_cenario.py na campanha antes de publicar.
- Distâncias da campanha usam pés e milhas, nunca metros ou quilômetros. Trechos sem tempo ou distância na fonte são estimados pelas regras de viagem do D&D 5.5e e marcados como estimativa, com a base escrita.
- Em GeoJSON use longitude antes de latitude. Geometria indeterminada é null. Menção, conhecimento anterior e visita têm significados diferentes. Não deduza trajetórias nem posições sem evidência.

## Entrega

1. Valide com node --test testes/*.test.mjs. Teste o site e o MCP quando o contrato mudar.
2. Atualize a versão e a URL de download em atlas/module.json. Execute node preparar.mjs no Windows com Node 24.
3. Confira o manifesto na raiz do ZIP, os créditos, a lista de arquivos, a integridade do pacote e a ausência de dados da mesa. Mantenha em pacotes/ só o ZIP da versão atual e confira que ele abre como ZIP de verdade (zipfile.ZipFile), nunca um tar renomeado.
4. Verifique abertura e fechamento da janela, sincronização com e sem alteração, permissões, relógio e reabertura do mundo. Diferencie testes simulados de homologação na mesa.
