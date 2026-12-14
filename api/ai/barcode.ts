import { createVercelHandler, handleAiBarcode } from '../_lib/geminiHandlers.js';

export const config = {
  maxDuration: 30,
};

export default createVercelHandler('POST', handleAiBarcode);
