import type { SupportedLanguage } from './resources'
import type { ProDict } from './proTools'

/** Strings for hiding/showing the sketch AutoTrace picture overlay. */
const en: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Show picture',
  pic_hide: 'Hide picture',
  pic_shown: 'Picture shown',
  pic_hidden: 'Picture hidden',
  pic_opacity: 'Opacity',
}

const lv: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Rādīt attēlu',
  pic_hide: 'Paslēpt attēlu',
  pic_shown: 'Attēls parādīts',
  pic_hidden: 'Attēls paslēpts',
  pic_opacity: 'Caurspīdība',
}

const ru: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Показать изображение',
  pic_hide: 'Скрыть изображение',
  pic_shown: 'Изображение показано',
  pic_hidden: 'Изображение скрыто',
  pic_opacity: 'Прозрачность',
}

const de: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Bild anzeigen',
  pic_hide: 'Bild ausblenden',
  pic_shown: 'Bild angezeigt',
  pic_hidden: 'Bild ausgeblendet',
  pic_opacity: 'Deckkraft',
}

const uk: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Показати зображення',
  pic_hide: 'Сховати зображення',
  pic_shown: 'Зображення показано',
  pic_hidden: 'Зображення приховано',
  pic_opacity: 'Прозорість',
}

const lt: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Rodyti paveikslėlį',
  pic_hide: 'Slėpti paveikslėlį',
  pic_shown: 'Paveikslėlis rodomas',
  pic_hidden: 'Paveikslėlis paslėptas',
  pic_opacity: 'Nepermatomumas',
}

const et: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Näita pilti',
  pic_hide: 'Peida pilt',
  pic_shown: 'Pilt näidatud',
  pic_hidden: 'Pilt peidetud',
  pic_opacity: 'Läbipaistmatus',
}

const kk: ProDict = {
  pic_toggle_label: 'AutoTrace',
  pic_show: 'Суретті көрсету',
  pic_hide: 'Суретті жасыру',
  pic_shown: 'Сурет көрсетілді',
  pic_hidden: 'Сурет жасырылды',
  pic_opacity: 'Мөлдірлік',
}

export const proTool4Resources: Record<SupportedLanguage, ProDict> = { en, lv, ru, de, uk, lt, et, kk }
