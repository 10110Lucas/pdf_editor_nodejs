const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const { PDFDocument, rgb } = require("pdf-lib");
const fontkit = require("@pdf-lib/fontkit");

const app = express();

const uploadsPath = path.join(__dirname, "../uploads");
const publicPath = path.join(__dirname, "../public");

if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath);
}

const upload = multer({ dest: uploadsPath });

app.use(express.static(publicPath));
app.use(express.json({ limit: "50mb" }));

let storedPdf = null;

// =====================
// FONTES
// =====================
const FONT_DIR = path.join(__dirname, "../fonts");

const fontMap = {
  Arial: {
    normal: path.join(FONT_DIR, "Arial-Regular.ttf"),
    bold: path.join(FONT_DIR, "Arial-Bold.ttf"),
    italic: path.join(FONT_DIR, "Arial-Italic.ttf"),
    boldItalic: path.join(FONT_DIR, "Arial-BoldItalic.ttf"),
  },
};

// =====================
// UPLOAD
// =====================
app.post("/upload", upload.single("pdf"), (req, res) => {
  storedPdf = req.file.path;
  res.json({ ok: true });
});

// =====================
// EXPORT PDF EDITÁVEL
// =====================
app.post("/export", async (req, res) => {
  if (!storedPdf) return res.status(400).send("Sem PDF");

  const { pagesData } = req.body;

  const existingPdfBytes = fs.readFileSync(storedPdf);
  const pdfDoc = await PDFDocument.load(existingPdfBytes);

  pdfDoc.registerFontkit(fontkit);

  const pages = pdfDoc.getPages();
  const fontCache = {};

  function getFontKey(family, variant) {
    return `${family}-${variant}`;
  }

  async function loadFont(family, variant) {
    const key = getFontKey(family, variant);
    if (fontCache[key]) return fontCache[key];

    const fontPath = fontMap[family]?.[variant];
    if (!fontPath || !fs.existsSync(fontPath)) {
      throw new Error(`Fonte não encontrada: ${family} ${variant}`);
    }

    const fontBytes = fs.readFileSync(fontPath);
    const font = await pdfDoc.embedFont(fontBytes);
    fontCache[key] = font;
    return font;
  }

  function pickVariant(t) {
    const isBold = t.fontWeight === "bold";
    const isItalic = t.fontStyle === "italic";

    if (isBold && isItalic) return "boldItalic";
    if (isBold) return "bold";
    if (isItalic) return "italic";
    return "normal";
  }

  for (const pageData of pagesData) {
    const page = pages[pageData.pageIndex];
    if (!page) continue;

    const pdfWidth = page.getWidth();
    const pdfHeight = page.getHeight();

    const scaleX = pdfWidth / pageData.canvasWidth;
    const scaleY = pdfHeight / pageData.canvasHeight;

    for (const t of pageData.texts) {
      const variant = pickVariant(t);
      const font = await loadFont(t.fontFamily || "Arial", variant);

      const fontSize = (t.fontSize || 16) * scaleY;
      const metrics = getFontMetrics(font, fontSize);

      const lines = String(t.text || "").split("\n");
      const lineStep = (t.lineHeight || 1.2) * fontSize;

      const x = t.x * scaleX;

      // topOffset é um pequeno ajuste vindo do Fabric para compensar o “topo visual”
      const topOffset = (t.topOffset || 0) * scaleY;

      // topo visual do bloco no PDF
      const boxTop = pdfHeight - (t.y * scaleY) - topOffset;

      // baseline da primeira linha
      const firstBaselineY = boxTop - metrics.ascent;

      // 🧱 COBRIR TEXTO ORIGINAL
      // if (t.originalBox) {

      //   const boxX = t.originalBox.x * scaleX;
      //   const boxY = pdfHeight - (t.originalBox.y * scaleY);

      //   const boxWidth = t.originalBox.width * scaleX;
      //   const boxHeight = t.originalBox.height * scaleY;

      //   page.drawRectangle({
      //     x: boxX,
      //     y: boxY - boxHeight,
      //     width: boxWidth,
      //     height: boxHeight,
      //     color: rgb(1, 1, 1) // branco
      //   });
      // }

      // fundo
      if (t.backgroundColor && (t.backgroundColor.a ?? 1) > 0) {
        const bg = t.backgroundColor;

        const blockHeight =
          lines.length * lineStep;

        page.drawRectangle({
          x,
          y: boxTop - blockHeight,
          width: t.width * scaleX,
          height: blockHeight,
          color: normalizeColor(bg),
          opacity: Math.min(1, Math.max(0, bg.a ?? 1))
        });
      }

      // texto
      lines.forEach((line, i) => {
        const textWidth = font.widthOfTextAtSize(line, fontSize);

        let drawX = x;
        if (t.align === "center") {
          drawX = x + ((t.width * scaleX) - textWidth) / 2;
        } else if (t.align === "right") {
          drawX = x + ((t.width * scaleX) - textWidth);
        }

        page.drawText(line, {
          x: drawX,
          y: firstBaselineY - (i * lineStep),
          size: fontSize,
          font,
          color: normalizeColor(t.color)
        });
      });
    }
  }

  const pdfBytes = await pdfDoc.save();
  const outputPath = path.join(uploadsPath, "editado.pdf");
  fs.writeFileSync(outputPath, pdfBytes);

  res.download(outputPath);
});
function getFontMetrics(font, fontSize) {
  const raw = font?.embedder?.font;

  if (raw?.unitsPerEm) {
    const upm = raw.unitsPerEm;

    const ascent = ((raw.ascent ?? 0) / upm) * fontSize;
    const descent = (Math.abs(raw.descent ?? 0) / upm) * fontSize;
    const lineGap = ((raw.lineGap ?? 0) / upm) * fontSize;

    return {
      ascent,
      descent,
      lineGap,
      lineHeight: ascent + descent + lineGap
    };
  }

  // fallback seguro
  const h = font.heightAtSize(fontSize);

  return {
    ascent: h * 0.78,
    descent: h * 0.22,
    lineGap: 0,
    lineHeight: h
  };
}

function clamp01(v) {
  return Math.min(1, Math.max(0, v ?? 0));
}

function normalizeColor(c) {
  if (!c) return rgb(0, 0, 0);

  const normalize = (v) => (v > 1 ? v / 255 : v);

  return rgb(
    clamp01(normalize(c.r)),
    clamp01(normalize(c.g)),
    clamp01(normalize(c.b))
  );
}

// =====================
// EXPORT COMO IMAGEM
// =====================
app.post("/export-image-pdf", async (req, res) => {
  const { image, width, height } = req.body;

  const base64Data = image.replace(/^data:image\/png;base64,/, "");
  const imgBuffer = Buffer.from(base64Data, "base64");

  const pdfDoc = await PDFDocument.create();
  const pngImage = await pdfDoc.embedPng(imgBuffer);

  const page = pdfDoc.addPage([width, height]);

  page.drawImage(pngImage, {
    x: 0,
    y: 0,
    width,
    height,
  });

  const pdfBytes = await pdfDoc.save();

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", "attachment; filename=imagem.pdf");

  res.send(pdfBytes);
});

app.listen(3000, () => {
  console.log("http://localhost:3000");
});
