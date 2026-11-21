import type { SupportedLanguage } from './resources'
import type { UiDict } from './ui'

/**
 * "SymCad website" dialog: the QR code, the link and the copy/download
 * actions. Its own catalogue so the large base UI file stays untouched;
 * merged into `ui` by i18n/index.ts.
 */
const en: UiDict = {
  site_help: 'SymCad website',
  site_title: 'SymCad website',
  site_subtitle: 'Scan the QR code with a phone, save it to your computer or copy the link.',
  site_scan_hint: 'Point a phone camera at the code to open symcad.id.lv.',
  site_link_label: 'Website address',
  site_copy_image: 'Copy QR code',
  site_image_copied: 'QR code copied to the clipboard.',
  site_download: 'Save QR code',
  site_downloaded: 'QR code saved.',
  site_copy_link: 'Copy link',
  site_link_copied: 'Link copied to the clipboard.',
  site_copy_failed: 'Copying did not work; select the address and press Ctrl+C.',
  site_open: 'Open website',
  site_close: 'Close',
}

const lv: UiDict = {
  site_help: 'SymCad vietne',
  site_title: 'SymCad vietne',
  site_subtitle: 'Noskenē QR kodu ar telefonu, saglabā to savā datorā vai nokopē saiti.',
  site_scan_hint: 'Pavērs telefona kameru pret kodu, lai atvērtu symcad.id.lv.',
  site_link_label: 'Vietnes adrese',
  site_copy_image: 'Kopēt QR kodu',
  site_image_copied: 'QR kods nokopēts starpliktuvē.',
  site_download: 'Saglabāt QR kodu',
  site_downloaded: 'QR kods saglabāts.',
  site_copy_link: 'Kopēt saiti',
  site_link_copied: 'Saite nokopēta starpliktuvē.',
  site_copy_failed: 'Kopēšana neizdevās; atzīmē adresi un spied Ctrl+C.',
  site_open: 'Atvērt vietni',
  site_close: 'Aizvērt',
}

const ru: UiDict = {
  site_help: 'Сайт SymCad',
  site_title: 'Сайт SymCad',
  site_subtitle: 'Отсканируйте QR-код телефоном, сохраните его на компьютер или скопируйте ссылку.',
  site_scan_hint: 'Наведите камеру телефона на код, чтобы открыть symcad.id.lv.',
  site_link_label: 'Адрес сайта',
  site_copy_image: 'Копировать QR-код',
  site_image_copied: 'QR-код скопирован в буфер обмена.',
  site_download: 'Сохранить QR-код',
  site_downloaded: 'QR-код сохранён.',
  site_copy_link: 'Копировать ссылку',
  site_link_copied: 'Ссылка скопирована в буфер обмена.',
  site_copy_failed: 'Скопировать не удалось; выделите адрес и нажмите Ctrl+C.',
  site_open: 'Открыть сайт',
  site_close: 'Закрыть',
}

const de: UiDict = {
  site_help: 'SymCad-Website',
  site_title: 'SymCad-Website',
  site_subtitle: 'QR-Code mit dem Telefon scannen, auf dem Computer speichern oder den Link kopieren.',
  site_scan_hint: 'Handykamera auf den Code richten, um symcad.id.lv zu öffnen.',
  site_link_label: 'Website-Adresse',
  site_copy_image: 'QR-Code kopieren',
  site_image_copied: 'QR-Code in die Zwischenablage kopiert.',
  site_download: 'QR-Code speichern',
  site_downloaded: 'QR-Code gespeichert.',
  site_copy_link: 'Link kopieren',
  site_link_copied: 'Link in die Zwischenablage kopiert.',
  site_copy_failed: 'Kopieren nicht möglich; Adresse markieren und Strg+C drücken.',
  site_open: 'Website öffnen',
  site_close: 'Schließen',
}

const uk: UiDict = {
  site_help: 'Сайт SymCad',
  site_title: 'Сайт SymCad',
  site_subtitle: 'Відскануйте QR-код телефоном, збережіть його на комп’ютері або скопіюйте посилання.',
  site_scan_hint: 'Наведіть камеру телефона на код, щоб відкрити symcad.id.lv.',
  site_link_label: 'Адреса сайту',
  site_copy_image: 'Копіювати QR-код',
  site_image_copied: 'QR-код скопійовано до буфера обміну.',
  site_download: 'Зберегти QR-код',
  site_downloaded: 'QR-код збережено.',
  site_copy_link: 'Копіювати посилання',
  site_link_copied: 'Посилання скопійовано до буфера обміну.',
  site_copy_failed: 'Копіювання не вдалося; виділіть адресу та натисніть Ctrl+C.',
  site_open: 'Відкрити сайт',
  site_close: 'Закрити',
}

const lt: UiDict = {
  site_help: 'SymCad svetainė',
  site_title: 'SymCad svetainė',
  site_subtitle: 'Nuskaitykite QR kodą telefonu, išsaugokite jį kompiuteryje arba nusikopijuokite nuorodą.',
  site_scan_hint: 'Nukreipkite telefono kamerą į kodą, kad atidarytumėte symcad.id.lv.',
  site_link_label: 'Svetainės adresas',
  site_copy_image: 'Kopijuoti QR kodą',
  site_image_copied: 'QR kodas nukopijuotas į iškarpinę.',
  site_download: 'Išsaugoti QR kodą',
  site_downloaded: 'QR kodas išsaugotas.',
  site_copy_link: 'Kopijuoti nuorodą',
  site_link_copied: 'Nuoroda nukopijuota į iškarpinę.',
  site_copy_failed: 'Nukopijuoti nepavyko; pažymėkite adresą ir spauskite Ctrl+C.',
  site_open: 'Atidaryti svetainę',
  site_close: 'Uždaryti',
}

const et: UiDict = {
  site_help: 'SymCadi veebileht',
  site_title: 'SymCadi veebileht',
  site_subtitle: 'Skaneeri QR-koodi telefoniga, salvesta see arvutisse või kopeeri link.',
  site_scan_hint: 'Suuna telefoni kaamera koodile, et avada symcad.id.lv.',
  site_link_label: 'Veebilehe aadress',
  site_copy_image: 'Kopeeri QR-kood',
  site_image_copied: 'QR-kood kopeeritud lõikelauale.',
  site_download: 'Salvesta QR-kood',
  site_downloaded: 'QR-kood salvestatud.',
  site_copy_link: 'Kopeeri link',
  site_link_copied: 'Link kopeeritud lõikelauale.',
  site_copy_failed: 'Kopeerimine ei õnnestunud; vali aadress ja vajuta Ctrl+C.',
  site_open: 'Ava veebileht',
  site_close: 'Sulge',
}

const kk: UiDict = {
  site_help: 'SymCad сайты',
  site_title: 'SymCad сайты',
  site_subtitle: 'QR кодты телефонмен сканерлеңіз, компьютерге сақтаңыз немесе сілтемені көшіріңіз.',
  site_scan_hint: 'symcad.id.lv ашу үшін телефон камерасын кодқа бағыттаңыз.',
  site_link_label: 'Сайт мекенжайы',
  site_copy_image: 'QR кодты көшіру',
  site_image_copied: 'QR код алмасу буферіне көшірілді.',
  site_download: 'QR кодты сақтау',
  site_downloaded: 'QR код сақталды.',
  site_copy_link: 'Сілтемені көшіру',
  site_link_copied: 'Сілтеме алмасу буферіне көшірілді.',
  site_copy_failed: 'Көшіру сәтсіз аяқталды; мекенжайды белгілеп, Ctrl+C басыңыз.',
  site_open: 'Сайтты ашу',
  site_close: 'Жабу',
}

export const websiteResources: Record<SupportedLanguage, UiDict> = { en, lv, ru, de, uk, lt, et, kk }
