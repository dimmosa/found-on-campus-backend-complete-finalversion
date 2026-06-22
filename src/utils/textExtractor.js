const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

// OCR fallback for scanned PDFs
const extractTextWithOCR = async (buffer, fileSizeKB, numPages, originalName) => {
  try {
    const Tesseract = require('tesseract.js');
    const { pdf } = await import('pdf-to-img');

    const document = await pdf(buffer, { scale: 2.0 });
    let allText = "";
    let i = 1;
    const maxPages = Math.min(numPages, 5);

    for await (const imageBuffer of document) {
      if (i > maxPages) break;
      const { data: { text } } = await Tesseract.recognize(imageBuffer, "eng");
      allText += text + "\n";
      i++;
    }

    const cleanText = allText.replace(/\s+/g, " ").trim();
    const limitedText = cleanText.length > 4000 ? cleanText.substring(0, 4000) + "..." : cleanText;
    return `PDF (OCR Extracted): ${originalName}\nSize: ${fileSizeKB} KB\nContent: ${limitedText}`;
  } catch (err) {
    console.error("OCR failed:", err);
    return `PDF Document: ${originalName} - Size: ${fileSizeKB} KB (Scanned - text extraction unavailable)`;
  }
};

/**
 * Extract plain text from a file buffer based on mimetype.
 */
const extractTextFromFile = async (buffer, fileType, originalName) => {
  try {
    const fileSizeKB = (buffer.length / 1024).toFixed(2);

    // PDF Files
    if (fileType === "application/pdf") {
      try {
        const data = await pdfParse(buffer);
        let cleanText = data.text.replace(/\s+/g, " ").trim();

        if (cleanText.length >= 50) {
          const limitedText = cleanText.length > 4000 ? cleanText.substring(0, 4000) + "..." : cleanText;
          return `PDF Document (Text Extracted): ${originalName}\nSize: ${fileSizeKB} KB\nContent: ${limitedText}`;
        } else {
          return await extractTextWithOCR(buffer, fileSizeKB, data.numpages || 1, originalName);
        }
      } catch (err) {
        console.error("pdf-parse failed, falling back to OCR:", err);
        return await extractTextWithOCR(buffer, fileSizeKB, 1, originalName);
      }
    }
    // Image Files
    else if (fileType.includes("image/")) {
      try {
        const Tesseract = require('tesseract.js');
        const { data: { text } } = await Tesseract.recognize(buffer, "eng");
        let cleanText = text.replace(/\s+/g, " ").trim();
        if (cleanText.length > 4000) cleanText = cleanText.substring(0, 4000) + "...";
        return `Image File: ${originalName}\nText Content: ${cleanText}`;
      } catch (err) {
        console.error("Image OCR failed:", err);
        return `Image File: ${originalName} (OCR unavailable)`;
      }
    }
    // Word Documents
    else if (fileType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || fileType === "application/msword") {
      try {
        const result = await mammoth.extractRawText({ buffer });
        let cleanText = result.value.replace(/\s+/g, " ").trim();
        if (cleanText.length > 4000) cleanText = cleanText.substring(0, 4000) + "...";
        return `Word Document: ${originalName}\nContent: ${cleanText}`;
      } catch (err) {
        console.error("Mammoth parsing failed:", err);
        return `Word Document: ${originalName} - Parsing error`;
      }
    }
    // Text/JSON Files
    else if (fileType.includes("text/") || fileType === "application/json") {
      let content = buffer.toString("utf8");
      if (content.length > 4000) content = content.substring(0, 4000) + "...";
      return `Document: ${originalName}\nContent: ${content}`;
    }
    // Other
    else {
      return `Document: ${originalName}\nType: ${fileType}\nNote: Binary file. Insights will be based on metadata.`;
    }
  } catch (error) {
    console.error("Extraction error:", error);
    return `Document: ${originalName} - Error reading content`;
  }
};

module.exports = {
  extractTextFromFile
};
