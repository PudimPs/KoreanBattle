# Korean Battle — projeto Android

Jogo para aprender Hangul escrevendo com o dedo. O jogo inteiro está em `www/index.html`
(um único arquivo com imagens e sons embutidos) e funciona offline.

## Jeito mais fácil de gerar o APK (sem instalar nada)

1. Crie uma conta gratuita em https://github.com e um repositório novo (pode ser privado).
2. Envie todos os arquivos desta pasta para o repositório (botão "Add file" > "Upload files",
   arraste tudo, inclusive a pasta `.github`).
3. Abra a aba **Actions**. O fluxo "Gerar APK" roda sozinho (leva uns 5 a 8 minutos).
   Se não rodar, clique em "Gerar APK" > "Run workflow".
4. Quando terminar, abra a execução e baixe **KoreanBattle-apk** (um .zip com `app-debug.apk`).
5. Passe o `app-debug.apk` para o celular e instale. No Android pode ser preciso permitir
   "instalar apps de fontes desconhecidas" para o navegador ou gerenciador de arquivos.

## Jeito local (Android Studio)

```
npm install
npx cap add android
npx cap sync android
npx cap open android      # no Android Studio: Build > Build APK(s)
```

## Mexer no jogo

O código-fonte está em `fonte/`:

- `jamo.js` — letras, sons, modelos de traço e os 5 dias (fases) tirados dos PDFs
- `recognizer.js` — reconhecimento da escrita com o dedo
- `game.js` — telas, batalha, monstros, animações, XP
- `index.src.html` — visual (CSS) e estrutura
- `assets/` e `audio/` — imagens e sons

Depois de editar, rode `python3 fonte/build.py www/index.html` para regerar o `www/index.html`.
