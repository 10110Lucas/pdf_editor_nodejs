# 🧾 PDF Editor (Node.js + Express + Fabric.js + PDF.js + pdf-lib)

Um editor de PDF estilo **Canva**, desenvolvido com foco em **edição visual precisa**, extração inteligente de texto e exportação em PDF editável.

---
## 🚀 Demonstração de funcionalidades

### ✅ Já implementado

- 📤 Upload de PDF
- 📄 Renderização de múltiplas páginas (canvas contínuo)
- 🔍 Zoom (botões + Ctrl + Scroll)
- 🧠 Seleção manual com extração inteligente de texto
- ✍️ Criação de blocos editáveis
- 🎨 Estilização completa de texto:
  - Fonte
  - Tamanho
  - Cor
  - Line height
  - Negrito / Itálico / Sublinhado
  - Alinhamento (left / center / right)
  - Cor de fundo com transparência
- 🧱 Sistema de blocos:
  - Lista lateral sincronizada
  - Seleção ativa
  - Remoção segura
- 📐 Redimensionamento sem distorção (usando `Textbox`)
- 📄 Suporte a múltiplas páginas
- 🎯 Posicionamento preciso (canvas → PDF)
- 🧠 Correção de baseline com métricas reais de fonte

---
## 📤 Exportação

### 📝 1. PDF editável (via `pdf-lib`)

- Texto real (não imagem)
- Suporte a múltiplas linhas
- Alinhamento correto
- Fontes embutidas (TTF)
- Suporte a:
  - bold / italic
  - cor de texto
  - fundo com transparência
- Correção de baseline (ascender/descender)
- Conversão precisa de coordenadas

---
### 🖼️ 2. PDF como imagem (fallback)

- Fidelidade visual 100%
- Usa `canvas.toDataURL`
- Ideal para casos complexos

---
## 🧠 Solução para texto original do PDF

Como PDFs não permitem remoção simples de texto existente:

👉 O sistema implementa **substituição visual real**

- Detecta bounding box do texto original
- Desenha um retângulo branco por cima
- Insere o novo texto editado

✔ Resultado:
- texto antigo deixa de ser visível  
- não é mais selecionável  
- aparência profissional  

---
## 🏗️ Stack utilizada

### Frontend
- Fabric.js
- PDF.js

### Backend
- Node.js
- Express
- pdf-lib
- fontkit

---
## 📁 Estrutura do projeto

```
project/
├── public/
│   ├── index.html
│   ├── app.js
│   └── styles.css
│
├── src/
│   └── server.js
│
├── fonts/
│   ├── Arial-Regular.ttf
│   ├── Arial-Bold.ttf
│   ├── Arial-Italic.ttf
│   └── Arial-BoldItalic.ttf
│
├── uploads/
└── package.json
```

---
## ⚙️ Como instalar e rodar

```
npm install
npm start
```

---
## ▶️ Abra no navegador:
```
http://localhost:3000
```


## 🔤 Fontes (IMPORTANTE)

Adicione arquivos `.ttf` em:
```
/fonts
```

### Exemplo (Windows)

Local para importar as fontes para funcionar no prjeto:
```
C:\Windows\Fonts
```

Arquivos:

- **Arial**.ttf → `Arial-Regular.ttf`
- **Arialbd**.ttf → `Arial-Bold.ttf`
- **Ariali**.ttf → `Arial-Italic.ttf`
- **Arialbi**.ttf → `Arial-BoldItalic.ttf`

---
### ⚠️ Limitações
- Não remove texto original (apenas cobre)
- Pode falhar em layouts complexos
- Sem OCR
- Sem sistema de layers
- Sem snap inteligente

---
### 🧭 Roadmap
#### 🔥 Prioridade
- Snap inteligente
- Sistema de layers
- Melhor detecção de parágrafos
#### 🧠 Avançado
- Edição direta (click-to-edit)
- OCR
- Undo / Redo
- Agrupamento de elementos
- Exportação por página

---
### 💡 Arquitetura
- Canvas único com páginas empilhadas
- Cada bloco mantém:
  - posição global
  - posição local (por página)
- Exportação reconstrói coordenadas por página
- Fontes são embutidas dinamicamente

---
### 🧪 Casos de uso
- Edição de contratos PDF
- Preenchimento de documentos
- Alteração de textos existentes
- Criação de templates

----
### 🤝 Contribuição
Pull requests são bem-vindos.

---
### 📜 Licença

MIT