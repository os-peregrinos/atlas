// Identificadores das pranchas e das âncoras geográficas. Não contêm o estado da mesa.
export const dessarin = {
  vila:'larico-vermelho', planta:'mapa-larico-vermelho', arredores:'mapa-arredores-larico-vermelho',
  entorno:'arredores-larico-vermelho', regiao:'mapa-vale-dessarin', relevo:'colinas-sumber',
  acessos:{'estrada-cairn':'leste','caminho-de-laricio':'nordeste'}, eixo:'estrada-longa'
};

// Corredores estimados das vias de referência. Não constituem registro de passagem.
export const corredoresEstimados = {
    'campos-dourados/estalagem-bargewright': {
        ambiente: 'Campos e fazendas do Vale Dessarin',
        passagem: [
            [
                -73.008,
                46.138
            ],
            [
                -72.998,
                46.265
            ],
            [
                -72.968,
                46.374
            ],
            [
                -72.95,
                46.431
            ]
        ]
    },
    'elturel/scornubel': {
        ambiente: 'Campos na margem norte do Chionthar',
        passagem: [
            [
                -67.079,
                38.148
            ],
            [
                -66.833,
                38.074
            ],
            [
                -66.588,
                38.029
            ],
            [
                -66.328,
                37.985
            ],
            [
                -66.078,
                37.962
            ],
            [
                -65.859,
                37.94
            ]
        ]
    },
    'fort-tamal/regiao-dragonspear-castle': {
        ambiente: 'Ermo a oeste da Trade Way',
        passagem: [
            [
                -68.141,
                40.432
            ],
            [
                -68.51,
                40.601
            ],
            [
                -68.964,
                40.855
            ],
            [
                -69.389,
                41.095
            ],
            [
                -69.759,
                41.411
            ],
            [
                -70.015,
                41.717
            ]
        ]
    }
};
