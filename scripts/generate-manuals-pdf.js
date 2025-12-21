const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const colors = {
  ink: '#0f172a',
  accent: '#d97706',
  muted: '#4b5563',
  grid: '#e5e7eb',
};

// Función para limpiar emojis y caracteres especiales problemáticos
function cleanText(text) {
  if (!text) return '';

  // Reemplazar emojis con texto equivalente
  const emojiMap = {
    '📚': '[MANUAL]',
    '📋': '[INDICE]',
    '🎯': '[OBJETIVO]',
    '🔐': '[ACCESO]',
    '🏠': '[INICIO]',
    '📦': '[PEDIDOS]',
    '➕': '[NUEVO]',
    '👥': '[CLIENTES]',
    '💵': '[PRECIOS]',
    '👨‍🍳': '[COCINA]',
    '📊': '[PRODUCCION]',
    '👤': '[USUARIOS]',
    '⚙️': '[CONFIG]',
    '❓': '[FAQ]',
    '👋': '[BIENVENIDO]',
    '📅': '[FECHAS]',
    '🔑': '[CODIGO]',
    '📱': '[WHATSAPP]',
    '⏰': '[ESPERA]',
    '🍳': '[COCINA]',
    '✅': '[OK]',
    '❌': '[NO]',
    '⚠️': '[ATENCION]',
    '💡': '[TIP]',
    '📞': '[CONTACTO]',
    '🎉': '[FELIZ]',
    '🏪': '[REVENTA]',
    '💸': '[EGRESOS]',
    '💰': '[ARQUEOS]',
    '🏗️': '[ARQUITECTURA]',
    '🗄️': '[BASE_DATOS]',
    '🔧': '[MANTENIMIENTO]',
    '🛡️': '[SEGURIDAD]',
    '📝': '[NOTAS]',
    '🥩': '',
    '🍖': '',
    '🥓': '',
    '🍗': '',
    '🥬': '',
    '🎁': '',
    '✏️': '[EDITAR]',
    '🗑️': '[ELIMINAR]',
    '⏸️': '[PAUSAR]',
    '👔': '',
    '👨‍💼': '',
    '👨‍💻': '',
    '🟢': '(Verde)',
    '🟡': '(Amarillo)',
    '🟠': '(Naranja)',
    '🔴': '(Rojo)',
  };

  let cleaned = text;
  for (const [emoji, replacement] of Object.entries(emojiMap)) {
    cleaned = cleaned.replace(new RegExp(emoji, 'g'), replacement);
  }

  // Remover otros emojis que no están en el mapa
  cleaned = cleaned.replace(/[\u{1F300}-\u{1F9FF}]/gu, '');

  return cleaned;
}

// Parsear markdown simple a líneas estructuradas
function parseMarkdown(content) {
  const lines = content.split('\n');
  const parsed = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Headers
    if (line.startsWith('# ')) {
      parsed.push({ type: 'h1', text: line.substring(2).trim() });
    } else if (line.startsWith('## ')) {
      parsed.push({ type: 'h2', text: line.substring(3).trim() });
    } else if (line.startsWith('### ')) {
      parsed.push({ type: 'h3', text: line.substring(4).trim() });
    } else if (line.startsWith('#### ')) {
      parsed.push({ type: 'h4', text: line.substring(5).trim() });
    }
    // Horizontal rule
    else if (line.trim() === '---') {
      parsed.push({ type: 'hr' });
    }
    // Checkbox
    else if (line.trim().startsWith('✅') || line.trim().startsWith('❌')) {
      parsed.push({ type: 'checkbox', text: line.trim() });
    }
    // Bullet list
    else if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
      parsed.push({ type: 'bullet', text: line.trim().substring(2), indent: 0 });
    }
    // Numbered list
    else if (/^\d+\.\s/.test(line.trim())) {
      const match = line.trim().match(/^\d+\.\s(.+)/);
      if (match) {
        parsed.push({ type: 'numbered', text: match[1], indent: 0 });
      }
    }
    // Bold
    else if (line.trim().startsWith('**') && line.trim().endsWith('**')) {
      parsed.push({ type: 'bold', text: line.trim().replace(/^\*\*/, '').replace(/\*\*$/, '') });
    }
    // Blockquote
    else if (line.trim().startsWith('> ')) {
      parsed.push({ type: 'blockquote', text: line.trim().substring(2) });
    }
    // Table separator (skip)
    else if (line.trim().startsWith('|---') || line.trim().startsWith('| ---')) {
      continue;
    }
    // Table row
    else if (line.trim().startsWith('|')) {
      const cells = line.split('|').map(c => c.trim()).filter(c => c);
      parsed.push({ type: 'table', cells });
    }
    // Code block
    else if (line.trim().startsWith('```')) {
      parsed.push({ type: 'code-marker' });
    }
    // Empty line
    else if (line.trim() === '') {
      parsed.push({ type: 'blank' });
    }
    // Regular paragraph
    else {
      parsed.push({ type: 'text', text: line.trim() });
    }
  }

  return parsed;
}

function generatePDF(markdownPath, outputPath) {
  return new Promise((resolve, reject) => {
    try {
      const content = fs.readFileSync(markdownPath, 'utf8');
      const parsed = parseMarkdown(content);

      const doc = new PDFDocument({
        size: 'A4',
        margin: 50,
        layout: 'portrait',
        bufferPages: true
      });

      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      let isFirstPage = true;
      let tableRows = [];
      let inTable = false;
      let isTableHeader = true;

      parsed.forEach((item, index) => {
        // Check if we need a new page
        if (doc.y > doc.page.height - 100 && item.type !== 'h1') {
          doc.addPage();
        }

        switch (item.type) {
          case 'h1':
            if (!isFirstPage) {
              doc.addPage();
            }
            isFirstPage = false;
            doc.fillColor(colors.accent)
               .font('Helvetica-Bold')
               .fontSize(24)
               .text(cleanText(item.text), { align: 'left' });
            doc.moveDown(0.5);
            break;

          case 'h2':
            doc.moveDown(0.8);
            doc.fillColor(colors.ink)
               .font('Helvetica-Bold')
               .fontSize(18)
               .text(cleanText(item.text));
            doc.moveDown(0.3);
            break;

          case 'h3':
            doc.moveDown(0.5);
            doc.fillColor(colors.ink)
               .font('Helvetica-Bold')
               .fontSize(14)
               .text(cleanText(item.text));
            doc.moveDown(0.2);
            break;

          case 'h4':
            doc.moveDown(0.3);
            doc.fillColor(colors.ink)
               .font('Helvetica-Bold')
               .fontSize(12)
               .text(cleanText(item.text));
            doc.moveDown(0.2);
            break;

          case 'hr':
            doc.moveDown(0.3);
            doc.strokeColor(colors.grid)
               .lineWidth(1)
               .moveTo(doc.page.margins.left, doc.y)
               .lineTo(doc.page.width - doc.page.margins.right, doc.y)
               .stroke();
            doc.moveDown(0.3);
            break;

          case 'checkbox':
            doc.fillColor(colors.ink)
               .font('Helvetica')
               .fontSize(10)
               .text(cleanText(item.text), { indent: 20 });
            break;

          case 'bullet':
            doc.fillColor(colors.ink)
               .font('Helvetica')
               .fontSize(10)
               .text('• ' + cleanText(item.text), { indent: 20, paragraphGap: 2 });
            break;

          case 'numbered':
            doc.fillColor(colors.ink)
               .font('Helvetica')
               .fontSize(10)
               .text(cleanText(item.text), { indent: 20, paragraphGap: 2 });
            break;

          case 'bold':
            doc.fillColor(colors.ink)
               .font('Helvetica-Bold')
               .fontSize(10)
               .text(cleanText(item.text));
            break;

          case 'blockquote':
            const quoteY = doc.y;
            doc.fillColor(colors.accent)
               .opacity(0.3)
               .rect(doc.page.margins.left, quoteY, 4, 14)
               .fill();
            doc.opacity(1);
            doc.fillColor(colors.muted)
               .font('Helvetica-Oblique')
               .fontSize(10)
               .text(cleanText(item.text), doc.page.margins.left + 15, quoteY, {
                 width: doc.page.width - doc.page.margins.left - doc.page.margins.right - 15
               });
            doc.moveDown(0.3);
            break;

          case 'table':
            if (!inTable) {
              inTable = true;
              isTableHeader = true;
              tableRows = [];
            }
            tableRows.push({ cells: item.cells, isHeader: isTableHeader });
            isTableHeader = false;

            // Check if next item is not a table
            if (index === parsed.length - 1 || parsed[index + 1].type !== 'table') {
              // Render table
              const cellWidth = (doc.page.width - doc.page.margins.left - doc.page.margins.right) / Math.max(...tableRows.map(r => r.cells.length));

              tableRows.forEach(row => {
                let x = doc.page.margins.left;
                const y = doc.y;

                if (row.isHeader) {
                  doc.fillColor(colors.accent)
                     .opacity(0.1)
                     .rect(x, y, cellWidth * row.cells.length, 18)
                     .fill();
                  doc.opacity(1);
                }

                row.cells.forEach(cell => {
                  doc.fillColor(colors.ink)
                     .font(row.isHeader ? 'Helvetica-Bold' : 'Helvetica')
                     .fontSize(9)
                     .text(cleanText(cell), x + 5, y + 4, { width: cellWidth - 10, ellipsis: true });
                  x += cellWidth;
                });

                doc.moveDown(0.8);
              });

              inTable = false;
              tableRows = [];
              doc.moveDown(0.3);
            }
            break;

          case 'blank':
            doc.moveDown(0.2);
            break;

          case 'code-marker':
            // Skip code markers for now
            break;

          case 'text':
            if (item.text) {
              doc.fillColor(colors.ink)
                 .font('Helvetica')
                 .fontSize(10)
                 .text(cleanText(item.text), {
                   align: 'left',
                   lineGap: 2
                 });
            }
            break;
        }
      });

      // Add page numbers
      const pages = doc.bufferedPageRange();
      for (let i = 0; i < pages.count; i++) {
        doc.switchToPage(i);

        // Footer with page number
        doc.fontSize(8)
           .fillColor(colors.muted)
           .text(
             `Página ${i + 1} de ${pages.count}`,
             doc.page.margins.left,
             doc.page.height - 30,
             {
               align: 'center',
               width: doc.page.width - doc.page.margins.left - doc.page.margins.right
             }
           );
      }

      doc.end();

      stream.on('finish', () => {
        console.log(`✓ PDF generado: ${outputPath}`);
        resolve();
      });

      stream.on('error', reject);
    } catch (error) {
      reject(error);
    }
  });
}

async function generateAllManuals() {
  const manualsDir = path.join(__dirname, '..', 'public', 'manuales');

  const manuals = [
    { input: 'manual-general.md', output: 'manual-general.pdf' },
    { input: 'manual-empleado.md', output: 'manual-empleado.pdf' },
    { input: 'manual-administrador.md', output: 'manual-administrador.pdf' },
    { input: 'manual-desarrollador.md', output: 'manual-desarrollador.pdf' }
  ];

  console.log('Generando manuales en PDF...\n');

  for (const manual of manuals) {
    const inputPath = path.join(manualsDir, manual.input);
    const outputPath = path.join(manualsDir, manual.output);

    try {
      await generatePDF(inputPath, outputPath);
    } catch (error) {
      console.error(`✗ Error generando ${manual.output}:`, error.message);
    }
  }

  console.log('\n¡Todos los manuales han sido generados!');
}

generateAllManuals().catch(console.error);
