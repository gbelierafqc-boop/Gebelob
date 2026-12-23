import JSZip from 'jszip';
import * as XLSX from 'xlsx';

export interface UploadedDocumentInput {
  fileName: string;
  mimeType: string;
  base64Data: string;
  textPreview?: string;
}

export interface ParsedDocumentPart {
  fileName: string;
  documentType: string;
  detectedMimeType: string;
  extractedText: string;
  inlinePart?: {
    mimeType: 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
    data: string;
  };
  pageOrSlideEstimate: number;
  usedOcrLikely: boolean;
}

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    });
}

function extractXmlTextPreservingBlocks(xml: string): string {
  const withStructure = xml
    .replace(/<\/w:tc>/g, ' | ')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<\/a:p>/g, '\n')
    .replace(/<w:tab\/>/g, ' ')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeXmlEntities(withStructure)
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx + 1).toLowerCase().trim() : '';
}

export async function parseUploadedDocument(
  input: UploadedDocumentInput,
): Promise<ParsedDocumentPart> {
  const fileName = (input.fileName || 'documento').trim().slice(0, 180);
  const ext = getExtension(fileName);
  const mime = (input.mimeType || '').toLowerCase().trim();
  const base64Clean = (input.base64Data || '').replace(/^data:[^;]+;base64,/, '').trim();
  const buffer = base64Clean ? Buffer.from(base64Clean, 'base64') : Buffer.alloc(0);

  // 1. PDF -> Native multimodal Gemini reading (reads full pages, tables, charts & scanned OCR)
  if (mime === 'application/pdf' || ext === 'pdf') {
    const rawStr = buffer.toString('latin1');
    const pageMatches = rawStr.match(/\/Type\s*\/Page\b/g);
    const estimatedPages = Math.max(1, pageMatches ? pageMatches.length : 1);
    return {
      fileName,
      documentType: 'PDF / Dossier',
      detectedMimeType: 'application/pdf',
      extractedText: input.textPreview ? input.textPreview.slice(0, 4000) : '',
      inlinePart: {
        mimeType: 'application/pdf',
        data: base64Clean,
      },
      pageOrSlideEstimate: estimatedPages,
      usedOcrLikely: true,
    };
  }

  // 2. Images / Photos of documents -> Native Gemini multimodal + OCR
  if (
    mime === 'image/png' ||
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/webp' ||
    mime === 'image/gif' ||
    ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)
  ) {
    const normalizedImageMime: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif' =
      ext === 'png' || mime === 'image/png'
        ? 'image/png'
        : ext === 'webp' || mime === 'image/webp'
          ? 'image/webp'
          : ext === 'gif' || mime === 'image/gif'
            ? 'image/gif'
            : 'image/jpeg';

    return {
      fileName,
      documentType: 'Imagen / Fotografía de documento (OCR)',
      detectedMimeType: normalizedImageMime,
      extractedText: '',
      inlinePart: {
        mimeType: normalizedImageMime,
        data: base64Clean,
      },
      pageOrSlideEstimate: 1,
      usedOcrLikely: true,
    };
  }

  // 3. Word (.docx) -> Complete XML extraction including tables, headers, footers
  if (
    ext === 'docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const zip = await JSZip.loadAsync(buffer);
    const sections: string[] = [];
    const targetPaths = Object.keys(zip.files)
      .filter((p) => /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/i.test(p))
      .sort((a, b) => (a === 'word/document.xml' ? -1 : b === 'word/document.xml' ? 1 : a.localeCompare(b)));

    for (const xmlPath of targetPaths) {
      const xml = await zip.files[xmlPath].async('string');
      const text = extractXmlTextPreservingBlocks(xml);
      if (text) {
        const label = xmlPath.replace('word/', '').replace('.xml', '');
        sections.push(`[Sección Word: ${label}]\n${text}`);
      }
    }

    const fullText = sections.join('\n\n').slice(0, 65000);
    return {
      fileName,
      documentType: 'Documento Word (.docx)',
      detectedMimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      extractedText: fullText || '[Documento Word sin texto legible]',
      pageOrSlideEstimate: Math.max(1, Math.ceil(fullText.length / 2600)),
      usedOcrLikely: false,
    };
  }

  // 4. PowerPoint (.pptx) -> All slides + speaker notes sorted numerically
  if (
    ext === 'pptx' ||
    mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    const zip = await JSZip.loadAsync(buffer);
    const slideFiles = Object.keys(zip.files)
      .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
        const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
        return na - nb;
      });
    const noteFiles = Object.keys(zip.files)
      .filter((p) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/i.test(p))
      .sort((a, b) => {
        const na = Number(a.match(/notesSlide(\d+)\.xml/i)?.[1] || 0);
        const nb = Number(b.match(/notesSlide(\d+)\.xml/i)?.[1] || 0);
        return na - nb;
      });

    const parts: string[] = [];
    for (let i = 0; i < slideFiles.length; i += 1) {
      const xml = await zip.files[slideFiles[i]].async('string');
      const slideText = extractXmlTextPreservingBlocks(xml);
      if (slideText) {
        parts.push(`[Diapositiva ${i + 1}]\n${slideText}`);
      }
    }
    for (let i = 0; i < noteFiles.length; i += 1) {
      const xml = await zip.files[noteFiles[i]].async('string');
      const noteText = extractXmlTextPreservingBlocks(xml);
      if (noteText) {
        parts.push(`[Notas de diapositiva ${i + 1}]\n${noteText}`);
      }
    }

    const fullText = parts.join('\n\n').slice(0, 65000);
    return {
      fileName,
      documentType: 'Presentación PowerPoint (.pptx)',
      detectedMimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      extractedText: fullText || '[Presentación PowerPoint sin texto legible]',
      pageOrSlideEstimate: Math.max(1, slideFiles.length),
      usedOcrLikely: false,
    };
  }

  // 5. Excel / Spreadsheets (.xlsx, .xls, .csv, .ods)
  if (
    ['xlsx', 'xls', 'csv', 'ods'].includes(ext) ||
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime === 'text/csv'
  ) {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetTexts: string[] = [];
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;
      const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false }).trim();
      if (csv) {
        sheetTexts.push(`[Hoja de cálculo: ${sheetName}]\n${csv}`);
      }
    }
    const fullText = sheetTexts.join('\n\n').slice(0, 65000);
    return {
      fileName,
      documentType: ext === 'csv' ? 'Planilla CSV' : 'Planilla Excel / Cálculo',
      detectedMimeType: mime || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      extractedText: fullText || '[Planilla vacía o sin celdas legibles]',
      pageOrSlideEstimate: Math.max(1, workbook.SheetNames.length),
      usedOcrLikely: false,
    };
  }

  // 6. Plain text / Markdown / HTML / JSON catalogs
  let textContent = buffer.length > 0 ? buffer.toString('utf-8') : (input.textPreview || '');
  if (ext === 'html' || ext === 'htm' || mime === 'text/html') {
    textContent = textContent
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  const clamped = textContent.trim().slice(0, 65000);
  return {
    fileName,
    documentType: ext === 'md' ? 'Documento Markdown' : 'Texto / Ficha comercial',
    detectedMimeType: mime || 'text/plain',
    extractedText: clamped,
    pageOrSlideEstimate: Math.max(1, Math.ceil(clamped.length / 2600)),
    usedOcrLikely: false,
  };
}
