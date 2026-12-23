import { computeGstinCheckDigit } from './guardrails';
import type { RawExtractionPayload } from './types';

function makeValidGstin(prefix14: string): string {
  return `${prefix14}${computeGstinCheckDigit(prefix14)}`;
}

/**
 * Exact de-risk test payload documented in Snap-to-Stock v1 (Maruti Computech handwritten quotation)
 * where the initial model hallucinated 18% GST and inflated the grand total despite ₹2,00,000 circled in red.
 */
export const MARUTI_DERISK_PAYLOAD: RawExtractionPayload = {
  vendor_name: 'Maruti Computech',
  bill_number: null,
  bill_date: '2024-06-17',
  bill_type: 'Quotation / Cash Memo',
  detected_language: 'English (Handwritten)',
  target_language: 'English',
  subtotal: 177000,
  total_gst: null,
  freight_charges: 0,
  additional_discount: 0,
  round_off: 0,
  grand_total: 177000,
  extraction_notes:
    'Early de-risk test on Maruti Computech quotation: model assumed 18% GST that was not printed on the quotation, inflating computed total to ₹2,08,860 vs ₹1,77,000 pre-tax subtotal (with ₹2,00,000 circled in red as negotiated cash price).',
  line_items: [
    { item_name: 'Cabinet - Lian Li Lancool III', hsn_code: null, quantity: 1, unit: 'PCS', rate: 4400, discount: 0, discount_type: 'amount', tax_mode: 'exclusive', gst_percent: 18, line_total: 5192, confidence: 1.0 },
    { item_name: 'Processor - Ryzen 7700X', hsn_code: null, quantity: 1, unit: 'PCS', rate: 24000, discount: 0, discount_type: 'amount', tax_mode: 'exclusive', gst_percent: 18, line_total: 28320, confidence: 1.0 },
    { item_name: 'Motherboard - B650M Aorus Elite AX', hsn_code: null, quantity: 1, unit: 'PCS', rate: 16000, discount: 0, discount_type: 'amount', tax_mode: 'exclusive', gst_percent: 18, line_total: 18880, confidence: 1.0 },
    { item_name: 'Memory (RAM) - CL30 16x2 32GB', hsn_code: null, quantity: 2, unit: 'PCS', rate: 13500, discount: 0, discount_type: 'amount', tax_mode: 'exclusive', gst_percent: 18, line_total: 31860, confidence: 0.78 },
    { item_name: 'SSD - WD Black SN850X 2TB', hsn_code: null, quantity: 1, unit: 'PCS', rate: 30800, discount: 0, discount_type: 'amount', tax_mode: 'exclusive', gst_percent: 18, line_total: 36344, confidence: 1.0 },
    { item_name: 'Hard Disk - Seagate IronWolf 6TB', hsn_code: null, quantity: 1, unit: 'PCS', rate: 16500, discount: 0, discount_type: 'amount', tax_mode: 'exclusive', gst_percent: 18, line_total: 19470, confidence: 1.0 },
    { item_name: 'Graphics Card - RTX 4060Ti 16GB', hsn_code: null, quantity: 1, unit: 'PCS', rate: 46500, discount: 0, discount_type: 'amount', tax_mode: 'exclusive', gst_percent: 18, line_total: 54870, confidence: 0.81 },
    { item_name: 'SMPS (PSU) - MSI MAG A850GL', hsn_code: null, quantity: 1, unit: 'PCS', rate: 7400, discount: 0, discount_type: 'amount', tax_mode: 'exclusive', gst_percent: 18, line_total: 8732, confidence: 1.0 },
    { item_name: 'CPU Cooler - DeepCool AK620', hsn_code: null, quantity: 1, unit: 'PCS', rate: 4400, discount: 0, discount_type: 'amount', tax_mode: 'exclusive', gst_percent: 18, line_total: 5192, confidence: 1.0 },
  ],
};

/**
 * Multilingual Hindi (Devanagari) wholesale GST Tax Invoice case study demonstrating:
 * - Automatic Hindi -> English item translation while preserving original script
 * - Valid Karnataka GSTIN Mod-36 checksum & CGST/SGST intra-state split
 * - GST 2.0 (post 2025-09-22) 5% and 18% slabs, % discount, pack multiplier, and Section 170 round-off
 */
export const HINDI_DISTRIBUTOR_SAMPLE: RawExtractionPayload = {
  vendor_name: 'Mahalakshmi Wholesale Traders (महालक्ष्मी होलसेल ट्रेडर्स)',
  supplier_gstin: makeValidGstin('29AABCM1234K1Z'),
  buyer_gstin: makeValidGstin('29AABCB5678L1Z'),
  place_of_supply: 'Karnataka (29)',
  bill_number: 'MWT/2026-27/0418',
  bill_date: '2026-10-14',
  bill_type: 'Tax Invoice',
  detected_language: 'Hindi (Devanagari)',
  target_language: 'English',
  subtotal: 28560,
  total_gst: 3456,
  freight_charges: 250,
  additional_discount: 0,
  round_off: 0,
  grand_total: 32266,
  extraction_notes:
    'Translated 3 Devanagari Hindi line items to English while preserving original printed descriptions. Applied 5% GST 2.0 merit slab on staples and 18% on peripherals, plus ₹250 freight charges.',
  line_items: [
    {
      item_name: 'Pure Desi Ghee Tin (15 Kg)',
      original_item_name: 'शुद्ध देसी घी टिन (15 किग्रा)',
      hsn_code: '04059020',
      quantity: 2,
      pack_multiplier: 1,
      unit: 'TIN',
      rate: 7200,
      discount: 10,
      discount_type: 'percent',
      tax_mode: 'exclusive',
      gst_percent: 5,
      cgst_percent: 2.5,
      sgst_percent: 2.5,
      igst_percent: null,
      line_total: 13608,
      confidence: 0.94,
    },
    {
      item_name: 'Intel Core i5-12400F Processor',
      original_item_name: 'इंटेल कोर i5-12400F प्रोसेसर',
      hsn_code: '84733010',
      quantity: 1,
      pack_multiplier: 1,
      unit: 'PCS',
      rate: 12000,
      discount: 0,
      discount_type: 'amount',
      tax_mode: 'exclusive',
      gst_percent: 18,
      cgst_percent: 9,
      sgst_percent: 9,
      igst_percent: null,
      line_total: 14160,
      confidence: 0.97,
    },
    {
      item_name: 'Cat6 LAN Patch Cable Box (100m)',
      original_item_name: 'कैट6 लैन केबल बॉक्स (100 मीटर)',
      hsn_code: '85444999',
      quantity: 2,
      pack_multiplier: 10,
      unit: 'BOX',
      rate: 1800,
      discount: 0,
      discount_type: 'amount',
      tax_mode: 'exclusive',
      gst_percent: 18,
      cgst_percent: 9,
      sgst_percent: 9,
      igst_percent: null,
      line_total: 4248,
      confidence: 0.81,
    },
  ],
};

// Recalculate exact grand total for HINDI_DISTRIBUTOR_SAMPLE so it passes strict math cleanly:
// Line 1: 2 * 7200 = 14400, -10% = 12960, +5% GST = 13608.00
// Line 2: 1 * 12000 = 12000, +18% GST = 14160.00
// Line 3: 2 * 1800 = 3600, +18% GST = 4248.00
// Lines Total = 32016.00; +250 freight = 32266.00
HINDI_DISTRIBUTOR_SAMPLE.subtotal = 28560;
HINDI_DISTRIBUTOR_SAMPLE.total_gst = 3456;
HINDI_DISTRIBUTOR_SAMPLE.round_off = 0;
HINDI_DISTRIBUTOR_SAMPLE.grand_total = 32266;

/**
 * Curated everyday small local business & hardware/kirana supply invoice:
 * Line 1: 5 * 2250 = 11250, -5% = 10687.50, +5% GST = 11221.88
 * Line 2: 4 * 950 = 3800, +18% GST = 4484.00
 * Line 3: 10 * 110 = 1100, +18% GST = 1298.00
 * +150 tempo freight = 17153.88 -> round off +0.12 = 17154.00
 */
export const LOCAL_SHOP_SAMPLE: RawExtractionPayload = {
  vendor_name: 'Balaji Kirana & Hardware Suppliers (बालाजी किराना एवं हार्डवेयर)',
  supplier_gstin: makeValidGstin('29AABCB1234L1Z'),
  buyer_gstin: makeValidGstin('29AABCA1234K1Z'),
  place_of_supply: 'Karnataka (29)',
  bill_number: 'BKH/2026/0819',
  bill_date: '2026-10-18',
  bill_type: 'Tax Invoice',
  expense_category: 'Stock Purchase',
  detected_language: 'Hindi (Devanagari)',
  target_language: 'English',
  subtotal: 15587.5,
  total_gst: 1416.38,
  freight_charges: 150,
  additional_discount: 0,
  round_off: 0.12,
  grand_total: 17154,
  extraction_notes:
    'Translated Hindi supplier bill for small-shop stock: cooking oil tins, copper wire coils, and LED bulbs with ₹150 tempo delivery.',
  line_items: [
    {
      item_name: 'Refined Sunflower Oil Tin (15L)',
      original_item_name: 'रिफाइंड सूरजमुखी तेल टिन (15 लीटर)',
      hsn_code: '15121910',
      quantity: 5,
      pack_multiplier: 1,
      unit: 'TIN',
      rate: 2250,
      discount: 5,
      discount_type: 'percent',
      tax_mode: 'exclusive',
      gst_percent: 5,
      cgst_percent: 2.5,
      sgst_percent: 2.5,
      igst_percent: null,
      line_total: 11221.88,
      confidence: 0.96,
    },
    {
      item_name: 'Finolex FR Copper Wire Coil (90m)',
      original_item_name: 'फिनोलेक्स कॉपर वायर कॉइल (90 मीटर)',
      hsn_code: '85441190',
      quantity: 4,
      pack_multiplier: 1,
      unit: 'COIL',
      rate: 950,
      discount: 0,
      discount_type: 'amount',
      tax_mode: 'exclusive',
      gst_percent: 18,
      cgst_percent: 9,
      sgst_percent: 9,
      igst_percent: null,
      line_total: 4484,
      confidence: 0.94,
    },
    {
      item_name: '9W LED Bulb Box (Pack of 10)',
      original_item_name: '9W एलईडी बल्ब बॉक्स (10 नग)',
      hsn_code: '85395000',
      quantity: 10,
      pack_multiplier: 10,
      unit: 'BOX',
      rate: 110,
      discount: 0,
      discount_type: 'amount',
      tax_mode: 'exclusive',
      gst_percent: 18,
      cgst_percent: 9,
      sgst_percent: 9,
      igst_percent: null,
      line_total: 1298,
      confidence: 0.82,
    },
  ],
};
