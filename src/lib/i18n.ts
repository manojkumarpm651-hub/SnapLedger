import type { TargetLanguage } from './types';

const UI_LANG_STORAGE_KEY = 'snap_v2_language';

export const LANGUAGE_OPTIONS: { value: TargetLanguage; label: string }[] = [
  { value: 'English', label: 'English' },
  { value: 'Hindi', label: 'हिन्दी (Hindi)' },
  { value: 'Tamil', label: 'தமிழ் (Tamil)' },
  { value: 'Telugu', label: 'తెలుగు (Telugu)' },
  { value: 'Kannada', label: 'ಕನ್ನಡ (Kannada)' },
  { value: 'Marathi', label: 'मराठी (Marathi)' },
  { value: 'Gujarati', label: 'ગુજરાતી (Gujarati)' },
  { value: 'Bengali', label: 'বাংলা (Bengali)' },
  { value: 'Malayalam', label: 'മലയാളം (Malayalam)' },
  { value: 'Punjabi', label: 'ਪੰਜਾਬੀ (Punjabi)' },
];

export interface UiCopy {
  navScan: string;
  navInventory: string;
  navHistory: string;
  navManual: string;
  navTeam: string;
  navHelp: string;
  signIn: string;
  signOut: string;
  signingOut: string;
  connecting: string;
  languageSelectLabel: string;
  localBannerPrefix: string;
  localBannerSuffix: string;
  footerTagline: string;
  heroTitle: string;
  heroSubtitle: string;
  dropTitle: string;
  dropSubtitle: string;
  choosePhoto: string;
  takePhotoBtn: string;
  clearPhoto: string;
  extractBtn: string;
  sampleBtn: string;
  loadingSample: string;
  extractingTitle: string;
  buyerStateLabel: string;
  configureGstin: string;
  done: string;
  pasteQr: string;
  hideQr: string;
  complianceTitle: string;
  complianceSubtitle: string;
  bulletMultilingualTitle: string;
  bulletMultilingualDesc: string;
  bulletGstTitle: string;
  bulletGstDesc: string;
  bulletLedgerTitle: string;
  bulletLedgerDesc: string;
  casesPrompt: string;
  hindiCaseBtn: string;
  localShopCaseBtn: string;
  marutiCaseBtn: string;
  manualLink: string;
  backToScan: string;
  reviewTitle: string;
  tabVerify: string;
  tabDigital: string;
  commitBtn: string;
  submitForApprovalBtn: string;
  committingBtn: string;
  sourceDoc: string;
  vendorName: string;
  billType: string;
  billNumber: string;
  billDate: string;
  supplierGstin: string;
  printedTotal: string;
  lineItemsTitle: string;
  addLine: string;
  inventoryTitle: string;
  inventorySubtitle: string;
  exportCsv: string;
  reorderListBtn: string;
  trackedSkus: string;
  unitsOnHand: string;
  wacValuation: string;
  lowStockAlerts: string;
  allSkus: string;
  lowStock: string;
  searchPlaceholder: string;
  historyTitle: string;
  historySubtitle: string;
  exportGstr2b: string;
  historyEmpty: string;
  paidLabel: string;
  markPaidLabel: string;
  manualTitle: string;
  manualSubtitle: string;
  manualSaveBtn: string;
  confirmTitle: string;
  submittedTitle: string;
  viewInventory: string;
  scanAnother: string;
  authCompanyTab: string;
  authEmployeeTab: string;
  companyPortalTitle: string;
  employeePortalTitle: string;
  authIndividualChoice: string;
  authCompanyChoice: string;
  individualPortalTitle: string;
  individualPortalSubtitle: string;
  individualHeroTitle: string;
  individualHeroSubtitle: string;
  individualComplianceTitle: string;
  individualComplianceSubtitle: string;
  individualBulletLangTitle: string;
  individualBulletLangDesc: string;
  individualBulletMathTitle: string;
  individualBulletMathDesc: string;
  individualBulletKhataTitle: string;
  individualBulletKhataDesc: string;
  individualInventoryTitle: string;
  individualInventorySubtitle: string;
  individualHistoryTitle: string;
  individualHistorySubtitle: string;
  exportSimpleCsv: string;
  navIndividual: string;
  tourBtnLabel: string;
}

const ENGLISH_COPY: UiCopy = {
  navScan: 'Scan Bill',
  navInventory: 'Inventory',
  navHistory: 'Bill History',
  navManual: 'Manual Entry',
  navTeam: 'Company',
  navHelp: 'Help',
  signIn: 'Sign in with Google',
  signOut: 'Switch / Exit',
  signingOut: 'Signing out…',
  connecting: 'Connecting…',
  languageSelectLabel: 'UI and bill translation language',
  localBannerPrefix: 'Local Workspace ·',
  localBannerSuffix: 'Connect Google to sync across devices.',
  footerTagline:
    'SnapLedger · Multilingual B2B bill extraction, GST validation & stock ledger',
  heroTitle: 'Scan, translate & verify any vendor bill',
  heroSubtitle:
    'Capture with your phone camera or upload regional-language bills. Items are translated, verified against GST & TDS math, and matched to company stock.',
  dropTitle: 'Capture a bill photo or browse from your device',
  dropSubtitle: 'Supports Hindi, Tamil, Marathi, English printed & handwritten bills',
  choosePhoto: 'Upload file',
  takePhotoBtn: 'Camera Photo',
  clearPhoto: 'Clear photo',
  extractBtn: 'Extract & Translate Bill',
  sampleBtn: 'Sample Bill',
  loadingSample: 'Loading sample…',
  extractingTitle: 'Reading & translating your bill',
  buyerStateLabel: 'Company state',
  configureGstin: 'Company GSTIN',
  done: 'Done',
  pasteQr: 'Paste e-Invoice QR',
  hideQr: 'Hide QR input',
  complianceTitle: 'Built-in checks before stock updates',
  complianceSubtitle:
    'Every uploaded bill produces a verified digital invoice, TDS net payable, and SKU ledger match.',
  bulletMultilingualTitle: 'Multilingual extraction + Vendor Memory',
  bulletMultilingualDesc:
    'Translates regional bills into your language and remembers SKU, HSN & pack mappings per supplier.',
  bulletGstTitle: 'GSTIN, CGST/SGST vs IGST & GST 2.0',
  bulletGstDesc:
    'Checks 15-digit GSTIN checksums, state splits, date-aware slabs, Composition rules & e-Way limits.',
  bulletLedgerTitle: 'Inline math checks, TDS & B2B approvals',
  bulletLedgerDesc:
    'Explains every discrepancy inline, deducts TDS/advance, and routes employee bills for admin sign-off.',
  casesPrompt: 'Try a sample case study:',
  hindiCaseBtn: 'Open Hindi Bill Case',
  localShopCaseBtn: 'Open Kirana & Hardware Bill',
  marutiCaseBtn: 'Open Maruti Case Study',
  manualLink: 'Enter manually',
  backToScan: 'Back to Scan',
  reviewTitle: 'Review & verify bill',
  tabVerify: 'Verify & Match',
  tabDigital: 'Digital Invoice & JSON',
  commitBtn: 'Confirm & Commit Stock',
  submitForApprovalBtn: 'Submit for Admin Approval',
  committingBtn: 'Saving…',
  sourceDoc: 'Source Bill Document',
  vendorName: 'Vendor Name',
  billType: 'Bill Type',
  billNumber: 'Bill Number',
  billDate: 'Bill Date',
  supplierGstin: 'Supplier GSTIN',
  printedTotal: 'Printed Total (₹)',
  lineItemsTitle: 'Extracted Line Items & Ledger Matches',
  addLine: 'Add line',
  inventoryTitle: 'Company Stock Ledger',
  inventorySubtitle:
    'Stock quantities, Weighted Average Cost (WAC), latest landing rates, and HSN/GST classifications.',
  exportCsv: 'Export Inventory CSV',
  reorderListBtn: 'Copy Reorder List',
  trackedSkus: 'Tracked SKUs',
  unitsOnHand: 'Units on Hand',
  wacValuation: 'WAC Valuation',
  lowStockAlerts: 'Low Stock Alerts',
  allSkus: 'All SKUs',
  lowStock: 'Low Stock',
  searchPlaceholder: 'Search SKU or HSN code…',
  historyTitle: 'Bill History & Compliance Register',
  historySubtitle:
    'Audit trail of Digital Invoices, Admin approvals, GSTR-2B export, and 45d MSME / 180d ITC timers.',
  exportGstr2b: 'Export GSTR-2B CSV',
  historyEmpty: 'No bills recorded yet',
  paidLabel: 'Paid',
  markPaidLabel: 'Mark Paid',
  manualTitle: 'Enter bill items manually',
  manualSubtitle: 'Add purchased items directly with GSTIN, HSN, category, and MSME payment tracking.',
  manualSaveBtn: 'Save & Submit Bill',
  confirmTitle: 'Inventory updated',
  submittedTitle: 'Submitted for Admin approval',
  viewInventory: 'View Inventory',
  scanAnother: 'Scan Another Bill',
  authCompanyTab: 'Company Admin',
  authEmployeeTab: 'Employee Login',
  companyPortalTitle: 'Company Workspace & Registration',
  employeePortalTitle: 'Employee Receiving Portal',
  authIndividualChoice: 'Individual / Solo Shop',
  authCompanyChoice: 'Small Company (2–25 Staff)',
  individualPortalTitle: 'Individual & Solo Shop Sign In',
  individualPortalSubtitle:
    'Fast bill scanner & stock counter for solo kirana, retail & local shops—no corporate GSTIN, TDS, or approval queues.',
  individualHeroTitle: 'Scan, translate & track any bill',
  individualHeroSubtitle:
    'Take a photo or upload a regional receipt. Items are translated into your language, math-checked, and added to your personal stock.',
  individualComplianceTitle: 'Simple checks for your personal ledger',
  individualComplianceSubtitle:
    'Every receipt checks Qty × Rate math, detects duplicate entries, and tracks shop balances automatically.',
  individualBulletLangTitle: 'Multilingual receipt translation',
  individualBulletLangDesc:
    'Reads Hindi, Tamil, Marathi, English & regional receipts and translates items into your chosen language.',
  individualBulletMathTitle: 'Clean receipt math & stock merge',
  individualBulletMathDesc:
    'Verifies item totals against the printed receipt without corporate GSTIN, TDS, or MSME paperwork.',
  individualBulletKhataTitle: 'Party Khata & low-stock reminders',
  individualBulletKhataDesc:
    'Tracks unpaid shop balances, lets you set low-stock alerts, and copies one-tap WhatsApp payment notes.',
  individualInventoryTitle: 'Personal Stock & Items',
  individualInventorySubtitle:
    'Track quantities on hand, latest purchase rates, and editable low-stock alert thresholds.',
  individualHistoryTitle: 'Personal Receipts & Party Khata',
  individualHistorySubtitle:
    'Simple expense summary, unpaid shop balances, and one-tap payment reminders.',
  exportSimpleCsv: 'Export Receipts CSV',
  navIndividual: 'My Ledger',
  tourBtnLabel: 'App Tour',
};

function withBase(overrides: Partial<UiCopy>): UiCopy {
  return { ...ENGLISH_COPY, ...overrides };
}

export const UI_TRANSLATIONS: Record<TargetLanguage, UiCopy> = {
  English: ENGLISH_COPY,
  Hindi: withBase({
    navScan: 'बिल स्कैन',
    navInventory: 'इन्वेंटरी',
    navHistory: 'बिल इतिहास',
    navManual: 'मैनुअल',
    navTeam: 'कंपनी',
    signIn: 'Google से साइन इन',
    signOut: 'बाहर निकलें',
    signingOut: 'साइन आउट हो रहा है…',
    connecting: 'कनेक्ट हो रहा है…',
    languageSelectLabel: 'ऐप और बिल अनुवाद भाषा',
    localBannerPrefix: 'लोकल स्टोरेज ·',
    localBannerSuffix: 'क्लाउड सिंक के लिए Google जोड़ें।',
    heroTitle: 'किसी भी बिल को स्कैन, अनुवाद और सत्यापित करें',
    heroSubtitle:
      'फ़ोन कैमरे से फोटो लें या क्षेत्रीय बिल अपलोड करें। आइटम आपकी भाषा में अनुवादित होकर GST, TDS और कंपनी स्टॉक से मिलाए जाते हैं।',
    dropTitle: 'बिल की फोटो खींचें या डिवाइस से अपलोड करें',
    dropSubtitle: 'हिंदी, तमिल, मराठी, अंग्रेज़ी प्रिंटेड व हस्तलिखित बिल समर्थित',
    choosePhoto: 'फ़ाइल चुनें',
    takePhotoBtn: 'कैमरा फोटो',
    clearPhoto: 'फोटो हटाएँ',
    extractBtn: 'बिल निकालें और अनुवाद करें',
    sampleBtn: 'सैंपल बिल',
    loadingSample: 'लोड हो रहा है…',
    extractingTitle: 'आपका बिल पढ़ा और अनुवादित किया जा रहा है',
    buyerStateLabel: 'कंपनी राज्य',
    configureGstin: 'कंपनी GSTIN',
    done: 'हो गया',
    pasteQr: 'e-Invoice QR पेस्ट करें',
    hideQr: 'QR छुपाएँ',
    complianceTitle: 'स्टॉक अपडेट से पहले स्वतः जांच',
    complianceSubtitle:
      'हर बिल स्टॉक जोड़ने से पहले डिजिटल इनवॉइस, TDS देय राशि और लेजर मैच तैयार करता है।',
    bulletMultilingualTitle: 'बहुभाषी अनुवाद + विक्रेता मेमोरी',
    bulletMultilingualDesc:
      'चुनी भाषा में अनुवाद के साथ प्रत्येक विक्रेता के SKU, HSN और पैक नियम याद रखता है।',
    bulletGstTitle: 'GSTIN, CGST/SGST बनाम IGST और GST 2.0',
    bulletGstDesc:
      '15-अंकीय GSTIN चेकसम, राज्य-आधारित कर विभाजन, स्लैब और e-Way सीमा की जांच करता है।',
    bulletLedgerTitle: 'गणित जांच, TDS और B2B स्वीकृति',
    bulletLedgerDesc:
      'हर अंतर की व्याख्या दिखाता है और कर्मचारी बिल को एडमिन स्वीकृति के लिए भेजता है।',
    casesPrompt: 'तैयार केस स्टडी देखें:',
    hindiCaseBtn: 'हिंदी बिल केस खोलें',
    localShopCaseBtn: 'किराना व हार्डवेयर बिल खोलें',
    marutiCaseBtn: 'मारुति केस स्टडी खोलें',
    manualLink: 'मैनुअल दर्ज करें',
    backToScan: 'स्कैन पर वापस जाएँ',
    reviewTitle: 'बिल की समीक्षा और सत्यापन',
    tabVerify: 'सत्यापन और मिलान',
    tabDigital: 'डिजिटल इनवॉइस व JSON',
    commitBtn: 'पुष्टि करें और स्टॉक जोड़ें',
    submitForApprovalBtn: 'एडमिन स्वीकृति के लिए भेजें',
    committingBtn: 'सेव हो रहा है…',
    sourceDoc: 'मूल बिल दस्तावेज़',
    vendorName: 'विक्रेता का नाम',
    billType: 'बिल प्रकार',
    billNumber: 'बिल संख्या',
    billDate: 'बिल दिनांक',
    supplierGstin: 'विक्रेता GSTIN',
    printedTotal: 'मुद्रित कुल (₹)',
    lineItemsTitle: 'निकाले गए आइटम और लेजर मिलान',
    addLine: 'पंक्ति जोड़ें',
    inventoryTitle: 'कंपनी इन्वेंटरी लेजर',
    inventorySubtitle: 'स्टॉक मात्रा, भारित औसत लागत (WAC), नवीनतम दर और HSN/GST विवरण।',
    exportCsv: 'इन्वेंटरी CSV डाउनलोड करें',
    reorderListBtn: 'रीऑर्डर लिस्ट कॉपी करें',
    trackedSkus: 'कुल SKU',
    unitsOnHand: 'उपलब्ध इकाइयाँ',
    wacValuation: 'WAC स्टॉक मूल्य',
    lowStockAlerts: 'कम स्टॉक अलर्ट',
    allSkus: 'सभी SKU',
    lowStock: 'कम स्टॉक',
    searchPlaceholder: 'SKU या HSN कोड खोजें…',
    historyTitle: 'बिल इतिहास और अनुपालन रजिस्टर',
    historySubtitle: 'डिजिटल इनवॉइस, एडमिन स्वीकृति, GSTR-2B एक्सपोर्ट और 45-दिन MSME ट्रैकर।',
    exportGstr2b: 'GSTR-2B CSV डाउनलोड करें',
    historyEmpty: 'अभी कोई बिल सेव नहीं है',
    paidLabel: 'भुगतान पूर्ण',
    markPaidLabel: 'भुगतान दर्ज करें',
    manualTitle: 'बिल आइटम मैनुअल दर्ज करें',
    manualSubtitle: 'GSTIN, HSN और श्रेणी के साथ सीधे आइटम जोड़ें।',
    manualSaveBtn: 'सेव करें और बिल भेजें',
    confirmTitle: 'इन्वेंटरी अपडेट हो गई',
    submittedTitle: 'एडमिन स्वीकृति के लिए भेजा गया',
    viewInventory: 'इन्वेंटरी देखें',
    scanAnother: 'अगला बिल स्कैन करें',
    authCompanyTab: 'कंपनी एडमिन',
    authEmployeeTab: 'कर्मचारी लॉगिन',
    companyPortalTitle: 'कंपनी पंजीकरण और एडमिन पोर्टल',
    employeePortalTitle: 'कर्मचारी बिल प्रविष्टि पोर्टल',
    authIndividualChoice: 'व्यक्तिगत / एकल दुकान',
    authCompanyChoice: 'छोटी कंपनी (2–25 स्टाफ)',
    individualPortalTitle: 'व्यक्तिगत व एकल दुकान लॉगिन',
    individualPortalSubtitle: 'किराना व लोकल दुकान के लिए आसान बिल स्कैनर—बिना कंपनी GSTIN, TDS या एडमिन स्वीकृति के।',
    individualHeroTitle: 'कोई भी बिल स्कैन, अनुवाद और सेव करें',
    individualHeroSubtitle: 'फोटो लें या क्षेत्रीय बिल अपलोड करें। आइटम आपकी भाषा में अनुवादित होकर कुल राशि जांच और स्टॉक में जुड़ते हैं।',
    individualInventoryTitle: 'व्यक्तिगत स्टॉक और आइटम',
    individualHistoryTitle: 'व्यक्तिगत रसीदें और पार्टी खाता',
    exportSimpleCsv: 'रसीद CSV डाउनलोड करें',
    navIndividual: 'मेरा खाता',
    tourBtnLabel: 'ऐप टूर',
  }),
  Tamil: withBase({
    navScan: 'பில் ஸ்கேன்',
    navInventory: 'சரக்கு',
    navHistory: 'பில் வரலாறு',
    navManual: 'கைமுறை பதிவு',
    navTeam: 'நிறுவனம்',
    signIn: 'Google உள்நுழைவு',
    signOut: 'வெளியேறு',
    heroTitle: 'எந்த பில்லையும் ஸ்கேன், மொழிபெயர்ப்பு & சரிபார்க்கவும்',
    heroSubtitle:
      'அச்சிடப்பட்ட அல்லது கையெழுத்து பில்களை பதிவேற்றவும். பொருட்கள் உங்கள் மொழியில் மொழிபெயர்க்கப்பட்டு GST மற்றும் சரக்குடன் பொருத்தப்படும்.',
    dropTitle: 'பில்லைப் படம் எடுக்கவும் அல்லது கோப்பைத் தேர்ந்தெடுக்கவும்',
    dropSubtitle: 'தமிழ், இந்தி, மராத்தி, ஆங்கில பில்கள் ஆதரிக்கப்படும்',
    choosePhoto: 'படத்தைத் தேர்வு செய்க',
    takePhotoBtn: 'கேமரா படம்',
    clearPhoto: 'படத்தை நீக்கு',
    extractBtn: 'பில்லை பிரித்து மொழிபெயர்க்கவும்',
    sampleBtn: 'மாதிரி பில் ஏற்றுக',
    buyerStateLabel: 'நிறுவன மாநிலம்',
    configureGstin: 'நிறுவன GSTIN',
    done: 'முடிந்தது',
    pasteQr: 'e-Invoice QR ஒட்டு',
    hideQr: 'QR மறை',
    complianceTitle: 'சரக்கு பதிவுக்கு முன் தானியங்கி சரிபார்ப்பு',
    complianceSubtitle:
      'ஒவ்வொரு பில்லும் டிஜிட்டல் பில், TDS தொகை மற்றும் சரக்கு பொருத்தத்தை உருவாக்கும்.',
    casesPrompt: 'மாதிரி பில் வழக்குகளைச் சோதிக்கவும்:',
    hindiCaseBtn: 'இந்தி பில் மாதிரி',
    marutiCaseBtn: 'மாருதி மாதிரி',
    manualLink: 'கைமுறையாக உள்ளிடவும்',
    backToScan: 'ஸ்கேனுக்குத் திரும்பு',
    reviewTitle: 'பில் சரிபார்ப்பு',
    tabVerify: 'சரிபார் & பொருத்து',
    tabDigital: 'டிஜிட்டல் பில் & JSON',
    commitBtn: 'உறுதிசெய்து சரக்கில் சேர்',
    submitForApprovalBtn: 'நிர்வாக ஒப்புதலுக்கு அனுப்பு',
    inventoryTitle: 'முதன்மை சரக்கு கணக்கு',
    exportCsv: 'CSV பதிவிறக்கு',
    historyTitle: 'பில் வரலாறு & GST பதிவு',
    exportGstr2b: 'GSTR-2B CSV பதிவிறக்கு',
    paidLabel: 'செலுத்தப்பட்டது',
    markPaidLabel: 'செலுத்தியதாகக் குறி',
    manualTitle: 'பொருட்களை கைமுறையாக உள்ளிடவும்',
    manualSaveBtn: 'சேமித்து பில்லை அனுப்பு',
    confirmTitle: 'சரக்கு புதுப்பிக்கப்பட்டது',
    submittedTitle: 'நிர்வாக ஒப்புதலுக்கு அனுப்பப்பட்டது',
    viewInventory: 'சரக்கைக் காண்க',
    scanAnother: 'மற்றொரு பில் ஸ்கேன் செய்க',
    authCompanyTab: 'நிறுவன நிர்வாகம்',
    authEmployeeTab: 'ஊழியர் உள்நுழைவு',
    companyPortalTitle: 'நிறுவன பதிவு & நிர்வாகம்',
    employeePortalTitle: 'ஊழியர் பில் பதிவு போர்டல்',
    authIndividualChoice: 'தனிநபர்',
    authCompanyChoice: 'நிறுவனம்',
    individualPortalTitle: 'தனிநபர் பதிவு & உள்நுழைவு',
    navIndividual: 'என் கணக்கு',
    tourBtnLabel: 'செயலி சுற்றுலா',
  }),
  Telugu: withBase({
    navScan: 'బిల్ స్కాన్',
    navInventory: 'ఇన్వెంటరీ',
    navHistory: 'బిల్ చరిత్ర',
    navManual: 'మాన్యువల్ ఎంట్రీ',
    signIn: 'Google తో సైన్ ఇన్',
    signOut: 'సైన్ అవుట్',
    heroTitle: 'ఏ బిల్లునైనా స్కాన్, అనువాదం & ధృవీకరించండి',
    heroSubtitle:
      'ప్రింటెడ్ లేదా చేతిరాత బిల్లులను అప్‌లోడ్ చేయండి. మీ ఎంచుకున్న భాషలోకి అనువదించి GST మరియు స్టాక్‌తో సరిపోల్చబడుతుంది.',
    choosePhoto: 'బిల్ ఫోటోను ఎంచుకోండి',
    extractBtn: 'బిల్ సంగ్రహించి అనువదించండి',
    sampleBtn: 'నమూనా బిల్ లోడ్ చేయండి',
    hindiCaseBtn: 'హిందీ బిల్ కేసు',
    marutiCaseBtn: 'మారుతి కేసు స్టడీ',
    manualLink: 'మాన్యువల్‌గా నమోదు చేయండి',
    backToScan: 'స్కాన్‌కు తిరిగి వెళ్ళండి',
    reviewTitle: 'బిల్ సమీక్ష & ధృవీకరణ',
    tabVerify: 'ధృవీకరించు & సరిపోల్చు',
    tabDigital: 'డిజిటల్ ఇన్వాయిస్ & JSON',
    commitBtn: 'నిర్ధారించి స్టాక్‌లో చేర్చండి',
    inventoryTitle: 'మాస్టర్ ఇన్వెంటరీ లెడ్జర్',
    exportCsv: 'ఇన్వెంటరీ CSV ఎగుమతి',
    historyTitle: 'బిల్ చరిత్ర & GST రిజిస్టర్',
    exportGstr2b: 'GSTR-2B CSV ఎగుమతి',
    paidLabel: 'చెల్లించబడింది',
    markPaidLabel: 'చెల్లించినట్లు గుర్తు',
    manualTitle: 'బిల్ ఐటెమ్స్ మాన్యువల్‌గా నమోదు చేయండి',
    manualSaveBtn: 'సేవ్ & స్టాక్ అప్‌డేట్',
    confirmTitle: 'ఇన్వెంటరీ అప్‌డేట్ అయింది',
    viewInventory: 'ఇన్వెంటరీ చూడండి',
    scanAnother: 'మరో బిల్ స్కాన్ చేయండి',
  }),
  Kannada: withBase({
    navScan: 'ಬಿಲ್ ಸ್ಕ್ಯಾನ್',
    navInventory: 'ದಾಸ್ತಾನು',
    navHistory: 'ಬಿಲ್ ಇತಿಹಾಸ',
    navManual: 'ಮ್ಯಾನುಯಲ್ ಎಂಟ್ರಿ',
    signIn: 'Google ಸೈನ್ ಇನ್',
    signOut: 'ಸೈನ್ ಔಟ್',
    heroTitle: 'ಯಾವುದೇ ಬಿಲ್ ಅನ್ನು ಸ್ಕ್ಯಾನ್, ಅನುವಾದ ಮತ್ತು ಪರಿಶೀಲಿಸಿ',
    heroSubtitle:
      'ಮುದ್ರಿತ ಅಥವಾ ಕೈಬರಹದ ಬಿಲ್‌ಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ. ಆಯ್ಕೆಮಾಡಿದ ಭಾಷೆಗೆ ಅನುವಾದಿಸಿ GST ಮತ್ತು ಸ್ಟಾಕ್ ಜೊತೆ ಹೊಂದಿಸಲಾಗುತ್ತದೆ.',
    choosePhoto: 'ಬಿಲ್ ಫೋಟೋ ಆಯ್ಕೆಮಾಡಿ',
    extractBtn: 'ಬಿಲ್ ಓದಿ ಮತ್ತು ಅನುವಾದಿಸಿ',
    sampleBtn: 'ಮಾದರಿ ಬಿಲ್ ಲೋಡ್ ಮಾಡಿ',
    hindiCaseBtn: 'ಹಿಂದಿ ಬಿಲ್ ಮಾದರಿ',
    marutiCaseBtn: 'ಮಾರುತಿ ಕೇಸ್ ಸ್ಟಡಿ',
    manualLink: 'ಮ್ಯಾನುಯಲ್ ಆಗಿ ನಮೂದಿಸಿ',
    backToScan: 'ಸ್ಕ್ಯಾನ್‌ಗೆ ಹಿಂತಿರುಗಿ',
    reviewTitle: 'ಬಿಲ್ ಪರಿಶೀಲನೆ',
    tabVerify: 'ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಹೊಂದಿಸಿ',
    tabDigital: 'ಡಿಜಿಟಲ್ ಇನ್‌ವಾಯ್ಸ್ & JSON',
    commitBtn: 'ದೃಢೀಕರಿಸಿ ಸ್ಟಾಕ್‌ಗೆ ಸೇರಿಸಿ',
    inventoryTitle: 'ಮಾಸ್ಟರ್ ದಾಸ್ತಾನು ಲೆಡ್ಜರ್',
    exportCsv: 'CSV ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ',
    historyTitle: 'ಬಿಲ್ ಇತಿಹಾಸ ಮತ್ತು GST ರಿಜಿಸ್ಟರ್',
    exportGstr2b: 'GSTR-2B CSV ಡೌನ್‌ಲೋಡ್',
    paidLabel: 'ಪಾವತಿಸಲಾಗಿದೆ',
    markPaidLabel: 'ಪಾವತಿ ಗುರುತಿಸಿ',
    manualTitle: 'ಐಟಂಗಳನ್ನು ಮ್ಯಾನುಯಲ್ ಆಗಿ ಸೇರಿಸಿ',
    manualSaveBtn: 'ಉಳಿಸಿ ಮತ್ತು ಸ್ಟಾಕ್ ಅಪ್‌ಡೇಟ್ ಮಾಡಿ',
    confirmTitle: 'ದಾಸ್ತಾನು ಅಪ್‌ಡೇಟ್ ಆಗಿದೆ',
    viewInventory: 'ದಾಸ್ತಾನು ನೋಡಿ',
    scanAnother: 'ಮತ್ತೊಂದು ಬಿಲ್ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ',
  }),
  Marathi: withBase({
    navScan: 'बिल स्कॅन',
    navInventory: 'इन्व्हेंटरी',
    navHistory: 'बिल इतिहास',
    navManual: 'मॅन्युअल एंट्री',
    signIn: 'Google ने साइन इन करा',
    signOut: 'साइन आउट',
    heroTitle: 'कोणतेही बिल स्कॅन, भाषांतर आणि पडताळणी करा',
    heroSubtitle:
      'छापील किंवा हस्तलिखित बिले अपलोड करा. निवडलेल्या भाषेत भाषांतर करून GST आणि स्टॉकशी जुळवले जाते.',
    choosePhoto: 'बिलाचा फोटो निवडा',
    extractBtn: 'बिल काढा आणि भाषांतर करा',
    sampleBtn: 'नमुना बिल लोड करा',
    hindiCaseBtn: 'हिंदी बिल नमुना',
    marutiCaseBtn: 'मारुती केस स्टडी',
    manualLink: 'मॅन्युअल नोंदवा',
    backToScan: 'स्कॅनवर परत जा',
    reviewTitle: 'बिल तपासणी व पडताळणी',
    tabVerify: 'पडताळणी व लेजर मॅच',
    tabDigital: 'डिजिटल इनव्हॉइस व JSON',
    commitBtn: 'निश्चित करून स्टॉकमध्ये जोडा',
    inventoryTitle: 'मास्टर इन्व्हेंटरी लेजर',
    exportCsv: 'CSV डाउनलोड करा',
    historyTitle: 'बिल इतिहास व अनुपालन नोंदवही',
    exportGstr2b: 'GSTR-2B CSV डाउनलोड करा',
    paidLabel: 'पैसे दिले',
    markPaidLabel: 'पैसे दिले म्हणून चिन्हांकित करा',
    manualTitle: 'बिल वस्तू मॅन्युअल नोंदवा',
    manualSaveBtn: 'जतन करा व स्टॉक अपडेट करा',
    confirmTitle: 'इन्व्हेंटरी अपडेट झाली',
    viewInventory: 'इन्व्हेंटरी पहा',
    scanAnother: 'पुढील बिल स्कॅन करा',
  }),
  Gujarati: withBase({
    navScan: 'બિલ સ્કેન',
    navInventory: 'ઇન્વેન્ટરી',
    navHistory: 'બિલ ઇતિહાસ',
    navManual: 'મેન્યુઅલ એન્ટ્રી',
    signIn: 'Google વડે સાઇન ઇન',
    signOut: 'સાઇન આઉટ',
    heroTitle: 'કોઈપણ બિલ સ્કેન, અનુવાદ અને ચકાસણી કરો',
    heroSubtitle:
      'પ્રિન્ટેડ કે હસ્તલિખિત બિલ અપલોડ કરો. તમારી પસંદ કરેલી ભાષામાં અનુવાદ કરીને GST અને સ્ટોક સાથે મેળવવામાં આવે છે.',
    choosePhoto: 'બિલ ફોટો પસંદ કરો',
    extractBtn: 'બિલ વાંચો અને અનુવાદ કરો',
    sampleBtn: 'સેમ્પલ બિલ લોડ કરો',
    hindiCaseBtn: 'હિન્દી બિલ કેસ',
    marutiCaseBtn: 'મારુતિ કેસ સ્ટડી',
    manualLink: 'મેન્યુઅલ ઉમેરો',
    backToScan: 'સ્કેન પર પાછા જાઓ',
    reviewTitle: 'બિલ ચકાસણી',
    tabVerify: 'ચકાસણી અને લેજર મેચ',
    tabDigital: 'ડિજિટલ ઇન્વૉઇસ અને JSON',
    commitBtn: 'પુષ્ટિ કરી સ્ટોકમાં ઉમેરો',
    inventoryTitle: 'માસ્ટર ઇન્વેન્ટરી લેજર',
    exportCsv: 'CSV ડાઉનલોડ કરો',
    historyTitle: 'બિલ ઇતિહાસ અને GST રજિસ્ટર',
    exportGstr2b: 'GSTR-2B CSV ડાઉનલોડ કરો',
    paidLabel: 'ચૂકવાયેલ',
    markPaidLabel: 'ચૂકવાયેલ નોંધો',
    manualTitle: 'બિલની વસ્તુઓ મેન્યુઅલ દાખલ કરો',
    manualSaveBtn: 'સેવ કરો અને સ્ટોક અપડેટ કરો',
    confirmTitle: 'ઇન્વેન્ટરી અપડેટ થઈ',
    viewInventory: 'ઇન્વેન્ટરી જુઓ',
    scanAnother: 'બીજું બિલ સ્કેન કરો',
  }),
  Bengali: withBase({
    navScan: 'বিল স্ক্যান',
    navInventory: 'ইনভেন্টরি',
    navHistory: 'বিল ইতিহাস',
    navManual: 'ম্যানুয়াল এন্ট্রি',
    signIn: 'Google সাইন ইন',
    signOut: 'সাইন আউট',
    heroTitle: 'যেকোনো বিল স্ক্যান, অনুবাদ ও যাচাই করুন',
    heroSubtitle:
      'প্রিন্টেড বা হাতে লেখা বিল আপলোড করুন। আপনার নির্বাচিত ভাষায় অনুবাদ করে GST ও স্টকের সাথে মিলিয়ে নেওয়া হবে।',
    choosePhoto: 'বিলের ছবি বাছুন',
    extractBtn: 'বিল পড়ুন ও অনুবাদ করুন',
    sampleBtn: 'নমুনা বিল লোড করুন',
    hindiCaseBtn: 'হিন্দি বিল কেস',
    marutiCaseBtn: 'মারুতি কেস স্টাডি',
    manualLink: 'ম্যানুয়ালি লিখুন',
    backToScan: 'স্ক্যানে ফিরে যান',
    reviewTitle: 'বিল পর্যালোচনা ও যাচাই',
    tabVerify: 'যাচাই ও লেজার মিল',
    tabDigital: 'ডিজিটাল ইনভয়েস ও JSON',
    commitBtn: 'নিশ্চিত করে স্টকে যোগ করুন',
    inventoryTitle: 'মাস্টার ইনভেন্টরি লেজার',
    exportCsv: 'CSV ডাউনলোড করুন',
    historyTitle: 'বিল ইতিহাস ও কমপ্লায়েন্স রেজিস্টার',
    exportGstr2b: 'GSTR-2B CSV ডাউনলোড',
    paidLabel: 'পরিশোধিত',
    markPaidLabel: 'পরিশোধিত চিহ্নিত করুন',
    manualTitle: 'ম্যানুয়ালি আইটেম লিখুন',
    manualSaveBtn: 'সেভ ও স্টক আপডেট',
    confirmTitle: 'ইনভেন্টরি আপডেট হয়েছে',
    viewInventory: 'ইনভেন্টরি দেখুন',
    scanAnother: 'আরেকটি বিল স্ক্যান করুন',
  }),
  Malayalam: withBase({
    navScan: 'ബിൽ സ്കാൻ',
    navInventory: 'സ്റ്റോക്ക്',
    navHistory: 'ബിൽ ചരിത്രം',
    navManual: 'മാനുവൽ എൻട്രി',
    signIn: 'Google സൈൻ ഇൻ',
    signOut: 'സൈൻ ഔട്ട്',
    heroTitle: 'ഏത് ബില്ലും സ്കാൻ, വിവർത്തനം & പരിശോധന നടത്തുക',
    heroSubtitle:
      'പ്രിന്റഡ് അല്ലെങ്കിൽ കൈയ്യക്ഷര ബില്ലുകൾ അപ്‌ലോഡ് ചെയ്യുക. തിരഞ്ഞെടുത്ത ഭാഷയിലേക്ക് വിവർത്തനം ചെയ്ത് GST, സ്റ്റോക്ക് എന്നിവയുമായി പൊരുത്തപ്പെടുത്തുന്നു.',
    choosePhoto: 'ബിൽ ഫോട്ടോ തിരഞ്ഞെടുക്കുക',
    extractBtn: 'ബിൽ വായിച്ച് വിവർത്തനം ചെയ്യുക',
    sampleBtn: 'സാമ്പിൾ ബിൽ ലോഡ് ചെയ്യുക',
    hindiCaseBtn: 'ഹിന്ദി ബിൽ കേസ്',
    marutiCaseBtn: 'മാരുതി കേസ് സ്റ്റഡി',
    manualLink: 'മാനുവലായി നൽകുക',
    backToScan: 'സ്കാനിലേക്ക് മടങ്ങുക',
    reviewTitle: 'ബിൽ പരിശോധന',
    tabVerify: 'പരിശോധന & ലെഡ്ജർ',
    tabDigital: 'ഡിജിറ്റൽ ഇൻവോയ്സ് & JSON',
    commitBtn: 'സ്ഥിരീകരിച്ച് സ്റ്റോക്കിൽ ചേർക്കുക',
    inventoryTitle: 'മാസ്റ്റർ ഇൻവെന്ററി ലെഡ്ജർ',
    exportCsv: 'CSV ഡൗൺലോഡ്',
    historyTitle: 'ബിൽ ചരിത്രം & GST രജിസ്റ്റർ',
    exportGstr2b: 'GSTR-2B CSV ഡൗൺലോഡ്',
    paidLabel: 'അടച്ചു',
    markPaidLabel: 'അടച്ചതായി രേഖപ്പെടുത്തുക',
    manualTitle: 'ബിൽ ഇനങ്ങൾ മാനുവലായി ചേർക്കുക',
    manualSaveBtn: 'സേവ് ചെയ്ത് സ്റ്റോക്ക് അപ്ഡേറ്റ് ചെയ്യുക',
    confirmTitle: 'സ്റ്റോക്ക് അപ്ഡേറ്റ് ചെയ്തു',
    viewInventory: 'സ്റ്റോക്ക് കാണുക',
    scanAnother: 'മറ്റൊരു ബിൽ സ്കാൻ ചെയ്യുക',
  }),
  Punjabi: withBase({
    navScan: 'ਬਿੱਲ ਸਕੈਨ',
    navInventory: 'ਇਨਵੈਂਟਰੀ',
    navHistory: 'ਬਿੱਲ ਇਤਿਹਾਸ',
    navManual: 'ਮੈਨੂਅਲ ਐਂਟਰੀ',
    signIn: 'Google ਨਾਲ ਸਾਈਨ ਇਨ',
    signOut: 'ਸਾਈਨ ਆਊਟ',
    heroTitle: 'ਕਿਸੇ ਵੀ ਬਿੱਲ ਨੂੰ ਸਕੈਨ, ਅਨੁਵਾਦ ਅਤੇ ਤਸਦੀਕ ਕਰੋ',
    heroSubtitle:
      'ਪ੍ਰਿੰਟ ਜਾਂ ਹੱਥ-ਲਿਖਤ ਬਿੱਲ ਅਪਲੋਡ ਕਰੋ। ਚੁਣੀ ਗਈ ਭਾਸ਼ਾ ਵਿੱਚ ਅਨੁਵਾਦ ਕਰਕੇ GST ਨਿਯਮਾਂ ਅਤੇ ਸਟਾਕ ਨਾਲ ਮਿਲਾਇਆ ਜਾਂਦਾ ਹੈ।',
    choosePhoto: 'ਬਿੱਲ ਫੋਟੋ ਚੁਣੋ',
    extractBtn: 'ਬਿੱਲ ਪੜ੍ਹੋ ਅਤੇ ਅਨੁਵਾਦ ਕਰੋ',
    sampleBtn: 'ਸੈਂਪਲ ਬਿੱਲ ਲੋਡ ਕਰੋ',
    hindiCaseBtn: 'ਹਿੰਦੀ ਬਿੱਲ ਕੇਸ',
    marutiCaseBtn: 'ਮਾਰੂਤੀ ਕੇਸ ਸਟੱਡੀ',
    manualLink: 'ਮੈਨੂਅਲ ਦਰਜ ਕਰੋ',
    backToScan: 'ਸਕੈਨ ਤੇ ਵਾਪਸ ਜਾਓ',
    reviewTitle: 'ਬਿੱਲ ਸਮੀਖਿਆ ਅਤੇ ਤਸਦੀਕ',
    tabVerify: 'ਤਸਦੀਕ ਅਤੇ ਲੇਜਰ ਮੈਚ',
    tabDigital: 'ਡਿਜੀਟਲ ਇਨਵੌਇਸ ਅਤੇ JSON',
    commitBtn: 'ਪੁਸ਼ਟੀ ਕਰਕੇ ਸਟਾਕ ਵਿੱਚ ਜੋੜੋ',
    inventoryTitle: 'ਮਾਸਟਰ ਇਨਵੈਂਟਰੀ ਲੇਜਰ',
    exportCsv: 'CSV ਡਾਊਨਲੋਡ ਕਰੋ',
    historyTitle: 'ਬਿੱਲ ਇਤਿਹਾਸ ਅਤੇ GST ਰਜਿਸਟਰ',
    exportGstr2b: 'GSTR-2B CSV ਡਾਊਨਲੋਡ',
    paidLabel: 'ਭੁਗਤਾਨ ਹੋਇਆ',
    markPaidLabel: 'ਭੁਗਤਾਨ ਦਰਜ ਕਰੋ',
    manualTitle: 'ਬਿੱਲ ਆਈਟਮਾਂ ਮੈਨੂਅਲ ਦਰਜ ਕਰੋ',
    manualSaveBtn: 'ਸੇਵ ਕਰੋ ਅਤੇ ਸਟਾਕ ਅੱਪਡੇਟ ਕਰੋ',
    confirmTitle: 'ਇਨਵੈਂਟਰੀ ਅੱਪਡੇਟ ਹੋ ਗਈ',
    viewInventory: 'ਇਨਵੈਂਟਰੀ ਦੇਖੋ',
    scanAnother: 'ਅਗਲਾ ਬਿੱਲ ਸਕੈਨ ਕਰੋ',
  }),
};

export function getUiCopy(lang: TargetLanguage): UiCopy {
  return UI_TRANSLATIONS[lang] ?? ENGLISH_COPY;
}

export function loadUiLanguage(): TargetLanguage {
  try {
    const raw = localStorage.getItem(UI_LANG_STORAGE_KEY);
    if (raw && raw in UI_TRANSLATIONS) {
      return raw as TargetLanguage;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'English';
}

export function saveUiLanguage(lang: TargetLanguage) {
  try {
    localStorage.setItem(UI_LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage write errors
  }
}
