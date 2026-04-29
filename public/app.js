
let pdfData = null;

let selectionMode = false;
let selectionRect = null;
let startX, startY;
let scale = 2.1;
let currentPage = null;
let currentViewport = null;

let textBlocks = [];
let selectedBlockId = null;

let documentState = {
  pages: [],
  activePageIndex: 0
};
const PAGE_GAP = 24;


fabric.Object.prototype.controls.deleteControl = new fabric.Control({
  x: 0.5,
  y: -0.5,
  offsetY: -10,
  cursorStyle: "pointer",
  mouseUpHandler: function (eventData, transform) {
    const target = transform.target;
    const canvas = target.canvas;
    removeTextBlock(target);
    canvas.requestRenderAll();
  },
  render: function (ctx, left, top) {
    ctx.save();
    ctx.fillStyle = "red";
    ctx.beginPath();
    ctx.arc(left, top, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "white";
    ctx.font = "12px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("X", left, top);
    ctx.restore();
  }
});
const canvas = new fabric.Canvas("canvas");


// upload
document.getElementById("upload").addEventListener("change", async (e) => {
  const file = e.target.files[0];

  const formData = new FormData();
  formData.append("pdf", file);

  await fetch("/upload", {
    method: "POST",
    body: formData
  });

  const reader = new FileReader();

  reader.onload = async function () {
    pdfData = new Uint8Array(this.result);
    textBlocks = [];
    selectedBlockId = null;
    documentState = {
      pages: [],
      activePageIndex: 0
    };
    await renderPDF();
  };

  reader.readAsArrayBuffer(file);
});

// evitar zoom da pagina inteira
document.addEventListener("wheel", function (e) {
  if (e.ctrlKey) {
    e.preventDefault();
  }
}, {
  passive: false
});


// extrair textos do PDF
async function renderPDF() {
  const pdf = await pdfjsLib.getDocument(pdfData).promise;

  // garante que temos um array compatível com o número de páginas
  if (documentState.pages.length !== pdf.numPages) {
    const oldPages = documentState.pages;

    documentState.pages = [];
    for (let i = 0; i < pdf.numPages; i++) {
      documentState.pages.push({
        pageIndex: i,
        page: null,
        viewport: null,
        pageTop: 0,
        blocks: oldPages[i]?.blocks || []
      });
    }
  }

  let maxWidth = 0;
  let currentTop = 0;

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale });

    const pageData = documentState.pages[i - 1];
    pageData.page = page;
    pageData.viewport = viewport;
    pageData.pageTop = currentTop;

    maxWidth = Math.max(maxWidth, viewport.width);
    currentTop += viewport.height + PAGE_GAP;
  }

  canvas.clear();
  canvas.setWidth(maxWidth);
  canvas.setHeight(currentTop);
  canvas.calcOffset();

  // desenhar páginas
  for (const pageData of documentState.pages) {
    await renderPageBackground(pageData);
  }

  // re-adicionar blocos nas posições corretas
  for (const pageData of documentState.pages) {
    for (const obj of pageData.blocks) {
      obj.set({
        left: obj.localLeft ?? obj.left ?? 0,
        top: pageData.pageTop + (obj.localTop ?? 0)
      });
      obj.setCoords();
      canvas.add(obj);
    }
  }
  canvas.requestRenderAll();
}

async function renderPageBackground(pageData) {
  const tempCanvas = document.createElement("canvas");
  const ctx = tempCanvas.getContext("2d");

  tempCanvas.width = pageData.viewport.width;
  tempCanvas.height = pageData.viewport.height;

  await pageData.page.render({
    canvasContext: ctx,
    viewport: pageData.viewport
  }).promise;

  const img = tempCanvas.toDataURL();

  await new Promise((resolve) => {
    fabric.Image.fromURL(img, (bg) => {
      bg.set({
        left: 0,
        top: pageData.pageTop,
        selectable: false,
        evented: false,
        hoverCursor: "default"
      });

      canvas.add(bg);
      canvas.sendToBack(bg);
      resolve();
    });
  });
}

// async function renderPage(index) {
//   const pageData = documentState.pages[index];
//   documentState.activePageIndex = index;

//   const tempCanvas = document.createElement("canvas");
//   const ctx = tempCanvas.getContext("2d");

//   tempCanvas.width = pageData.viewport.width;
//   tempCanvas.height = pageData.viewport.height;

//   await pageData.page.render({
//     canvasContext: ctx,
//     viewport: pageData.viewport
//   }).promise;

//   const img = tempCanvas.toDataURL();

//   fabric.Image.fromURL(img, (bg) => {
//     canvas.clear();

//     canvas.setWidth(bg.width);
//     canvas.setHeight(bg.height);

//     canvas.setBackgroundImage(bg, canvas.renderAll.bind(canvas));

//     // re-adicionar blocos da página
//     pageData.blocks.forEach(obj => {
//       canvas.add(obj);
//     });

//     canvas.renderAll();
//   });
// }


function zoomIn() {
  scale += 0.2;
  renderPDF();
}

function zoomOut() {
  scale = Math.max(0.5, scale - 0.2);
  renderPDF();
}

function enableSelection() {
  selectionMode = true;
}

canvas.on("mouse:down", function (opt) {

  if (!selectionMode) return;
  
  const pointer = canvas.getPointer(opt.e);
  startX = pointer.x;
  startY = pointer.y;

  if (selectionMode) {
    const pageIndex = getPageIndexFromY(pointer.y);
    documentState.activePageIndex = pageIndex;

    selectionRect = new fabric.Rect({
      left: startX,
      top: startY,
      width: 0,
      height: 0,
      fill: "rgba(0, 0, 255, 0.2)",
      selectable: false,
      evented: false
    });
    canvas.add(selectionRect);
  }
});
canvas.on("mouse:move", function (opt) {
  if (!selectionMode || !selectionRect) return;

  const pointer = canvas.getPointer(opt.e);

  selectionRect.set({
    width: pointer.x - startX,
    height: pointer.y - startY
  });

  canvas.renderAll();
});
canvas.on("mouse:wheel", function (opt) {
  const e = opt.e;

  if (!e.ctrlKey) return;

  e.preventDefault();
  e.stopPropagation();

  const delta = e.deltaY;

  if (delta < 0) {
    scale += 0.1;
  } else {
    scale = Math.max(0.5, scale - 0.1);
  }

  renderPDF();
});
canvas.on("mouse:up", async function () {
  if (!selectionMode) return;

  if (selectionMode) {
    selectionMode = false;
    await recognizeSelection();
  }
});

async function recognizeSelection() {
  if (!selectionRect) return;

  const pageData = documentState.pages[documentState.activePageIndex];
  if (!pageData) return;

  const textContent = await pageData.page.getTextContent();
  const selectedTexts = [];

  const localRect = {
    left: Math.min(selectionRect.left, selectionRect.left + selectionRect.width),
    top: Math.min(selectionRect.top, selectionRect.top + selectionRect.height) - pageData.pageTop,
    right: Math.max(selectionRect.left, selectionRect.left + selectionRect.width),
    bottom: Math.max(selectionRect.top, selectionRect.top + selectionRect.height) - pageData.pageTop
  };

  textContent.items.forEach(item => {
    const tx = pdfjsLib.Util.transform(
      pageData.viewport.transform,
      item.transform
    );

    const x = tx[4];
    const y = tx[5];
    const fontSize = Math.sqrt(tx[0] * tx[0] + tx[1] * tx[1]);

    if (
      x >= localRect.left &&
      x <= localRect.right &&
      y >= localRect.top &&
      y <= localRect.bottom
    ) {
      selectedTexts.push({
        text: item.str,
        x,
        y,
        fontSize
      });
    }
  });

  if (selectedTexts.length === 0) {
    canvas.remove(selectionRect);
    selectionRect = null;
    return;
  }

  selectedTexts.sort((a, b) => {
    if (Math.abs(a.y - b.y) > 5) return a.y - b.y;
    return a.x - b.x;
  });

  const lines = [];
  const threshold = 5;

  selectedTexts.forEach(item => {
    let line = lines.find(l => Math.abs(l.y - item.y) < threshold);

    if (!line) {
      line = { y: item.y, items: [] };
      lines.push(line);
    }

    line.items.push(item);
  });

  const minX = Math.min(...selectedTexts.map(t => t.x));
  const maxX = Math.max(...selectedTexts.map(t => t.x));
  const minY = Math.min(...selectedTexts.map(t => t.y));
  const maxY = Math.max(...selectedTexts.map(t => t.y));

  const originalBox = {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY
  };

  lines.sort((a, b) => a.y - b.y);

  let finalText = "";
  let totalFontSize = 0;
  let count = 0;

  lines.forEach((line, lineIndex) => {
    line.items.sort((a, b) => a.x - b.x);

    line.items.forEach((item, i) => {
      if (i > 0) {
        const prev = line.items[i - 1];
        const gap = item.x - prev.x;

        if (gap > item.fontSize * 0.3) {
          finalText += " ";
        }
      }

      finalText += item.text;
      totalFontSize += item.fontSize;
      count++;
    });

    if (lineIndex < lines.length - 1) {
      finalText += "\n";
    }
  });

  const avgFontSize = totalFontSize / count || 16;

  const textObj = new fabric.Textbox(finalText, {
    left: selectionRect.left,
    top: selectionRect.top,
    width: Math.max(120, selectionRect.width || 200),
    fontSize: avgFontSize,
    lineHeight: 1.2,
    fontFamily: "Arial",
    fontWeight: "normal",
    fontStyle: "normal",
    fill: "#000000",
    backgroundColor: null,
    editable: true,
    originX: "left",
    originY: "top",
    textAlign: "left",
    lockScalingY: true,
    lockUniScaling: false,
    hasControls: true
  });
  document.getElementById("btnAL").style.backgroundColor = "#ddd";
  
  let topOffset = 0;
  if (typeof textObj.calcTextHeight === "function") {
    const textHeight = textObj.calcTextHeight();
    const blockHeight = textObj.height;
    topOffset = Math.max(0, (blockHeight - textHeight) / 2);
  }
  textObj.topOffset = topOffset;
  textObj.originalBox = originalBox;

  // coordenadas locais da página
  textObj.pageIndex = documentState.activePageIndex;
  textObj.localLeft = selectionRect.left;

  const id = Date.now();
  textObj.id = id;
  
  canvas.add(textObj);
  canvas.setActiveObject(textObj);
  
  // push apenas uma vez
  pageData.blocks.push(textObj);
  syncBlockPosition(textObj);

  canvas.remove(selectionRect);
  selectionRect = null;
  canvas.renderAll();

  textBlocks.push(textObj);
  updateTextList();
}
function getPageDataByIndex(pageIndex) {
  return documentState.pages.find(p => p.pageIndex === pageIndex) || null;
}

function syncBlockPosition(obj) {
  if (!obj || !obj.pageIndex && obj.pageIndex !== 0) return;

  const pageData = getPageDataByIndex(obj.pageIndex);
  if (!pageData) return;

  obj.localLeft = obj.left;
  obj.localTop = obj.top - pageData.pageTop;
}



function normalizeTextboxScale(obj) {
  if (!obj || obj.type !== "textbox") return;

  const scaleX = obj.scaleX || 1;
  const scaleY = obj.scaleY || 1;

  if (Math.abs(scaleX - 1) > 0.001) {
    obj.set("width", obj.width * scaleX);
    obj.localWidth = obj.width;
  }

  obj.set({
    scaleX: 1,
    scaleY: 1
  });

  if (typeof obj.initDimensions === "function") {
    obj.initDimensions();
  }

  obj.setCoords();
  canvas.requestRenderAll();
}
function normalizeTextScale(obj) {
  if (!obj || obj.type !== "i-text") return;

  const scaleX = obj.scaleX || 1;
  const scaleY = obj.scaleY || 1;

  // Para texto, vamos preservar a tipografia:
  // - largura vira width real
  // - escala volta para 1
  // - altura não deve distorcer os glifos
  if (Math.abs(scaleX - 1) > 0.001) {
    obj.set("width", obj.width * scaleX);
  }

  obj.set({
    scaleX: 1,
    scaleY: 1
  });

  obj.setCoords();

  if (typeof obj.initDimensions === "function") {
    obj.initDimensions();
  }

  canvas.requestRenderAll();
}
canvas.on("object:modified", function (opt) {
  normalizeTextboxScale(opt.target);
  syncBlockPosition(opt.target);
});
canvas.on("object:scaling", function (opt) {
  const obj = opt.target;
  if (!obj || obj.type !== "textbox") return;
  // impede distorção visual enquanto arrasta
  obj.set("scaleY", 1);
});
canvas.on("object:moving", function (opt) {
  syncBlockPosition(opt.target);
});


// exportar
async function exportPDF() {
  const pagesData = documentState.pages.map(page => {
    const texts = page.blocks.map(o => {
      // garante que exporta a posição atual real
      const currentLeft = o.left;
      const currentTop = o.top;

      return {
        text: o.text,
        x: currentLeft,
        y: currentTop - page.pageTop,
        width: o.width,

        fontSize: o.fontSize,
        lineHeight: o.lineHeight,
        fontFamily: o.fontFamily,

        fontWeight: o.fontWeight,
        fontStyle: o.fontStyle,

        align: o.textAlign || "left",
        topOffset: o.topOffset || 0,

        color: parseColor(o.fill),
        backgroundColor: rgbaStringToObj(o.backgroundColor),
        originalBox: o.originalBox || null
      };
    });

    return {
      pageIndex: page.pageIndex,
      canvasWidth: page.viewport.width,
      canvasHeight: page.viewport.height,
      texts
    };
  });

  const res = await fetch("/export", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ pagesData })
  });

  const blob = await res.blob();

  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "editado.pdf";
  link.click();
}


// exportar como imagem (PDF com uma imagem do canvas)
async function exportAsImagePDF() {

  // 🔥 pegar imagem do canvas
  const dataUrl = canvas.toDataURL({
    format: "png",
    multiplier: 2 // melhora qualidade
  });

  // enviar para backend
  const res = await fetch("/export-image-pdf", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      image: dataUrl,
      width: canvas.getWidth(),
      height: canvas.getHeight()
    })
  });

  const blob = await res.blob();

  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "imagem.pdf";
  link.click();
}

function rgbaStringToObj(rgba) {

  console.log("Parsing RGBA color:", rgba);
  if (!rgba) return null;

  const match = rgba.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*(\d*\.?\d+))?\)/);

  if (!match) return null;

  return {
    r: parseInt(match[1]) / 255,
    g: parseInt(match[2]) / 255,
    b: parseInt(match[3]) / 255,
    a: match[4] ? parseFloat(match[4]) : 1
  };
}
function parseColor(color) {

  if (!color) return { r: 0, g: 0, b: 0 };

  // HEX
  if (color.startsWith("#")) {
    const hex = color.slice(1);
    return {
      r: parseInt(hex.substring(0, 2), 16) / 255,
      g: parseInt(hex.substring(2, 4), 16) / 255,
      b: parseInt(hex.substring(4, 6), 16) / 255
    };
  }

  // RGB / RGBA
  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*(\d*\.?\d+))?\)/);

  if (match) {
    return {
      r: parseInt(match[1]) / 255,
      g: parseInt(match[2]) / 255,
      b: parseInt(match[3]) / 255
    };
  }

  return { r: 0, g: 0, b: 0 };
}
function getRGB(color) {
  if (!color) return { r: 0, g: 0, b: 0 };
  // HEX
  if (color.startsWith("#")) {
    const hex = color.slice(1);
    return {
      r: parseInt(hex.substring(0, 2), 16),
      g: parseInt(hex.substring(2, 4), 16),
      b: parseInt(hex.substring(4, 6), 16)
    };
  }

  // RGB / RGBA
  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*(\d*\.?\d+))?\)/);
  if (match) {
    return {
      r: parseInt(match[1]),
      g: parseInt(match[2]),
      b: parseInt(match[3])
    };
  }
  return { r: 0, g: 0, b: 0 };
}

function getPageIndexFromY(y) {
  for (const page of documentState.pages) {
    const top = page.pageTop;
    const bottom = page.pageTop + page.viewport.height;

    if (y >= top && y <= bottom) {
      return page.pageIndex;
    }
  }
  return 0;
}

function getActiveText() {
  const obj = canvas.getActiveObject();
  if (!obj || (obj.type !== "textbox" && obj.type !== "i-text")) return null;
  return obj;
}

function updateStyle() {
  const obj = getActiveText();
  if (!obj) return;

  const fontFamily = document.getElementById("fontFamily").value;
  const fontSize = parseInt(document.getElementById("fontSize").value);
  const lineHeight = parseFloat(document.getElementById("lineHeight").value);
  const color = document.getElementById("textColor").value;

  if (fontFamily) obj.set("fontFamily", fontFamily);
  if (fontSize) obj.set("fontSize", fontSize);
  if (lineHeight) obj.set("lineHeight", lineHeight);
  if (color) obj.set("fill", color);

  canvas.renderAll();
}

function toggleBold() {
  const obj = getActiveText();
  if (!obj) return;

  obj.set("fontWeight", obj.fontWeight === "bold" ? "normal" : "bold");
  canvas.renderAll();
  if (obj.fontWeight === "bold") {
    document.getElementById("btnB").style.backgroundColor = "#ddd";
  } else {
    document.getElementById("btnB").style.backgroundColor = "#fff";
  }
}
function toggleItalic() {
  const obj = getActiveText();
  if (!obj) return;

  obj.set("fontStyle", obj.fontStyle === "italic" ? "normal" : "italic");
  canvas.renderAll();
  if (obj.fontStyle === "italic") {
    document.getElementById("btnI").style.backgroundColor = "#ddd";
  } else {
    document.getElementById("btnI").style.backgroundColor = "#fff";
  }
}
function toggleUnderline() {
  const obj = getActiveText();
  if (!obj) return;

  obj.set("underline", !obj.underline);
  canvas.renderAll();
  if (obj.underline) {
    document.getElementById("btnU").style.backgroundColor = "#ddd";
  } else {
    document.getElementById("btnU").style.backgroundColor = "#fff";
  }
}

function setAlignLeft() {
  const obj = getActiveText();
  if (!obj) return;
  obj.set("textAlign", "left");
  canvas.requestRenderAll();
  if (obj.textAlign === "left") {
    document.getElementById("btnAC").style.backgroundColor = "#fff";
    document.getElementById("btnAR").style.backgroundColor = "#fff";
    document.getElementById("btnAL").style.backgroundColor = "#ddd";
  } else {
    document.getElementById("btnAL").style.backgroundColor = "#fff";
  }
}
function setAlignCenter() {
  const obj = getActiveText();
  if (!obj) return;
  obj.set("textAlign", "center");
  canvas.requestRenderAll();
  if (obj.textAlign === "center") {
    document.getElementById("btnAL").style.backgroundColor = "#fff";
    document.getElementById("btnAR").style.backgroundColor = "#fff";
    document.getElementById("btnAC").style.backgroundColor = "#ddd";
  } else {
    document.getElementById("btnAC").style.backgroundColor = "#fff";
  }
}
function setAlignRight() {
  const obj = getActiveText();
  if (!obj) return;
  obj.set("textAlign", "right");
  canvas.requestRenderAll();
  if (obj.textAlign === "right") {
    document.getElementById("btnAL").style.backgroundColor = "#fff";
    document.getElementById("btnAC").style.backgroundColor = "#fff";
    document.getElementById("btnAR").style.backgroundColor = "#ddd";
  } else {
    document.getElementById("btnAR").style.backgroundColor = "#fff";
  }
}

canvas.on("selection:created", syncUI);
canvas.on("selection:updated", syncUI);

function syncUI() {
  const obj = getActiveText();
  if (!obj) return;

  document.getElementById("fontSize").value = obj.fontSize || "";
  document.getElementById("lineHeight").value = obj.lineHeight || "";

  selectedBlockId = obj.id;
  updateTextList();
}

function updateTextList() {
  const list = document.getElementById("textList");

  list.innerHTML = "";

  textBlocks.forEach(obj => {
    const item = document.createElement("div");

    item.className = "text-item";
    if (obj.id === selectedBlockId) {
      item.classList.add("active");
    }

    item.innerText = obj.text.slice(0, 30) || "Texto";

    item.onclick = () => {
      selectedBlockId = obj.id;

      canvas.setActiveObject(obj);
      canvas.renderAll();

      updateTextList();
    };

    list.appendChild(item);
  });
}

function removeTextBlock(obj) {
  // remove do canvas
  canvas.remove(obj);

  // remove da lista
  textBlocks = textBlocks.filter(item => item.id !== obj.id);

  // limpar seleção se necessário
  if (selectedBlockId === obj.id) {
    selectedBlockId = null;
  }

  updateTextList();
  canvas.renderAll();
}

function rgbToHex(r, g, b) {
  return "#" + [r, g, b]
    .map(x => x.toString(16).padStart(2, "0"))
    .join("");
}

const range = document.getElementById('bgAlfaRange');
const number = document.getElementById('bgAlfa');

// Quando move a bolinha, atualiza o número
range.addEventListener('input', (e) => {
  number.value = e.target.value;
});

// Quando digita o número, move a bolinha
number.addEventListener('input', (e) => {
  range.value = e.target.value;
});

function applyBackground() {
  const obj = getActiveText();
  if (!obj) return;

  const { r, g, b } = getRGB(document.getElementById("backgroundColor").value);
  const a = (document.getElementById("bgAlfa").value || 100) / 100;

  console.log("Applying background color:", { r, g, b, a });

  obj.set("backgroundColor", `rgba(${r}, ${g}, ${b}, ${a})`);
  canvas.renderAll();
}
