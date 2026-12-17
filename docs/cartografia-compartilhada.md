# Cartografia compartilhada

## Responsabilidades

O Atlas é a origem única do motor cartográfico, da interface do mapa, da arte, dos estilos, das legendas, das escalas e da geografia de referência. Foundry e web consomem o mesmo componente; não mantêm renderizadores independentes. A integração de cada plataforma fornece dados e ações externas ao componente.

A campanha principal e as aventuras solo preservam seus próprios registros, cronologias, permissões e estados do mundo. Adaptadores convertem os registros para um contrato cartográfico comum, sem alterar os registros originais. A geografia desconhecida permanece indeterminada. Dados privados não entram no repositório público nem no pacote do módulo.

## Migração

1. Comparar `atlas/mapa.js` e `src/lib/jogos/atlas-navegador.ts` do web, preservando as funcionalidades de ambos.
2. Centralizar estilos, arte e geometria reutilizável no Atlas; parametrizar URLs e remover dependências de localidades e campanhas específicas.
3. Unificar renderização, navegação, ferramentas e controles; manter integrações de plataforma separadas.
4. Adaptar as fontes narrativas ao contrato comum, preservando permissões, atualizações em tempo real e a última revisão válida.
5. Fazer o web consumir o componente do Atlas; eliminar cópias somente após validar a equivalência funcional.
6. Executar testes do Atlas e do web, verificar o pacote Foundry e homologar as duas integrações.

## Critérios de aceitação

- Uma câmera contínua, com transições suaves entre as escalas planetária, macrorregional, regional, local e tática.
- Mesma representação visual e espacial para os mesmos dados em ambas as plataformas.
- Interiores e pavimentos vinculados à localização, quando houver geometria documentada.
- Alterações narrativas independentes por campanha, sem atualização do módulo para mudanças de dados.
- Sem novo repositório, dependência circular ou duplicação manual de recursos.
- Preservação das funcionalidades existentes, créditos, licenças e regras de acesso.

Este documento registra a decisão arquitetural; não declara a migração implementada.
