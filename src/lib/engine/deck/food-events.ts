import { foodFile, type FoodVenue } from '../food-safety';
import type { EventCard, EventOption } from '../types';

// Fictional, national consumer-protection responses. The register keeps each
// local case open until the player orders the appropriate field follow-up.
function pressure(
  venue: FoodVenue, titleAr: string, descriptionAr: string,
  urgent: [string, string, number], temporary: [string, string],
): EventCard {
  const id = 'food_' + venue;
  function response(name: string, labelAr: string, text: string, millions: number, unrest: number): EventOption {
    return {
      id: 'opt_' + id + '_' + name, labelAr, descriptionAr: text,
      costSYP: millions * 1_000_000, costUSD: 0, costPC: 0,
      effectTrust: 0, effectRRI: unrest, effectCorruption: 0, effectCompetence: 0,
      customEffectAr: 'تستمر متابعة المنشأة من رقابة الأغذية في قسم الحكم.',
    };
  }
  return {
    id: 'event_' + id, category: 'FOOD', competenceMinistryId: 'economy',
    sourceAr: 'مديرية حماية المستهلك', titleAr, descriptionAr,
    triggerCondition: s => Object.keys(s.governorates).some(province => foodFile(s, { province, venue }).atRisk),
    options: [
      response('urgent', urgent[0], urgent[1], urgent[2], -1),
      response('temporary', temporary[0], temporary[1], 0, 2),
    ],
  };
}

export const FOOD_EVENTS: EventCard[] = [
  pressure('factory', 'تردّد التجار في تسلّم منتجات معمل غذائي',
    'تأخر حسم ملف رقابي. يطلب البائعون مستندات تتبّع لكل دفعة ويتأخر توزيع الأغذية على المتاجر.',
    ['إتاحة سجلّ تتبّع للموزعين', 'يستطيع الموزعون فصل الشحنات المشمولة بالبلاغ عن سائر الإنتاج.', 340],
    ['الاعتماد على سجلات البيع الورقية', 'تستغرق مطابقة الفواتير وقتاً أطول وتتأخر طلبات المتاجر.']),
  pressure('bakery', 'ازدحام على مخابز الأحياء المجاورة',
    'تحوّلت أسر إلى شراء الخبز من أحياء أخرى في انتظار نتيجة الشكوى. تطول الطوابير قرب المدارس.',
    ['تشغيل نقاط توزيع مؤقتة', 'تصل حصص المخابز المجاورة إلى أحياء إضافية بأجرة نقل تتكفل بها الخزينة.', 260],
    ['توزيع أوقات الاستلام على الأحياء', 'تنتظم الطوابير لكن بعض الأسر تعود في وقت أبعد.']),
  pressure('restaurant', 'ارتفاع طلبات إلغاء الوجبات الجماعية',
    'تنتظر عائلات توضيحاً بشأن سلامة وجبات مطعم. يواجه متعهدو الإطعام طلبات عاجلة لتأمين بدائل.',
    ['تمويل وجبات بديلة للمستفيدين', 'تُلبّى الطلبات المستعجلة خلال مراجعة الملف.', 240],
    ['نقل الحجوزات إلى المطابخ المتاحة', 'تتأجل بعض الوجبات ويطول انتظار المستفيدين.']),
  pressure('warehouse', 'تباطؤ تسليم شحنات مبردة',
    'يطلب تجار التجزئة إثبات شروط حفظ السلع قبل قبول الشحنات من مستودع قيد المتابعة.',
    ['استئجار مساحات تبريد مشتركة', 'تستمر حركة الشحنات الموثقة خلال المراجعة.', 400],
    ['تخصيص المساحات المتاحة بالأولوية', 'تضطر المتاجر الصغيرة إلى انتظار دورها.']),
];
