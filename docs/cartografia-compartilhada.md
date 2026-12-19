# Cartografia compartilhada

## Fluxo

O adaptador do Foundry carrega MapLibre do pacote. O adaptador Web carrega a mesma versão pelo empacotador. Ambos chamam montarMapa em atlas/mapa.js. Uma instância possui uma superfície, uma câmera contínua, uma busca e um conjunto de controles. O componente devolve a função de descarte. Não monte outro mapa para trocar a hora, o personagem, o piso ou a escala.

O estilo de Toril define as fontes, os filtros e a ordem das camadas. A função graduarDetalhes interpola opacidades a partir dos limites de zoom. O MapLibre recorta a geometria. O traçado de referência, as linhas de aproximação, as plantas e as silhuetas documentadas têm precisões diferentes. O motor mantém as posições desconhecidas sem marcador. A distância exibida na régua é esférica, em pés ou milhas. A distância narrativa continua sendo a registrada na fonte.

## Responsabilidades dos arquivos

- nucleo.js: matemática pura (PES, RAD, distância, deslocamento, planoLocal), validação e busca.
- estilo.js: o único catálogo de fontes e camadas. Nenhum outro arquivo chama addSource ou addLayer.
- camera.js: a única construção do mapa. camadas.js: atualização diferencial das feições e visibilidade.
- arte.js: vocabulário de formas e montagem das feições. texturas.js: o desenho de cada terreno, barranco, cerca, parede e telhado, em funções puras e determinísticas. padroes.js: ladrilhos das terras vistas de longe (florestas, pântanos, areais). legenda.js: um quadro para cada opção, feito da mesma arte e das mesmas camadas do mapa.
- geografia.js: calibração e projeção das pranchas sobre Toril.
- mapa.js: o único renderizador e a interface. viagens.js, campanha-mapa.js e trajetos.js apenas alimentam as fontes do estilo.
- tempo.js: o único controle de tempo (reproduzir, régua e leitura). A campanha principal usa minutos contínuos e as viagens usam os passos do diário; cada projeção define o significado do valor.
- modulo.js, persistencia.js, registros.js e calendario.js: adaptador do Foundry. web.js: adaptador do Web.

O teste testes/arquitetura.test.mjs falha se um adaptador criar mapa, camada, fonte ou estilo próprios, se a matemática voltar a se duplicar ou se o pacote não for um ZIP válido só da versão atual.

## Atualização por cena ou evento

A [skill de cartografia contínua](../.agents/skills/atlas-cartografia-continua/SKILL.md) é a regra de autoria para as duas projeções: viagens da Aventura Solo no Web e episódios/eventos no Foundry. Os adaptadores projetam o recorte autorizado da campanha; ambos reutilizam a arte, a câmera e o estilo do motor. Não confundir a fonte narrativa de uma feição com sua primeira revelação.

## Entrada do motor

- O segundo argumento identifica a campanha e a perspectiva. O mundo padrão é Toril. As preferências ficam no navegador, separadas por campanha e usuário ou ponto de vista.
- O campo locais recebe a projeção v1 dos dossiês e da Linha do Tempo. O evento atlas:atualizar entrega a próxima projeção inteira. O diário continua validando a revisão e o destino.
- O campo viagens recebe o recorte autorizado de pranchas, entradas de trajetória, posições e observações. O evento atlas:viagens traz campanha, perspectiva e viagens. O controle temporal percorre os registros. Os links narrativos voltam ao adaptador.
- A função visao fornece a perspectiva atual dos registros por episódio. O evento atlas:visao invalida essa leitura. Passar voar falso mantém a câmera. Só o adaptador da mesa libera a visão de mestre.
- A camada opcional entidades aceita FeatureCollection em atlas.json. Cada Feature tem um id textual estável, geometry Point, LineString, Polygon ou null e properties com tipo, precisao, fonte e visibilidade publica. Use precisao desconhecida para null. A fonte é obrigatória para uma posição. O pavimento é um inteiro, zero na superfície e negativo no subsolo. As coordenadas são longitude e latitude. Polígonos exigem anéis fechados. Campos extras aceitos são nome, estado, dimensoes, escala, referencia, inicio e fim em texto ou número.
- Para uma atualização isolada, atlas:cena recebe versao 1, mundo, campanha, perspectiva, revisao crescente e dados GeoJSON. A origem precisa coincidir com a sessão. A visibilidade é pública ou a da própria perspectiva. Os produtores filtram o material antes de transmitir. A validação no navegador não substitui controle de acesso.

A projeção de viagens e a de episódios preservam suas semânticas de tempo. Ambas produzem as mesmas fontes vila, rotas, lugares e personagens, com alterações diferenciais por fonte. IDs explícitos têm precedência. Elementos gráficos sem ID são identificados pela classe, referência e ocorrência. Reordenar formas anônimas pode gerar trabalho extra.

## Referências e limites

A geografia pública fica em geografia/toril. O gerador scripts/preparar-atlas-toril.py verifica o pacote de origem. Não publique pranchas de livros, fatos privados, fichas nem transcrições. O perfil de Dessarin reúne âncoras de Larício e corredores estimados. Uma região nova precisa de calibração comprovada. Consulte a planta de Red Larch em Princes of the Apocalypse, p. 21, para a escala de 500 pés. Pavimentos documentados podem coexistir na mesma câmera. Uma planta sem ancoragem permanece na grade local.

## Homologação

Verifique os testes Node, os testes do Web e o ZIP local. Em uma mesa de teste, abra como mestre e como dois jogadores diferentes, compare a névoa e os registros, atualize um trecho sem mover a câmera e revogue a permissão de uma ficha. Confirme a reconexão do MCP, o Calendaria e a reabertura do mundo. A validação simulada não substitui essa etapa.
