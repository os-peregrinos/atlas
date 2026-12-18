# Os Peregrinos | Atlas

Atlas para o Foundry VTT. O primeiro mapa é Toril, com 1.401 localidades, busca e navegação a partir de Hillsfar. A distribuição disponível é a 0.13.0. A versão 0.13.0 está disponível para teste na mesa. A homologação no Foundry real está pendente.

Quando o Calendaria está ativo, o cabeçalho acompanha a data e a hora do mundo. O Atlas não altera o relógio nem importa notas.

## Instalação

Na configuração do Foundry, abra Módulos, escolha Instalar módulo e cole esta URL no campo Manifest URL.

```text
https://raw.githubusercontent.com/os-peregrinos/atlas/main/atlas/module.json
```

Ative o módulo no mundo. Como mestre, abra Atlas na aba Cenas ou use Alt + T. A macro de script equivalente é `game.modules.get("atlas").api.abrir()`.

Para instalação manual, extraia [atlas-0.13.0.zip](pacotes/atlas-0.13.0.zip) em `Data/modules/atlas`. O arquivo `module.json` deve ficar diretamente nessa pasta.

## Sincronização inicial

No site, abra o Atlas da campanha e escolha **Exportar para o Foundry**. Na janela do módulo, clique em **Importar** e selecione o JSON. Confira o nome da campanha e a quantidade de locais. A importação substitui a cópia operacional inteira. Uma posição indeterminada aparece na lista sem criar um marcador.

O primeiro registro é criado pelo mestre no diário **Atlas · Cartografia**. A interface de mestre e a API usam o mesmo registro. Se necessário, dê à conta de integração acesso de observador somente nesse diário para consultar ou de proprietário para atualizar. Mantenha o acesso padrão desativado.

A API do módulo expõe `consultar()` e `sincronizar(dados, revisao)`. A revisão rejeita cópias desatualizadas, sem garantir uma transação entre duas sessões simultâneas. Evite duas importações simultâneas. A integração não escreve no repositório da campanha.

## Conteúdo ao vivo

Novos locais e alterações de informações dentro do contrato vigente não exigem atualizar o módulo. O serviço local usa acompanhar.mjs para acompanhar o atlas, os dossiês e a Linha do Tempo. O site recebe as projeções válidas e o MCP pode sincronizá-las com o diário do mundo quando o acompanhamento estiver autorizado e ativo. A importação manual continua disponível para uso sem a conexão.

## Desenvolvimento

Use Node 24 e execute `npm install --ignore-scripts` no Atlas. Com `node preparar.mjs --recursos`, sirva a pasta atlas por HTTP e abra previa.html. Para gerar uma prévia local sem atualizar o pacote publicado, use `node preparar.mjs --previa`. Execute `npm test`. Após homologar, atualize a versão e a URL do manifesto e rode `node preparar.mjs` no Windows.

O Web importa o componente de atlas/web.js e entrega a geografia do Atlas por uma rota estática. Mantenha os dois checkouts lado a lado. Veja [o contrato e a integração](docs/cartografia-compartilhada.md).

A cartografia é pública. Não inclua dados privados da campanha nos arquivos distribuídos. O registro operacional fica em um diário do mundo com acesso padrão desativado.

## Créditos

Base adaptada de [Toril GIS](https://www.geospatial-grimoire.com/worlds/toril/gis/) de Yaroslav Vasyunin, Geospatial Grimoire, com seleção e simplificação de camadas pelo gerador do Atlas. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) para o material disponibilizado sob essa licença. Conteúdo de fã não oficial. Partes do material são propriedade da Wizards of the Coast LLC. Sem patrocínio ou aprovação da Wizards. MapLibre GL JS e Noto Sans incluem suas licenças no pacote.
