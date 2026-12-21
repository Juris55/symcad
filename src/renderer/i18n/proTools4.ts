import type { SupportedLanguage } from './resources'
import type { ProDict } from './proTools'

/** Strings for hiding/showing the sketch AutoTrace picture overlay. */
const en: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Show picture / AutoTrace',
  pic_hide: 'Hide picture / AutoTrace',
  pic_shown: 'Picture shown',
  pic_hidden: 'Picture hidden and AutoTrace turned off',
  pic_opacity: 'Opacity',
}

const lv: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Rādīt attēlu / AutoTrace',
  pic_hide: 'Paslēpt attēlu / AutoTrace',
  pic_shown: 'Attēls parādīts',
  pic_hidden: 'Attēls paslēpts, AutoTrace izslēgts',
  pic_opacity: 'Caurspīdība',
}

const ru: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Показать изображение / AutoTrace',
  pic_hide: 'Скрыть изображение / AutoTrace',
  pic_shown: 'Изображение показано',
  pic_hidden: 'Изображение скрыто, AutoTrace выключен',
  pic_opacity: 'Прозрачность',
}

const de: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Bild / AutoTrace anzeigen',
  pic_hide: 'Bild / AutoTrace ausblenden',
  pic_shown: 'Bild angezeigt',
  pic_hidden: 'Bild ausgeblendet, AutoTrace aus',
  pic_opacity: 'Deckkraft',
}

const uk: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Показати зображення / AutoTrace',
  pic_hide: 'Сховати зображення / AutoTrace',
  pic_shown: 'Зображення показано',
  pic_hidden: 'Зображення приховано, AutoTrace вимкнено',
  pic_opacity: 'Прозорість',
}

const lt: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Rodyti paveikslėlį / AutoTrace',
  pic_hide: 'Slėpti paveikslėlį / AutoTrace',
  pic_shown: 'Paveikslėlis rodomas',
  pic_hidden: 'Paveikslėlis paslėptas, AutoTrace išjungtas',
  pic_opacity: 'Nepermatomumas',
}

const et: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Näita pilti / AutoTrace',
  pic_hide: 'Peida pilt / AutoTrace',
  pic_shown: 'Pilt näidatud',
  pic_hidden: 'Pilt peidetud, AutoTrace väljas',
  pic_opacity: 'Läbipaistmatus',
}

const kk: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Суретті / AutoTrace көрсету',
  pic_hide: 'Суретті / AutoTrace жасыру',
  pic_shown: 'Сурет көрсетілді',
  pic_hidden: 'Сурет жасырылды, AutoTrace өшірілді',
  pic_opacity: 'Мөлдірлік',
}

export const proTool4Resources: Record<SupportedLanguage, ProDict> = { en, lv, ru, de, uk, lt, et, kk }
