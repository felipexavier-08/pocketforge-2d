# PocketForge 2D

Game Engine 2D mobile-first e compatível com PC construída com React, TypeScript, Vite, Tailwind CSS e Matter.js.

## Recursos

- **Cena 2D & Hierarquia de Nós**: `CharacterBody2D`, `StaticBody`, `Area2D`, `Sprite2D`, `Label2D`, botões na cena, Gizmos táteis (40×40px), Snap to Grid (8/16/32px), Trava de Eixo e Pinch-to-Zoom multi-toque.
- **Física 2D Realista (Matter.js)**: gravidade ajustável/invertível, coyote time, jump buffer, pulo duplo, plataformas one-way e móveis, camadas/máscaras de colisão e debug visual.
- **Folha de Eventos + Linguagem Natural Offline (PT-BR)**: gatilhos, condições e ações estilo GDevelop com tradutor PT-BR que cruza automaticamente os nós da fase atual e destaca campos incertos.
- **Sprite Studio Integrado**: editor de pixel art, animação por frames e importação de imagens/spritesheets.
- **Mobile-First & Tela Cheia**: gavetas deslizantes para Árvore e Inspetor no mobile, controles virtuais configuráveis, modo Tela Cheia na engine e Player Standalone em Nova Aba (`?play=1`) com trava automática de orientação paisagem/retrato.

## Desenvolvimento Local

```bash
npm install
npm run dev
```

## Build de Produção

```bash
npm run build
npm run preview
```
