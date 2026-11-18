import type { SupportedLanguage } from './resources'

/** Reference drawing overlay strings (ui.* namespace). */
export type ReferenceDict = Record<string, string>

const en: ReferenceDict = {
  reference_image: 'Reference drawing', reference_opacity: 'Opacity', reference_scale: 'Scale',
  reference_hide: 'Hide', reference_show: 'Show', reference_remove: 'Remove',
  reference_loaded: 'Reference drawing loaded',
}
const lv: ReferenceDict = {
  reference_image: 'Uzziņas rasējums', reference_opacity: 'Caurspīdība', reference_scale: 'Mērogs',
  reference_hide: 'Paslēpt', reference_show: 'Rādīt', reference_remove: 'Noņemt',
  reference_loaded: 'Uzziņas rasējums ielādēts',
}
const ru: ReferenceDict = {
  reference_image: 'Референс-чертёж', reference_opacity: 'Прозрачность', reference_scale: 'Масштаб',
  reference_hide: 'Скрыть', reference_show: 'Показать', reference_remove: 'Убрать',
  reference_loaded: 'Референс-чертёж загружен',
}
const de: ReferenceDict = {
  reference_image: 'Referenzzeichnung', reference_opacity: 'Deckkraft', reference_scale: 'Maßstab',
  reference_hide: 'Ausblenden', reference_show: 'Einblenden', reference_remove: 'Entfernen',
  reference_loaded: 'Referenzzeichnung geladen',
}
const uk: ReferenceDict = {
  reference_image: 'Референс-креслення', reference_opacity: 'Прозорість', reference_scale: 'Масштаб',
  reference_hide: 'Сховати', reference_show: 'Показати', reference_remove: 'Прибрати',
  reference_loaded: 'Референс-креслення завантажено',
}
const lt: ReferenceDict = {
  reference_image: 'Etalono brėžinys', reference_opacity: 'Permatomumas', reference_scale: 'Mastelis',
  reference_hide: 'Slėpti', reference_show: 'Rodyti', reference_remove: 'Pašalinti',
  reference_loaded: 'Etalono brėžinys įkeltas',
}
const et: ReferenceDict = {
  reference_image: 'Etalonjoonis', reference_opacity: 'Läbipaistvus', reference_scale: 'Mõõtkava',
  reference_hide: 'Peida', reference_show: 'Näita', reference_remove: 'Eemalda',
  reference_loaded: 'Etalonjoonis laaditud',
}
const kk: ReferenceDict = {
  reference_image: 'Эталондық сызба', reference_opacity: 'Мөлдірлік', reference_scale: 'Масштаб',
  reference_hide: 'Жасыру', reference_show: 'Көрсету', reference_remove: 'Алып тастау',
  reference_loaded: 'Эталондық сызба жүктелді',
}

export const referenceResources: Record<SupportedLanguage, ReferenceDict> = { lv, ru, en, de, uk, lt, et, kk }
