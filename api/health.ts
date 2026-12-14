import { createVercelHandler, handleHealth } from './_lib/geminiHandlers.js';

export default createVercelHandler('GET', handleHealth);
