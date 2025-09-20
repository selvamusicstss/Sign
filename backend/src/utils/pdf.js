import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import sharp from 'sharp';
import { logger } from './logger.js';

// Extract PDF information
export const extractPDFInfo = async (pdfBuffer) => {
  try {
    const pdfDoc = await PDFDocument.load(pdfBuffer);
    const pages = pdfDoc.getPages();
    
    return {
      pageCount: pages.length,
      pages: pages.map((page, index) => ({
        pageNumber: index + 1,
        width: page.getWidth(),
        height: page.getHeight()
      })),
      title: pdfDoc.getTitle() || '',
      author: pdfDoc.getAuthor() || '',
      subject: pdfDoc.getSubject() || '',
      creator: pdfDoc.getCreator() || '',
      producer: pdfDoc.getProducer() || '',
      creationDate: pdfDoc.getCreationDate(),
      modificationDate: pdfDoc.getModificationDate()
    };
  } catch (error) {
    logger.error('PDF info extraction error:', error);
    throw new Error('Failed to extract PDF information');
  }
};

// Add signature field to PDF
export const addSignatureFieldToPDF = async (pdfBuffer, field) => {
  try {
    const pdfDoc = await PDFDocument.load(pdfBuffer);
    const pages = pdfDoc.getPages();
    
    if (field.page > pages.length || field.page < 1) {
      throw new Error(`Invalid page number: ${field.page}`);
    }
    
    const page = pages[field.page - 1];
    const { width: pageWidth, height: pageHeight } = page.getSize();
    
    // Convert relative coordinates to absolute
    const x = (field.x / 100) * pageWidth;
    const y = pageHeight - ((field.y / 100) * pageHeight) - (field.height / 100) * pageHeight;
    const width = (field.width / 100) * pageWidth;
    const height = (field.height / 100) * pageHeight;
    
    // Create form field based on type
    const form = pdfDoc.getForm();
    
    switch (field.type) {
      case 'SIGNATURE':
        // Create signature field placeholder
        page.drawRectangle({
          x,
          y,
          width,
          height,
          borderColor: rgb(0.5, 0.5, 0.5),
          borderWidth: 1,
          color: rgb(0.95, 0.95, 0.95)
        });
        
        // Add placeholder text
        const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
        page.drawText('Signature Required', {
          x: x + 5,
          y: y + height / 2 - 5,
          size: Math.min(12, height / 3),
          font,
          color: rgb(0.6, 0.6, 0.6)
        });
        break;
        
      case 'TEXT':
        const textField = form.createTextField(field.id);
        textField.addToPage(page, {
          x,
          y,
          width,
          height,
          borderColor: rgb(0, 0, 0),
          backgroundColor: rgb(1, 1, 1)
        });
        if (field.value) {
          textField.setText(field.value);
        }
        break;
        
      case 'DATE':
        const dateField = form.createTextField(field.id);
        dateField.addToPage(page, {
          x,
          y,
          width,
          height,
          borderColor: rgb(0, 0, 0),
          backgroundColor: rgb(1, 1, 1)
        });
        if (field.value) {
          dateField.setText(field.value);
        } else {
          dateField.setText(new Date().toLocaleDateString());
        }
        break;
        
      case 'CHECKBOX':
        const checkbox = form.createCheckBox(field.id);
        checkbox.addToPage(page, {
          x,
          y,
          width: Math.min(width, height),
          height: Math.min(width, height),
          borderColor: rgb(0, 0, 0),
          backgroundColor: rgb(1, 1, 1)
        });
        if (field.value === 'true') {
          checkbox.check();
        }
        break;
        
      default:
        logger.warn(`Unsupported field type: ${field.type}`);
    }
    
    return await pdfDoc.save();
  } catch (error) {
    logger.error('PDF field addition error:', error);
    throw new Error('Failed to add field to PDF');
  }
};

// Apply signature to PDF
export const applySignatureToPDF = async (pdfBuffer, signature, field) => {
  try {
    const pdfDoc = await PDFDocument.load(pdfBuffer);
    const pages = pdfDoc.getPages();
    
    if (field.page > pages.length || field.page < 1) {
      throw new Error(`Invalid page number: ${field.page}`);
    }
    
    const page = pages[field.page - 1];
    const { width: pageWidth, height: pageHeight } = page.getSize();
    
    // Convert relative coordinates to absolute
    const x = (field.x / 100) * pageWidth;
    const y = pageHeight - ((field.y / 100) * pageHeight) - (field.height / 100) * pageHeight;
    const width = (field.width / 100) * pageWidth;
    const height = (field.height / 100) * pageHeight;
    
    if (signature.type === 'ELECTRONIC') {
      if (signature.value.startsWith('data:image')) {
        // Handle signature image
        const base64Data = signature.value.split(',')[1];
        const imageBuffer = Buffer.from(base64Data, 'base64');
        
        // Convert to PNG if needed
        const pngBuffer = await sharp(imageBuffer)
          .png()
          .resize(Math.floor(width), Math.floor(height))
          .toBuffer();
        
        const signatureImage = await pdfDoc.embedPng(pngBuffer);
        
        page.drawImage(signatureImage, {
          x,
          y,
          width,
          height
        });
      } else {
        // Handle text signature
        const font = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
        const fontSize = Math.min(height / 2, 16);
        
        page.drawText(signature.value, {
          x: x + 5,
          y: y + height / 2 - fontSize / 2,
          size: fontSize,
          font,
          color: rgb(0, 0, 0.8)
        });
      }
    }
    
    // Add signature metadata
    const metadata = {
      signedBy: signature.signedBy || 'Unknown',
      signedAt: signature.signedAt || new Date().toISOString(),
      ipAddress: signature.ipAddress || 'Unknown',
      userAgent: signature.userAgent || 'Unknown'
    };
    
    // Add invisible signature metadata as annotation
    page.node.set('Annots', page.node.get('Annots') || []);
    
    return await pdfDoc.save();
  } catch (error) {
    logger.error('PDF signature application error:', error);
    throw new Error('Failed to apply signature to PDF');
  }
};

// Flatten PDF form fields (make them non-editable)
export const flattenPDF = async (pdfBuffer) => {
  try {
    const pdfDoc = await PDFDocument.load(pdfBuffer);
    const form = pdfDoc.getForm();
    
    // Flatten all form fields
    form.flatten();
    
    return await pdfDoc.save();
  } catch (error) {
    logger.error('PDF flattening error:', error);
    throw new Error('Failed to flatten PDF');
  }
};

// Add watermark to PDF
export const addWatermarkToPDF = async (pdfBuffer, watermarkText = 'SIGNED') => {
  try {
    const pdfDoc = await PDFDocument.load(pdfBuffer);
    const pages = pdfDoc.getPages();
    const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    
    pages.forEach(page => {
      const { width, height } = page.getSize();
      
      // Add diagonal watermark
      page.drawText(watermarkText, {
        x: width / 2 - 50,
        y: height / 2,
        size: 50,
        font,
        color: rgb(0.8, 0.8, 0.8),
        opacity: 0.3,
        rotate: { angle: Math.PI / 4, x: width / 2, y: height / 2 }
      });
    });
    
    return await pdfDoc.save();
  } catch (error) {
    logger.error('PDF watermark error:', error);
    throw new Error('Failed to add watermark to PDF');
  }
};

// Merge multiple PDFs
export const mergePDFs = async (pdfBuffers) => {
  try {
    const mergedPdf = await PDFDocument.create();
    
    for (const pdfBuffer of pdfBuffers) {
      const pdf = await PDFDocument.load(pdfBuffer);
      const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));
    }
    
    return await mergedPdf.save();
  } catch (error) {
    logger.error('PDF merge error:', error);
    throw new Error('Failed to merge PDFs');
  }
};

// Extract text from PDF
export const extractTextFromPDF = async (pdfBuffer) => {
  try {
    const pdfDoc = await PDFDocument.load(pdfBuffer);
    const pages = pdfDoc.getPages();
    
    // Note: pdf-lib doesn't have built-in text extraction
    // This is a placeholder - you might want to use pdf-parse or similar
    return {
      pageCount: pages.length,
      text: 'Text extraction requires additional library like pdf-parse'
    };
  } catch (error) {
    logger.error('PDF text extraction error:', error);
    throw new Error('Failed to extract text from PDF');
  }
};

// Validate PDF structure
export const validatePDF = async (pdfBuffer) => {
  try {
    const pdfDoc = await PDFDocument.load(pdfBuffer);
    const pages = pdfDoc.getPages();
    
    return {
      isValid: true,
      pageCount: pages.length,
      hasForm: pdfDoc.getForm().getFields().length > 0,
      size: pdfBuffer.length
    };
  } catch (error) {
    logger.error('PDF validation error:', error);
    return {
      isValid: false,
      error: error.message
    };
  }
};

// Convert image to PDF
export const imageToPDF = async (imageBuffer, mimeType) => {
  try {
    const pdfDoc = await PDFDocument.create();
    
    // Convert image to appropriate format
    let processedBuffer = imageBuffer;
    if (mimeType !== 'image/jpeg' && mimeType !== 'image/png') {
      processedBuffer = await sharp(imageBuffer).png().toBuffer();
      mimeType = 'image/png';
    }
    
    let image;
    if (mimeType === 'image/jpeg') {
      image = await pdfDoc.embedJpg(processedBuffer);
    } else {
      image = await pdfDoc.embedPng(processedBuffer);
    }
    
    const page = pdfDoc.addPage();
    const { width, height } = image.scale(1);
    
    // Scale image to fit page
    const pageWidth = 595; // A4 width in points
    const pageHeight = 842; // A4 height in points
    
    const scaleX = pageWidth / width;
    const scaleY = pageHeight / height;
    const scale = Math.min(scaleX, scaleY);
    
    const scaledWidth = width * scale;
    const scaledHeight = height * scale;
    
    page.setSize(scaledWidth, scaledHeight);
    page.drawImage(image, {
      x: 0,
      y: 0,
      width: scaledWidth,
      height: scaledHeight
    });
    
    return await pdfDoc.save();
  } catch (error) {
    logger.error('Image to PDF conversion error:', error);
    throw new Error('Failed to convert image to PDF');
  }
};