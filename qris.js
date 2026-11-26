const QRCode = require('qrcode');

// Real registered DANA Bisnis / PTEN Static QRIS decoded from public/assets/images/qris-code.jpg
const DEFAULT_STATIC_QRIS =
  '00020101021126570011ID.DANA.WWW011893600915303276750502090327675050303UMI51440014ID.CO.QRIS.WWW0215ID10265362824720303UMI5204549953033605802ID5906Drapay6010Kab. Bogor610516821630408F6';

// CRC-16/CCITT-FALSE (Polynomial 0x1021, Initial 0xFFFF) per EMVCo & Bank Indonesia QRIS standard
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

/**
 * Extracts real Merchant Name (Tag 59), City (Tag 60), and NMID (Tag 51 -> subtag 02) from an EMVCo QRIS string.
 */
function inspectQrisMetadata(qrisPayload) {
  const parsed = parseTlv(qrisPayload || DEFAULT_STATIC_QRIS);
  let merchantName = '';
  let merchantCity = '';
  let nmid = '';

  for (const item of parsed) {
    if (item.tag === '59') merchantName = item.value;
    if (item.tag === '60') merchantCity = item.value;
    if (item.tag === '51') {
      const sub51 = parseTlv(item.value);
      const tag02 = sub51.find(s => s.tag === '02');
      if (tag02) nmid = tag02.value;
    }
    if (!nmid && item.tag === '26') {
      const sub26 = parseTlv(item.value);
      const tag02 = sub26.find(s => s.tag === '02');
      if (tag02 && tag02.value.startsWith('ID')) nmid = tag02.value;
    }
  }

  return {
    merchantName: merchantName || 'Drapay',
    merchantCity: merchantCity || 'Kab. Bogor',
    nmid: nmid || 'ID1026536282472'
  };
}

/**
 * Converts a real Static QRIS EMVCo string into a 100% DANA/Bank/GPN-compatible Dynamic QRIS string:
 * - Preserves ALL original merchant tags (26..51, 52, 53, 58, 59, 60, 61, and original 62 if any) untouched!
 *   (Never mutates Tag 59 or injects un-registered Tag 62 subtags, which DANA rejects!)
 * - Switches Tag 01 from '11' (Static) to '12' (Dynamic)
 * - Inserts Tag 54 (exact integer IDR nominal) immediately before Tag 58 ('5802ID')
 * - Recomputes 4-hex-char uppercase CRC16-CCITT at Tag 63 ('6304XXXX')
 */
function buildDynamicQrisPayload({
  staticPayload = '',
  amount = 0
} = {}) {
  const intAmount = Math.max(1, Math.round(Number(amount) || 0));
  const candidate = String(staticPayload || '').trim();
  const baseStatic = (candidate.startsWith('000201') && candidate.length >= 40)
    ? candidate
    : DEFAULT_STATIC_QRIS;

  const parsed = parseTlv(baseStatic);
  const filtered = parsed.filter(t => t.tag !== '63' && t.tag !== '54');

  let hasTag01 = false;
  const rebuilt = [];

  for (const item of filtered) {
    if (item.tag === '01') {
      rebuilt.push({ tag: '01', value: '12' }); // 12 = Dynamic QRIS
      hasTag01 = true;
    } else if (item.tag === '58') {
      // Insert Tag 54 (Transaction Amount) immediately before Tag 58 (5802ID) per Indonesian QRIS convention
      rebuilt.push({ tag: '54', value: String(intAmount) });
      rebuilt.push(item);
    } else {
      rebuilt.push(item);
    }
  }

  if (!hasTag01) {
    rebuilt.splice(1, 0, { tag: '01', value: '12' });
  }
  if (!rebuilt.some(t => t.tag === '54')) {
    rebuilt.push({ tag: '54', value: String(intAmount) });
  }

  const bodyWithoutCrc = rebuilt.map(t => formatTlv(t.tag, t.value)).join('') + '6304';
  const crc = crc16Ccitt(bodyWithoutCrc);
  const finalPayload = bodyWithoutCrc + crc;
  const meta = inspectQrisMetadata(finalPayload);

  return {
    payload: finalPayload,
    isLiveMerchant: true,
    merchantName: meta.merchantName,
    merchantCity: meta.merchantCity,
    nmid: meta.nmid
  };
}

async function generateDynamicQris(options = {}) {
  const built = buildDynamicQrisPayload(options);
  const qrDataUrl = await QRCode.toDataURL(built.payload, {
    errorCorrectionLevel: 'M',
    margin: 3,
    width: 480,
    color: {
      dark: '#000000',
      light: '#ffffff'
    }
  });
  return {
    ...built,
    qrDataUrl
  };
}

module.exports = {
  DEFAULT_STATIC_QRIS,
  crc16Ccitt,
  parseTlv,
  inspectQrisMetadata,
  buildDynamicQrisPayload,
  generateDynamicQris
};
