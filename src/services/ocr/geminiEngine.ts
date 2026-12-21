import {
  APPLICATION_FORM_FIELDS,
  createEmptyApplicationForm,
  type ApplicationFormData,
} from '../../types/applicationForm';
import { normalizeDateOfBirth } from '../../utils/dateOfBirth';
import { loadImage } from '../../utils/imagePreprocessing';

/**
 * Extracts base64 data and mimeType from a data URL
 */
const parseDataUrl = (dataUrl: string): { mimeType: string; data: string } => {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Invalid image data URL format');
  }
  return {
    mimeType: match[1],
    data: match[2],
  };
};

const createZoomCrop = (
  image: HTMLImageElement,
  region: { x: number; y: number; width: number; height: number }
): { mimeType: string; data: string } => {
  const sourceX = Math.round(image.naturalWidth * region.x);
  const sourceY = Math.round(image.naturalHeight * region.y);
  const sourceWidth = Math.round(image.naturalWidth * region.width);
  const sourceHeight = Math.round(image.naturalHeight * region.height);
  const scale = 3;
  const canvas = document.createElement('canvas');
  canvas.width = sourceWidth * scale;
  canvas.height = sourceHeight * scale;

  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare zoomed form details for recognition.');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    image,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    canvas.width,
    canvas.height
  );
  return parseDataUrl(canvas.toDataURL('image/jpeg', 0.95));
};

const parseApplicationFormResponse = (response: string): ApplicationFormData => {
  const cleaned = response
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const jsonStart = cleaned.indexOf('{');
    const jsonEnd = cleaned.lastIndexOf('}');
    if (jsonStart < 0 || jsonEnd <= jsonStart) {
      const partialData = extractCompleteFields(cleaned);
      if (Object.values(partialData).some(Boolean)) return partialData;
      if (/blank|no handwriting|no handwritten answers|nothing filled|no responses/i.test(cleaned)) {
        return createEmptyApplicationForm();
      }
      throw new Error(
        `Gemini returned unstructured form data. Make sure the uploaded application is filled in and scan it again. Response: ${cleaned.slice(0, 180)}`
      );
    }
    try {
      parsed = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1));
    } catch {
      const partialData = extractCompleteFields(cleaned);
      if (Object.values(partialData).some(Boolean)) return partialData;
      throw new Error('Gemini returned incomplete form data. Please scan the application again.');
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('The AI response was not a valid application form. Please scan the form again.');
  }

  return normalizeApplicationFields(parsed as Record<string, unknown>);
};

const normalizeApplicationFields = (source: Record<string, unknown>): ApplicationFormData => {
  const formData = createEmptyApplicationForm();
  for (const field of APPLICATION_FORM_FIELDS) {
    const { key } = field;
    const value = source[key];
    if (typeof value === 'string') {
      const trimmedValue = value.trim();
      if (key === 'dateOfBirth') {
        formData[key] = normalizeDateOfBirth(trimmedValue);
      } else if ('options' in field) {
        const normalizedValue = trimmedValue.toLocaleLowerCase('en');
        const matchedOption = field.options.find(
          (option) => option.toLocaleLowerCase('en') === normalizedValue
        );
        if (matchedOption) {
          formData[key] = matchedOption;
        } else if (key === 'center') {
          const centerAliases: Record<string, string[]> = {
            GAMPAHA: ['ගම්පහ'],
            NUGEGODA: ['නුගේගොඩ', 'නූගේගොඩ'],
            RATHNAPURA: ['රත්නපුර', 'රත්නපුරය'],
          };
          formData[key] = Object.entries(centerAliases).find(([, aliases]) =>
            aliases.some((alias) => trimmedValue.includes(alias))
          )?.[0] ?? '';
        }
      } else {
        formData[key] = trimmedValue.replace(/[a-z]/g, (letter) => letter.toUpperCase());
      }
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      formData[key] = key === 'dateOfBirth'
        ? normalizeDateOfBirth(String(value))
        : 'options' in field
          ? ''
          : String(value);
    }
  }
  return formData;
};

const extractCompleteFields = (response: string): ApplicationFormData => {
  const source: Record<string, unknown> = {};
  for (const { key } of APPLICATION_FORM_FIELDS) {
    const fieldPattern = new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`);
    const match = response.match(fieldPattern);
    if (!match) continue;

    try {
      source[key] = JSON.parse(`"${match[1]}"`);
    } catch {
      continue;
    }
  }

  return normalizeApplicationFields(source);
};

/**
 * Extracts the fixed application form fields using Google Gemini Vision.
 */
export const extractApplicationFormWithGemini = async (
  imageDataUrl: string,
  apiKey: string
): Promise<ApplicationFormData> => {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Google Gemini API Key is required. Please set it in Settings or your .env file (VITE_GEMINI_API_KEY).');
  }

  const { mimeType, data } = parseDataUrl(imageDataUrl);
  const image = await loadImage(imageDataUrl);
  const centerCrop = createZoomCrop(image, { x: 0.51, y: 0.18, width: 0.47, height: 0.075 });
  const lowerChoicesCrop = createZoomCrop(image, { x: 0.16, y: 0.58, width: 0.37, height: 0.18 });
  const formNumberCrop = createZoomCrop(image, { x: 0.74, y: 0.01, width: 0.255, height: 0.06 });

  const prompt = `Read this application form. The printed form layout is fixed. Extract the handwritten answer for each field below. The form contains Sinhala and English.

The images are provided in this order: full form, enlarged top exam/class center boxes, enlarged lower choice area containing Q10-Q12, enlarged top-right Form Number box. Use the enlarged center crop for the center selection, the lower crop for Q10-Q12, and the final crop to read the handwritten Form Number.

Rules:
- Return exactly one JSON object with the keys shown below. Every value must be a string; use "" when a field is blank, unclear, or not selected.
- If the page is an unfilled template, still return the complete JSON object with every value set to "".
- Copy handwriting faithfully. Keep Sinhala in Sinhala script, English in Latin script, and preserve digits exactly.
- Read Form Number only from the blank white box at the extreme top-right of the page, above the red header. Copy its handwritten digits exactly, preserving leading zeroes. If empty or unclear, return "".
- For Q4 date of birth, read the printed boxes in their shown order: four year digits, two month digits, two day digits. Return it exactly as YYYY / MM / DD. If any date digit is unclear, return "".
- Return every English alphabetic answer in UPPERCASE. Keep Sinhala checkbox labels unchanged.
- For the Exam / Class Center, Q11 study section, and Q12 attendance, inspect every option box in its enlarged crop. A tick may extend beyond the box border: count it if its strokes enter or cross the box. Any other ink inside a box (cross, dot, short stroke, partial fill, or scribble) also counts; do not require a conventional tick. Ignore unrelated marks that do not touch a box. If exactly one box is marked, return its printed option; if no boxes or multiple boxes are marked, return "".
- For other checkbox choices, return only the clearly selected printed option. If no box is clearly selected, return "".
- Do not infer answers from nearby fields. Do not include printed questions as answers.
- Exclude the signature and the date beside the signature at the bottom. Keep the date of birth field (Q4).
- Map fields: top exam/class center from left to right (GAMPAHA / ගම්පහ, NUGEGODA / නුගේගොඩ, RATHNAPURA / රත්නපුර); Q1 full name; Q2 address; Q3 school; Q4 date of birth; Q5 district or area; Q6 phone and WhatsApp numbers; Q7 guardian name; Q8 guardian phone number; Q9 national ID number; Q10 gender (ස්ත්‍රී or පුරුෂ); Q11 A/L study section from left to right (විද්‍යා අංශය or ගණිත අංශය); Q12 previous attendance at this institute from left to right (ඔව් or නැත).

JSON keys and exact shape:
${JSON.stringify(createEmptyApplicationForm())}`;

  const payload = {
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType,
              data,
            },
          },
          { text: 'Enlarged exam/class center options:' },
          { inlineData: centerCrop },
          { text: 'Enlarged lower choice area (read the labels to distinguish Q10, Q11, and Q12):' },
          { inlineData: lowerChoicesCrop },
          { text: 'Enlarged Form Number box at the extreme top-right of the page:' },
          { inlineData: formNumberCrop },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: Object.fromEntries(APPLICATION_FORM_FIELDS.map((field) => [
          field.key,
          { type: 'STRING' },
        ])),
        required: APPLICATION_FORM_FIELDS.map(({ key }) => key),
      },
    },
  };

  const modelName = 'gemini-3.1-flash-lite';
  let responseData: {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  } | null = null;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 30_000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) {
      const errorJson = await response.json() as { error?: { message?: string } };
      const detail = errorJson.error?.message || JSON.stringify(errorJson);
      if (/quota exceeded|exceeded your current quota|generate_content_free_tier_requests/i.test(detail)) {
        throw new Error(`Gemini 3.1 Flash-Lite quota reached. ${detail}`);
      }
      throw new Error(`Gemini Vision API error: ${detail}`);
    }
    responseData = await response.json();
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('Gemini 3.1 Flash-Lite is taking longer than 30 seconds. Please try again shortly.');
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }

  if (!responseData) {
    throw new Error('Gemini 3.1 Flash-Lite did not return a response.');
  }

  const candidate = responseData.candidates?.[0];
  const rawTextResponse = candidate?.content?.parts
    ?.map((part: { text?: string }) => part.text || '')
    .join('')
    .trim();

  if (!rawTextResponse) {
    throw new Error('No recognition output returned from Gemini Vision model');
  }

  return parseApplicationFormResponse(rawTextResponse);
};
