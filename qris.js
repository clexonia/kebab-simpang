const QRCode = require('qrcode');

// CRC-16/CCITT-FALSE (Polynomial 0x1021, Initial 0xFFFF) per EMVCo & QRIS Bank Indonesia standard
function crc16Ccitt(str) {
  let crc = 0xffff;
  const buf = Buffer.from(str, 'utf8');
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function formatTlv(tag, value) {
  const strVal = String(value ?? '');
  const byteLen = Buffer.byteLength(strVal, 'utf8');
  return String(tag).padStart(2, '0') + String(byteLen).padStart(2, '0') + strVal;
}

function parseTlv(payload) {
  const items = [];
  let idx = 0;
  const clean = String(payload || '').trim();
  while (idx + 4 <= clean.length) {
    const tag = clean.slice(idx, idx + 2);
    const len = parseInt(clean.slice(idx + 2, idx + 4), 10);
    if (isNaN(len) || len < 0 || idx + 4 + len > clean.length) {
      break;
    }
    const value = clean.slice(idx + 4, idx + 4 + len);
    items.push({ tag, value });
    idx += 4 + len;
    if (tag === '63') break;
  }
  return items;
}

function sanitizeAscii(str, maxLen) {
  return String(str || '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Converts a Static QRIS EMVCo string into a Dynamic QRIS EMVCo string with embedded nominal & order reference,
 * or generates a spec-compliant Dynamic EMVCo QRIS payload when no merchant static string is configured yet.
 */
function buildDynamicQrisPayload({
  staticPayload = '',
  merchantName = 'KEBAB SIMPANG',
  merchantCity = 'JAKARTA',
  nmid = 'ID1026000143001',
  amount = 0,
  orderNo = 'KS-0001'
}) {
  const intAmount = Math.max(1, Math.round(Number(amount) || 0));
  const cleanOrderRef = sanitizeAscii(orderNo, 24) || 'KS0001';
  const cleanMerchant = sanitizeAscii(merchantName, 25) || 'KEBAB SIMPANG';
  const cleanCity = sanitizeAscii(merchantCity, 15) || 'JAKARTA';

  const trimmedStatic = String(staticPayload || '').trim();
  const isValidEmvStatic = trimmedStatic.startsWith('000201') && trimmedStatic.length >= 32;

  if (isValidEmvStatic) {
    const parsed = parseTlv(trimmedStatic);
    if (parsed.length >= 4) {
      const filtered = parsed.filter(t => t.tag !== '63' && t.tag !== '54');
      let hasTag01 = false;
      let hasTag62 = false;

      const rebuilt = [];
      for (const item of filtered) {
        if (item.tag === '01') {
          rebuilt.push({ tag: '01', value: '12' }); // 12 = Dynamic QRIS
          hasTag01 = true;
        } else if (item.tag === '53') {
          rebuilt.push(item);
          rebuilt.push({ tag: '54', value: String(intAmount) });
        } else if (item.tag === '62') {
          hasTag62 = true;
          const subTags = parseTlv(item.value).filter(st => st.tag !== '01' && st.tag !== '05');
          subTags.push({ tag: '01', value: cleanOrderRef });
          subTags.push({ tag: '05', value: cleanOrderRef });
          const subStr = subTags.map(st => formatTlv(st.tag, st.value)).join('');
          rebuilt.push({ tag: '62', value: subStr });
        } else {
          rebuilt.push(item);
        }
      }

      if (!hasTag01) {
        rebuilt.splice(1, 0, { tag: '01', value: '12' });
      }
      if (!rebuilt.some(x => x.tag === '54')) {
        const idx58 = rebuilt.findIndex(x => x.tag === '58');
        const insertAt = idx58 >= 0 ? idx58 : rebuilt.length;
        rebuilt.splice(insertAt, 0, { tag: '54', value: String(intAmount) });
      }
      if (!hasTag62) {
        const addData = formatTlv('01', cleanOrderRef) + formatTlv('05', cleanOrderRef);
        rebuilt.push({ tag: '62', value: addData });
      }

      const bodyWithoutCrc = rebuilt.map(t => formatTlv(t.tag, t.value)).join('') + '6304';
      const crc = crc16Ccitt(bodyWithoutCrc);
      return {
        payload: bodyWithoutCrc + crc,
        isLiveMerchant: true
      };
    }
  }

  // Spec-compliant Dynamic EMVCo QRIS structure (Tag 00..63 with valid CRC16)
  const merchantAccount26 =
    formatTlv('00', 'ID.CO.QRIS.WWW') +
    formatTlv('01', sanitizeAscii(nmid, 18) || '936009143000014300') +
    formatTlv('02', sanitizeAscii(nmid, 15) || 'ID1026000143001') +
    formatTlv('03', 'UMI');

  const additional62 =
    formatTlv('01', cleanOrderRef) +
    formatTlv('05', cleanOrderRef) +
    formatTlv('07', 'COUNTER01');

  const tags = [
    formatTlv('00', '01'),              // Payload Format Indicator
    formatTlv('01', '12'),              // Point of Initiation Method: 12 = Dynamic QR
    formatTlv('26', merchantAccount26), // Merchant Account Information (QRIS)
    formatTlv('52', '5814'),            // MCC: Fast Food Restaurants (5814)
    formatTlv('53', '360'),             // Currency: 360 = IDR
    formatTlv('54', String(intAmount)), // Dynamic Transaction Amount!
    formatTlv('58', 'ID'),              // Country Code
    formatTlv('59', cleanMerchant),     // Merchant Name
    formatTlv('60', cleanCity),         // Merchant City
    formatTlv('61', '10110'),           // Postal Code
    formatTlv('62', additional62)       // Invoice / Order Number Reference
  ];

  const rawBody = tags.join('') + '6304';
  const crc = crc16Ccitt(rawBody);
  return {
    payload: rawBody + crc,
    isLiveMerchant: false
  };
}

async function generateDynamicQris(options) {
  const { payload, isLiveMerchant } = buildDynamicQrisPayload(options);
  const qrDataUrl = await QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 440,
    color: {
      dark: '#18181b',
      light: '#ffffff'
    }
  });
  return {
    payload,
    qrDataUrl,
    isLiveMerchant
  };
}

module.exports = {
  crc16Ccitt,
  buildDynamicQrisPayload,
  generateDynamicQris
};
