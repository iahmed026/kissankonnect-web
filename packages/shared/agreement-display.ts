import type { ManagedTerms } from './agreement-fulfillment.js'
import { agreementAmount, decimal, scaled } from './agreement-fulfillment.js'

export type Bilingual = [string,string]
export const optionLabels: Record<ManagedTerms['option'],Bilingual> = {
  farm_pickup:['Buyer collects from farmer’s farm','خریدار کسان کے کھیت سے فصل لے جائے گا'],
  farmer_delivery:['Farmer delivers to buyer’s location','کسان خریدار کے مقام پر فصل پہنچائے گا'],
}
export const partyLabels: Record<string,Bilingual> = {
  buyer:['Buyer','خریدار'], farmer:['Farmer','کسان'], shared:['Shared','مشترکہ'], third_party:['Third-party transporter','تیسرا ٹرانسپورٹر'],
}
export const provisions: Bilingual[] = [
  ['The farmer supplies the agreed crop, quantity and quality, follows delivery terms and reports delays.','کسان طے شدہ فصل، مقدار اور معیار فراہم کرے، ترسیل کی شرائط پر عمل کرے اور تاخیر سے آگاہ کرے۔'],
  ['The buyer pays as agreed, follows collection or delivery terms and confirms receipt with any discrepancies.','خریدار طے شدہ ادائیگی کرے، فصل لینے یا وصول کرنے کی شرائط پر عمل کرے اور وصولی کے ساتھ کسی فرق کی اطلاع دے۔'],
  ['Both parties keep records and approve any change together. Each shipment is recorded separately.','دونوں فریق ریکارڈ رکھیں اور ہر تبدیلی پر باہمی رضامندی دیں۔ ہر کھیپ الگ درج کریں۔'],
  ['Record delays and unpaid amounts. Changing a deadline or payment term requires a new accepted version.','تاخیر اور غیر ادا شدہ رقم درج کریں۔ آخری تاریخ یا ادائیگی کی شرط بدلنے کے لیے نیا منظور شدہ نسخہ درکار ہے۔'],
  ['Record quantity or quality differences and evidence. Both parties must agree on the outcome.','مقدار یا معیار کا فرق اور ثبوت درج کریں۔ دونوں فریق نتیجے پر اتفاق کریں۔'],
  ['Report unexpected events, such as severe weather or blocked roads, and agree whether to continue, amend or cancel.','شدید موسم یا بند سڑک جیسی غیر متوقع صورت حال بتائیں اور جاری رکھنے، ترمیم یا منسوخی پر اتفاق کریں۔'],
  ['Either party can report a dispute and attach evidence. An open dispute blocks completion.','کوئی بھی فریق تنازع درج کر کے ثبوت منسلک کر سکتا ہے۔ کھلا تنازع معاہدے کی تکمیل روکتا ہے۔'],
  ['Payment is arranged directly between buyer and farmer. KissanKonnect handles no funds. An inspection certificate describes the crop at the time of inspection.','ادائیگی خریدار اور کسان براہ راست طے کرتے ہیں۔ کسان کنیکٹ رقم وصول یا منتقل نہیں کرتا۔ معائنہ سرٹیفیکیٹ معائنے کے وقت فصل کی حالت بتاتا ہے۔'],
]
export const pkr = (value: string) => 'PKR ' + value
export const totalAgreementAmount = (subtotal:string,terms:ManagedTerms) => scaled(subtotal,2)+scaled(terms.transport,2)+
  terms.charges.reduce((sum,charge)=>sum+scaled(charge.amount,2),0n)

export function termRows(terms: ManagedTerms, subtotal: string, t: (...label: Bilingual) => string): [string,string][] {
  const due = agreementAmount(subtotal,terms)
  const total = totalAgreementAmount(subtotal,terms)
  return [
    [t('Delivery option','ترسیل کا طریقہ'),t(...optionLabels[terms.option])],
    [t('Address','پتہ'),terms.address], [t('Expected date','متوقع تاریخ'),terms.expectedDate],
    [t('Agreed grade or quality','طے شدہ معیار'),terms.quality],
    [t('Transport arranger','ٹرانسپورٹ کا انتظام'),t(...partyLabels[terms.arranger])],
    [t('Transport payer','ٹرانسپورٹ کی ادائیگی'),t(...partyLabels[terms.payer])],
    [t('Direct transport charges','براہ راست ٹرانسپورٹ اخراجات'),pkr(terms.transport)],
    ...(terms.payer==='shared' ? [
      [t('Farmer transport share','کسان کا ٹرانسپورٹ حصہ'),pkr(terms.farmerShare??'0')],
      [t('Buyer transport share','خریدار کا ٹرانسپورٹ حصہ'),pkr(terms.buyerShare??'0')],
    ] as [string,string][] : []),
    ...terms.charges.map((charge):[string,string]=>[charge.label,pkr(charge.amount)+' · '+(charge.recipient==='farmer'?
      t('Farmer','کسان'):t('Transporter','ٹرانسپورٹر'))]),
    [t('Crop subtotal','فصل کی ذیلی رقم'),pkr(subtotal)],
    [t('Total agreement amount','معاہدے کی کل رقم'),pkr(decimal(total,2))],
    [t('Amount due to farmer','کسان کو واجب الادا رقم'),pkr(decimal(due,2))],
    [t('Agreed advance','طے شدہ پیشگی رقم'),pkr(terms.advance)],
    [t('Scheduled balance','طے شدہ بقایا رقم'),pkr(decimal(due-scaled(terms.advance,2),2))],
    [t('Payment method','ادائیگی کا طریقہ'),terms.paymentMethod], [t('Payment deadline','ادائیگی کی آخری تاریخ'),terms.paymentDeadline],
    [t('Payment reference','ادائیگی کا حوالہ'),terms.paymentReference||t('Not provided','فراہم نہیں کیا گیا')],
  ]
}
