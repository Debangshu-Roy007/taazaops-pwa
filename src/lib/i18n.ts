import type { Category, FreshnessTierKey, LanguageCode, ShopType } from './types';

export interface Translations {
  exportJson: string;
  importJson: string;
  enableAlerts: string;
  shopNameLabel: string;
  sendTestAlert: string;
  reset: string;
  storagePrefix: string;
  firebaseEnabled: string;
  firebaseOptional: string;
  unitsSold: string;
  loggedWaste: string;
  activeBatches: string;
  moneySavedClearance: string;
  wasteLoss: string;
  savedFromClearanceNote: string;
  fromExpiredBatchesNote: string;
  quickBatchLogger: string;
  quickBatchSubtitle: string;
  scanBarcode: string;
  stepCategory: string;
  stepPresetItems: string;
  customItem: string;
  customItemActive: string;
  saveCustomPreset: string;
  itemNameLabel: string;
  itemNamePlaceholder: string;
  shelfLifeHours: string;
  unitPriceOptional: string;
  unitPricePlaceholder: string;
  hoursLabel: string;
  stepQuantity: string;
  clearQty: string;
  unitsInBatch: string;
  logFreshBatch: string;
  units: string;
  liveFreshnessBoard: string;
  sortedShortest: string;
  activeBatchSingular: string;
  activeBatchPlural: string;
  allFilter: string;
  urgentFilter: string;
  sellItemFifo: string;
  noActiveBatches: string;
  noActiveBatchesSub: string;
  noUrgentBatches: string;
  noUrgentBatchesSub: string;
  ofLeft: string;
  soldOut: string;
  reconcileRemaining: string;
  physicalLeftLabel: string;
  saveTrayCount: string;
  cancel: string;
  generatePoster: string;
  logWasteRemove: string;
  demandPredictorTitle: string;
  demandPredictorSub: string;
  today: string;
  tomorrow: string;
  weatherMultiplierLabel: string;
  rainyLabel: string;
  normalLabel: string;
  festivalLabel: string;
  loadDemoData: string;
  fastTestBatch: string;
  noSameWeekdayTitle: string;
  noSameWeekdaySub: string;
  logBtn: string;
  prepNormal: string;
  resetModalTitle: string;
  resetModalBody: string;
  resetInputLabel: string;
  resetInputPlaceholder: string;
  clearEverything: string;
  undo: string;
  setupTitle: string;
  setupSubtitle: string;
  setupShopNameLabel: string;
  setupShopNamePlaceholder: string;
  setupShopTypeLabel: string;
  setupSkip: string;
  setupStart: string;
  shopSetupTrigger: string;
  aiSnapEstimate: string;
  analyzingPhoto: string;
  expiryDateTimeOptional: string;
  printTag: string;
  printSticker: string;
  taazaAiTitle: string;
  speakReply: string;
  askPlaceholder: string;
  send: string;
  listening: string;
  settings: string;
  quickLogTab: string;
  liveBoardTab: string;
  forecastTab: string;
  allInOneScroll: string;
  shopProfileSection: string;
  backupRestoreSection: string;
  alertsSection: string;
  dangerZoneSection: string;
  muteSound: string;
  unmuteSound: string;
  scanningVision: string;
  soldOne: string;
  clearance50Off: string;
  clearance50Active: string;
  expiredAction: string;
  whatsappShare: string;
  categories: Record<Category, string>;
  shopTypes: Record<ShopType, string>;
  tierLabels: Record<FreshnessTierKey, string>;
}

const EN: Translations = {
  exportJson: 'Export JSON',
  importJson: 'Import JSON',
  enableAlerts: 'Enable Alerts',
  shopNameLabel: 'Shop Name (shown on clearance posters)',
  sendTestAlert: 'Send Test Alert to Phone',
  reset: 'Reset',
  storagePrefix: 'Storage: Offline-first localStorage',
  firebaseEnabled: ' + Firebase Cloud Sync & FCM',
  firebaseOptional: ' (Firebase optional)',
  unitsSold: 'Units sold',
  loggedWaste: 'Logged waste',
  activeBatches: 'Active batches',
  moneySavedClearance: 'Money Saved via Clearance (₹)',
  wasteLoss: 'Waste Loss (₹)',
  savedFromClearanceNote: 'Rescued at 75%+ discount window',
  fromExpiredBatchesNote: 'Value lost on expired waste',
  quickBatchLogger: 'Quick Batch Logger',
  quickBatchSubtitle: 'Pick a category, tap a preset or custom item, and log units in seconds.',
  scanBarcode: 'Scan Barcode',
  stepCategory: '1. Category',
  stepPresetItems: '2. Preset Items',
  customItem: '+ Custom Item',
  customItemActive: 'Custom Item Active',
  saveCustomPreset: 'Save to Presets',
  itemNameLabel: 'Item Name',
  itemNamePlaceholder: 'e.g. Kesar Sandesh',
  shelfLifeHours: 'Shelf Life (hours)',
  unitPriceOptional: 'Unit Price (₹, optional)',
  unitPricePlaceholder: 'e.g. 20',
  hoursLabel: 'Hours:',
  stepQuantity: '3. Batch Quantity (tap chips to add)',
  clearQty: 'Clear qty',
  unitsInBatch: 'units in this fresh batch',
  logFreshBatch: 'Log Fresh Batch',
  units: 'units',
  liveFreshnessBoard: 'Live Freshness Board',
  sortedShortest: 'Sorted by shortest remaining time',
  activeBatchSingular: 'active batch',
  activeBatchPlural: 'active batches',
  allFilter: 'All',
  urgentFilter: 'Urgent 75%+',
  sellItemFifo: 'Sell Item (FIFO):',
  noActiveBatches: 'No active batches on the counter yet',
  noActiveBatchesSub: 'Log a fresh batch or tap "1-Minute Fast Test Batch" below to watch live thresholds.',
  noUrgentBatches: 'No batches at 75%+ threshold right now',
  noUrgentBatchesSub: 'Switch back to All to inspect fresh batches.',
  ofLeft: 'left',
  soldOut: 'Sold Out',
  reconcileRemaining: 'Reconcile Remaining',
  physicalLeftLabel: 'Physical units left on tray',
  saveTrayCount: 'Save Tray Count',
  cancel: 'Cancel',
  generatePoster: 'Generate Clearance Poster',
  logWasteRemove: 'Log Waste & Remove',
  demandPredictorTitle: 'Demand Predictor & Fast Test',
  demandPredictorSub: 'Weighted moving average of your last 4 same-weekday sales + 10% safety buffer.',
  today: 'Today',
  tomorrow: 'Tomorrow',
  weatherMultiplierLabel: 'Weather & Event Multiplier',
  rainyLabel: 'Rainy (-25%)',
  normalLabel: 'Normal (0%)',
  festivalLabel: 'Festival / Rush (+40%)',
  loadDemoData: 'Load 14-Day Demo Data',
  fastTestBatch: '1-Minute Fast Test Batch',
  noSameWeekdayTitle: 'No prior same-weekday sales logged yet',
  noSameWeekdaySub: 'Tap “Load 14-Day Demo Data” to preview weighted demand recommendations.',
  logBtn: 'Log',
  prepNormal: '+10% prep',
  resetModalTitle: 'Reset all shop data?',
  resetModalBody:
    'This clears all active batches, sales history, logged waste, and Rupee totals on this device.',
  resetInputLabel: 'Type RESET to confirm',
  resetInputPlaceholder: 'Type RESET',
  clearEverything: 'Clear Everything',
  undo: 'Undo',
  setupTitle: 'Welcome to TaazaOps',
  setupSubtitle:
    'Set up your counter in one quick step so posters and default items fit your shop.',
  setupShopNameLabel: 'Shop Name',
  setupShopNamePlaceholder: 'e.g. Shanti Sweets & Bakery',
  setupShopTypeLabel: 'Shop Type',
  setupSkip: 'Skip for now',
  setupStart: 'Start Tracking',
  shopSetupTrigger: 'Shop Setup',
  aiSnapEstimate: 'AI Snap & Estimate',
  analyzingPhoto: 'Analyzing...',
  expiryDateTimeOptional: 'Or pick Expiry Date & Time',
  printTag: 'Print Tag',
  printSticker: 'Print Sticker',
  taazaAiTitle: 'TaazaAI Assistant',
  speakReply: 'Speak Reply',
  askPlaceholder: 'Ask or say: Log 25 Rasgulla for 8h...',
  send: 'Send',
  listening: 'Listening...',
  settings: 'Settings',
  quickLogTab: 'Quick Log',
  liveBoardTab: 'Live Board',
  forecastTab: 'Forecast & Test',
  allInOneScroll: 'All-in-One Scroll',
  shopProfileSection: 'Shop Identity',
  backupRestoreSection: 'Backup & Device Sync',
  alertsSection: 'Alerts & Notifications',
  dangerZoneSection: 'Reset Shop Data',
  muteSound: 'Mute sound effects',
  unmuteSound: 'Unmute sound effects',
  scanningVision: 'Scanning food with Gemini Vision...',
  soldOne: '-1 Sold',
  clearance50Off: 'Clearance 50% Off',
  clearance50Active: '50% Off Active',
  expiredAction: 'Expired',
  whatsappShare: 'WhatsApp Promo',
  categories: {
    'Sweets/Chhena': 'Sweets/Chhena',
    Bakery: 'Bakery',
    Dairy: 'Dairy',
    'Fried/Savory': 'Fried/Savory',
    'Groceries/Dry': 'Groceries/Dry',
  },
  shopTypes: {
    'Sweet Shop': 'Sweet Shop',
    Bakery: 'Bakery',
    'Dairy & Fresh': 'Dairy & Fresh',
    'Cafe/Snacks': 'Cafe/Snacks',
  },
  tierLabels: {
    fresh: 'FRESH',
    push: 'PUSH SALES',
    flash: 'FLASH DISCOUNT',
    expired: 'EXPIRED',
  },
};

const HI: Translations = {
  exportJson: 'बैकअप लें (JSON)',
  importJson: 'डेटा वापस लाएं',
  enableAlerts: 'अलर्ट चालू करें',
  shopNameLabel: 'दुकान का नाम (पोस्टर पर दिखेगा)',
  sendTestAlert: 'फ़ोन पर टेस्ट अलर्ट भेजें',
  reset: 'रीसेट',
  storagePrefix: 'स्टोरेज: ऑफ़लाइन localStorage',
  firebaseEnabled: ' + फ़ायरबेस क्लाउड सिंक',
  firebaseOptional: ' (फ़ायरबेस वैकल्पिक)',
  unitsSold: 'बिकी इकाइयाँ',
  loggedWaste: 'बर्बाद इकाइयाँ',
  activeBatches: 'चालू बैच',
  moneySavedClearance: 'क्लियरेंस से बचत (₹)',
  wasteLoss: 'बर्बादी नुकसान (₹)',
  savedFromClearanceNote: '75%+ छूट पर बचाई गई राशि',
  fromExpiredBatchesNote: 'ख़राब हुए माल का मूल्य',
  quickBatchLogger: 'तेज़ बैच लॉगर',
  quickBatchSubtitle: 'श्रेणी चुनें, आइटम चुनें और सेकंडों में बैच जोड़ें।',
  scanBarcode: 'बारकोड स्कैन',
  stepCategory: '1. श्रेणी चुनें',
  stepPresetItems: '2. तैयार आइटम',
  customItem: '+ नया आइटम',
  customItemActive: 'नया आइटम चालू',
  saveCustomPreset: 'प्रीसेट में सेव करें',
  itemNameLabel: 'आइटम का नाम',
  itemNamePlaceholder: 'जैसे केसर संदेश',
  shelfLifeHours: 'ताज़गी अवधि (घंटे)',
  unitPriceOptional: 'दाम प्रति पीस (₹, वैकल्पिक)',
  unitPricePlaceholder: 'जैसे 20',
  hoursLabel: 'घंटे:',
  stepQuantity: '3. मात्रा चुनें (टैप करके जोड़ें)',
  clearQty: 'साफ़ करें',
  unitsInBatch: 'पीस इस नए बैच में',
  logFreshBatch: 'नया बैच जोड़ें',
  units: 'पीस',
  liveFreshnessBoard: 'लाइव ताज़गी बोर्ड',
  sortedShortest: 'सबसे कम समय बचा बैच ऊपर',
  activeBatchSingular: 'चालू बैच',
  activeBatchPlural: 'चालू बैच',
  allFilter: 'सभी',
  urgentFilter: 'तुरंत 75%+',
  sellItemFifo: 'तुरंत बेचें (FIFO):',
  noActiveBatches: 'अभी काउंटर पर कोई बैच नहीं है',
  noActiveBatchesSub: 'नया बैच जोड़ें या नीचे "1-मिनट टेस्ट बैच" दबाएँ।',
  noUrgentBatches: 'अभी 75%+ वाला कोई बैच नहीं है',
  noUrgentBatchesSub: 'बाकी बैच देखने के लिए "सभी" पर जाएँ।',
  ofLeft: 'बचे',
  soldOut: 'सब बिका',
  reconcileRemaining: 'ट्रे गिनती मिलाएं',
  physicalLeftLabel: 'ट्रे में बचे असली पीस',
  saveTrayCount: 'गिनती सेव करें',
  cancel: 'रद्द करें',
  generatePoster: 'छूट पोस्टर बनाएं',
  logWasteRemove: 'बर्बादी दर्ज करें व हटाएं',
  demandPredictorTitle: 'माँग अनुमान व तेज़ टेस्ट',
  demandPredictorSub: 'पिछले 4 समान दिनों की बिक्री + 10% अतिरिक्त तैयारी।',
  today: 'आज',
  tomorrow: 'कल',
  weatherMultiplierLabel: 'मौसम व त्योहार गुणक',
  rainyLabel: 'बारिश (-25%)',
  normalLabel: 'सामान्य (0%)',
  festivalLabel: 'त्योहार / भीड़ (+40%)',
  loadDemoData: '14 दिन का डेमो डेटा लोड करें',
  fastTestBatch: '1-मिनट फास्ट टेस्ट बैच',
  noSameWeekdayTitle: 'अभी पिछले समान दिन की बिक्री नहीं है',
  noSameWeekdaySub: 'माँग का अनुमान देखने के लिए "14 दिन का डेमो डेटा" दबाएँ।',
  logBtn: 'जोड़ें',
  prepNormal: '+10% तैयारी',
  resetModalTitle: 'सारा दुकान डेटा साफ़ करें?',
  resetModalBody:
    'इससे इस डिवाइस के सभी चालू बैच, बिक्री रिकॉर्ड, बर्बादी और ₹ हिसाब मिट जाएंगे।',
  resetInputLabel: 'पुष्टि के लिए RESET लिखें',
  resetInputPlaceholder: 'RESET लिखें',
  clearEverything: 'सब कुछ साफ़ करें',
  undo: 'वापस लें',
  setupTitle: 'TaazaOps में आपका स्वागत है',
  setupSubtitle:
    'अपनी दुकान का नाम और प्रकार चुनें ताकि पोस्टर व आइटम तुरंत तैयार मिलें।',
  setupShopNameLabel: 'दुकान का नाम',
  setupShopNamePlaceholder: 'जैसे शांति स्वीट्स एंड बेकरी',
  setupShopTypeLabel: 'दुकान का प्रकार',
  setupSkip: 'अभी छोड़ें',
  setupStart: 'शुरू करें',
  shopSetupTrigger: 'दुकान सेटअप',
  aiSnapEstimate: 'AI फोटो से अनुमान',
  analyzingPhoto: 'जाँच हो रही है...',
  expiryDateTimeOptional: 'या समाप्ति तारीख व समय चुनें',
  printTag: 'टैग प्रिंट',
  printSticker: 'स्टिकर प्रिंट करें',
  taazaAiTitle: 'TaazaAI सहायक',
  speakReply: 'उत्तर बोलें',
  askPlaceholder: 'पूछें या बोलें: 25 रसगुल्ला 8 घंटे जोड़ें...',
  send: 'भेजें',
  listening: 'सुन रहे हैं...',
  settings: 'सेटिंग्स',
  quickLogTab: 'तेज़ लॉग',
  liveBoardTab: 'लाइव बोर्ड',
  forecastTab: 'अनुमान व टेस्ट',
  allInOneScroll: 'सभी एक साथ',
  shopProfileSection: 'दुकान की पहचान',
  backupRestoreSection: 'बैकअप व डेटा',
  alertsSection: 'अलर्ट व सूचनाएँ',
  dangerZoneSection: 'डेटा रीसेट',
  muteSound: 'साउंड बंद करें',
  unmuteSound: 'साउंड चालू करें',
  scanningVision: 'Gemini Vision से फोटो स्कैन हो रही है...',
  soldOne: '-1 बिका',
  clearance50Off: 'क्लियरेंस 50% छूट',
  clearance50Active: '50% छूट चालू',
  expiredAction: 'ख़राब / समाप्त',
  whatsappShare: 'WhatsApp शेयर',
  categories: {
    'Sweets/Chhena': 'मिठाई / छेना',
    Bakery: 'बेकरी',
    Dairy: 'डेयरी',
    'Fried/Savory': 'नमकीन / तला हुआ',
    'Groceries/Dry': 'किराना / सूखा',
  },
  shopTypes: {
    'Sweet Shop': 'मिठाई की दुकान',
    Bakery: 'बेकरी',
    'Dairy & Fresh': 'डेयरी व ताज़ा',
    'Cafe/Snacks': 'कैफ़े / नाश्ता',
  },
  tierLabels: {
    fresh: 'ताज़ा',
    push: 'बिक्री बढ़ाएं',
    flash: 'तुरंत छूट',
    expired: 'ख़राब / समाप्त',
  },
};

const BN: Translations = {
  exportJson: 'ব্যাকআপ নিন (JSON)',
  importJson: 'ডেটা ফিরিয়ে আনুন',
  enableAlerts: 'অ্যালার্ট চালু করুন',
  shopNameLabel: 'দোকানের নাম (পোস্টারে দেখাবে)',
  sendTestAlert: 'ফোনে টেস্ট অ্যালার্ট পাঠান',
  reset: 'রিসেট',
  storagePrefix: 'স্টোরেজ: অফলাইন localStorage',
  firebaseEnabled: ' + ফায়ারবেস ক্লাউড সিঙ্ক',
  firebaseOptional: ' (ফায়ারবেস ঐচ্ছিক)',
  unitsSold: 'বিক্রি হয়েছে',
  loggedWaste: 'নষ্ট হয়েছে',
  activeBatches: 'চলতি ব্যাচ',
  moneySavedClearance: 'ক্লিয়ারেন্সে সাশ্রয় (₹)',
  wasteLoss: 'নষ্টের ক্ষতি (₹)',
  savedFromClearanceNote: '৭৫%+ ছাড়ে বাঁচানো মূল্য',
  fromExpiredBatchesNote: 'মেয়াদোত্তীর্ণ পণ্যের ক্ষতি',
  quickBatchLogger: 'দ্রুত ব্যাচ লগার',
  quickBatchSubtitle: 'ক্যাটাগরি ও আইটেম বেছে কয়েক সেকেন্ডে ব্যাচ যোগ করুন।',
  scanBarcode: 'বারকোড স্ক্যান',
  stepCategory: '১. ক্যাটাগরি',
  stepPresetItems: '২. তৈরি আইটেম',
  customItem: '+ নতুন আইটেম',
  customItemActive: 'নতুন আইটেম চালু',
  saveCustomPreset: 'প্রিসেটে সেভ করুন',
  itemNameLabel: 'আইটেমের নাম',
  itemNamePlaceholder: 'যেমন কেশর সন্দেশ',
  shelfLifeHours: 'সতেজ থাকার সময় (ঘণ্টা)',
  unitPriceOptional: 'প্রতি পিস দাম (₹, ঐচ্ছিক)',
  unitPricePlaceholder: 'যেমন ২০',
  hoursLabel: 'ঘণ্টা:',
  stepQuantity: '৩. ব্যাচের পরিমাণ (ট্যাপ করে বাড়ান)',
  clearQty: 'পরিষ্কার',
  unitsInBatch: 'পিস এই নতুন ব্যাচে',
  logFreshBatch: 'নতুন ব্যাচ যোগ করুন',
  units: 'পিস',
  liveFreshnessBoard: 'লাইভ ফ্রেশনেস বোর্ড',
  sortedShortest: 'সবচেয়ে কম সময় বাকি ব্যাচ উপরে',
  activeBatchSingular: 'চলতি ব্যাচ',
  activeBatchPlural: 'চলতি ব্যাচ',
  allFilter: 'সব',
  urgentFilter: 'জরুরি ৭৫%+',
  sellItemFifo: 'দ্রুত বিক্রি (FIFO):',
  noActiveBatches: 'এখন কাউন্টারে কোনো ব্যাচ নেই',
  noActiveBatchesSub: 'নতুন ব্যাচ যোগ করুন বা নিচে "১-মিনিট টেস্ট ব্যাচ" ট্যাপ করুন।',
  noUrgentBatches: 'এখন ৭৫%+ পর্যায়ে কোনো ব্যাচ নেই',
  noUrgentBatchesSub: 'সতেজ ব্যাচ দেখতে "সব" ট্যাবে ফিরুন।',
  ofLeft: 'বাকি',
  soldOut: 'সব বিক্রি',
  reconcileRemaining: 'ট্রে হিসাব মেলান',
  physicalLeftLabel: 'ট্রেতে আসল বাকি পিস',
  saveTrayCount: 'হিসাব সেভ করুন',
  cancel: 'বাতিল',
  generatePoster: 'ছাড়ের পোস্টার বানান',
  logWasteRemove: 'নষ্ট লগ করে সরান',
  demandPredictorTitle: 'চাহিদা পূর্বাভাস ও দ্রুত টেস্ট',
  demandPredictorSub: 'গত ৪টি একই বারের বিক্রি + ১০% অতিরিক্ত প্রস্তুতি।',
  today: 'আজ',
  tomorrow: 'আগামীকাল',
  weatherMultiplierLabel: 'আবহাওয়া ও উৎসব গুণক',
  rainyLabel: 'বৃষ্টি (-২৫%)',
  normalLabel: 'স্বাভাবিক (০%)',
  festivalLabel: 'উৎসব / ভিড় (+৪০%)',
  loadDemoData: '১৪ দিনের ডেমো ডেটা লোড করুন',
  fastTestBatch: '১-মিনিট ফাস্ট টেস্ট ব্যাচ',
  noSameWeekdayTitle: 'আগের একই বারের বিক্রির তথ্য নেই',
  noSameWeekdaySub: 'চাহিদা পূর্বাভাস দেখতে "১৪ দিনের ডেমো ডেটা" ট্যাপ করুন।',
  logBtn: 'যোগ করুন',
  prepNormal: '+১০% প্রস্তুতি',
  resetModalTitle: 'দোকানের সব ডেটা মুছবেন?',
  resetModalBody:
    'এতে এই ডিভাইসের সব চলতি ব্যাচ, বিক্রির ইতিহাস, নষ্ট ও ₹ হিসাব মুছে যাবে।',
  resetInputLabel: 'নিশ্চিত করতে RESET লিখুন',
  resetInputPlaceholder: 'RESET লিখুন',
  clearEverything: 'সবকিছু মুছুন',
  undo: 'ফিরিয়ে আনুন',
  setupTitle: 'TaazaOps-এ স্বাগতম',
  setupSubtitle:
    'আপনার দোকানের নাম ও ধরন দিন যাতে পোস্টার ও আইটেম সাথে সাথে তৈরি থাকে।',
  setupShopNameLabel: 'দোকানের নাম',
  setupShopNamePlaceholder: 'যেমন শান্তি সুইটস অ্যান্ড বেকারি',
  setupShopTypeLabel: 'দোকানের ধরন',
  setupSkip: 'এখনই এড়িয়ে যান',
  setupStart: 'শুরু করুন',
  shopSetupTrigger: 'দোকান সেটআপ',
  aiSnapEstimate: 'AI ছবি থেকে অনুমান',
  analyzingPhoto: 'বিশ্লেষণ হচ্ছে...',
  expiryDateTimeOptional: 'অথবা মেয়াদোত্তীর্ণ তারিখ ও সময়',
  printTag: 'ট্যাগ প্রিন্ট',
  printSticker: 'স্টিকার প্রিন্ট করুন',
  taazaAiTitle: 'TaazaAI সহায়ক',
  speakReply: 'উত্তর বলুন',
  askPlaceholder: 'জিজ্ঞেস করুন বা বলুন: ২৫ রসগোল্লা ৮ ঘণ্টা...',
  send: 'পাঠান',
  listening: 'শুনছি...',
  settings: 'সেটিংস',
  quickLogTab: 'দ্রুত লগ',
  liveBoardTab: 'লাইভ বোর্ড',
  forecastTab: 'পূর্বাভাস ও টেস্ট',
  allInOneScroll: 'সব একসাথে',
  shopProfileSection: 'দোকানের তথ্য',
  backupRestoreSection: 'ব্যাকআপ ও ডেটা',
  alertsSection: 'অ্যালার্ট ও নোটিফিকেশন',
  dangerZoneSection: 'ডেটা রিসেট',
  muteSound: 'সাউন্ড বন্ধ করুন',
  unmuteSound: 'সাউন্ড চালু করুন',
  scanningVision: 'Gemini Vision দিয়ে ছবি স্ক্যান হচ্ছে...',
  soldOne: '-1 বিক্রি',
  clearance50Off: 'ক্লিয়ারেন্স ৫০% ছাড়',
  clearance50Active: '৫০% ছাড় চালু',
  expiredAction: 'মেয়াদোত্তীর্ণ',
  whatsappShare: 'WhatsApp শেয়ার',
  categories: {
    'Sweets/Chhena': 'মিষ্টি / ছানা',
    Bakery: 'বেকারি',
    Dairy: 'ডেয়ারি / দুগ্ধজাত',
    'Fried/Savory': 'তেলেভাজা / নোনতা',
    'Groceries/Dry': 'মুদি / শুকনো',
  },
  shopTypes: {
    'Sweet Shop': 'মিষ্টির দোকান',
    Bakery: 'বেকারি',
    'Dairy & Fresh': 'ডেয়ারি ও টাটকা',
    'Cafe/Snacks': 'ক্যাফে / স্ন্যাকস',
  },
  tierLabels: {
    fresh: 'টাটকা',
    push: 'বিক্রি বাড়ান',
    flash: 'ফ্ল্যাশ ছাড়',
    expired: 'মেয়াদোত্তীর্ণ',
  },
};

const DICTIONARIES: Record<LanguageCode, Translations> = {
  en: EN,
  hi: HI,
  bn: BN,
};

export const LANGUAGE_OPTIONS: Array<{
  code: LanguageCode;
  shortLabel: string;
  ariaLabel: string;
}> = [
  { code: 'en', shortLabel: 'EN', ariaLabel: 'Switch language to English' },
  { code: 'hi', shortLabel: 'हिंदी', ariaLabel: 'भाषा हिंदी में बदलें' },
  { code: 'bn', shortLabel: 'বাংলা', ariaLabel: 'ভাষা বাংলায় পরিবর্তন করুন' },
];

export function getTranslations(lang: LanguageCode): Translations {
  return DICTIONARIES[lang] ?? EN;
}
