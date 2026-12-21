/**
 * Plain-language help for AI errors. The assistant shows what went wrong and
 * the steps that usually fix it, in the user's language when available.
 */
import type { SupportedLanguage } from '../../i18n/resources'

export interface AiErrorHelp {
  title: string
  explanation: string
  steps: string[]
}

type Lang = SupportedLanguage

const LANGS: Lang[] = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

const HELP: Record<string, Record<Lang, AiErrorHelp>> = {
  noEndpoint: {
    lv: {
      title: 'Nav norādīts MI serveris',
      explanation: 'Programma nezina, uz kuru adresi sūtīt pieprasījumu, tāpēc MI asistentu nevar palaist.',
      steps: ['Atver Iestatījumus un sadaļu MI.', 'Ievadi servera adresi (piemēram, OpenAI vai vietējā servera URL).', 'Ievadi API atslēgu un modeli.', 'Mēģini vēlreiz.'],
    },
    ru: {
      title: 'Сервер ИИ не указан',
      explanation: 'Программа не знает, куда отправить запрос, поэтому помощник ИИ не может запуститься.',
      steps: ['Откройте «Настройки» и раздел «ИИ».', 'Введите адрес сервера (например, OpenAI или URL локального сервера).', 'Введите API-ключ и модель.', 'Попробуйте снова.'],
    },
    en: {
      title: 'No AI server is set',
      explanation: 'The app does not know where to send the request, so the AI assistant cannot start.',
      steps: ['Open Settings and the AI section.', 'Enter the server address (for example OpenAI or a local server URL).', 'Enter the API key and model.', 'Try again.'],
    },
    de: {
      title: 'Kein KI-Server eingestellt',
      explanation: 'Die App weiß nicht, wohin die Anfrage gesendet werden soll, daher kann der KI-Assistent nicht starten.',
      steps: ['Öffnen Sie Einstellungen und den Bereich KI.', 'Geben Sie die Serveradresse ein (z. B. OpenAI oder die URL eines lokalen Servers).', 'Geben Sie API-Schlüssel und Modell ein.', 'Versuchen Sie es erneut.'],
    },
    uk: {
      title: 'Сервер ШІ не вказано',
      explanation: 'Програма не знає, куди надіслати запит, тому помічник ШІ не може запуститися.',
      steps: ['Відкрийте «Налаштування» і розділ «ШІ».', 'Введіть адресу сервера (наприклад, OpenAI або URL локального сервера).', 'Введіть API-ключ і модель.', 'Спробуйте ще раз.'],
    },
    lt: {
      title: 'DI serveris nenurodytas',
      explanation: 'Programa nežino, kur siųsti užklausą, todėl DI asistentas negali pradėti veikti.',
      steps: ['Atidarykite Nustatymus ir skyrių DI.', 'Įveskite serverio adresą (pavyzdžiui, OpenAI arba vietinio serverio URL).', 'Įveskite API raktą ir modelį.', 'Bandykite dar kartą.'],
    },
    et: {
      title: 'AI server pole määratud',
      explanation: 'Rakendus ei tea, kuhu päringut saata, seega ei saa AI-assistent alustada.',
      steps: ['Ava Seaded ja jaotis AI.', 'Sisesta serveri aadress (näiteks OpenAI või kohaliku serveri URL).', 'Sisesta API-võti ja mudel.', 'Proovi uuesti.'],
    },
    kk: {
      title: 'AI сервері көрсетілмеген',
      explanation: 'Бағдарлама сұрауды қайда жіберу керектігін білмейді, сондықтан AI көмекшісі іске қосылмайды.',
      steps: ['Параметрлер мен AI бөлімін ашыңыз.', 'Сервер мекенжайын енгізіңіз (мысалы, OpenAI немесе жергілікті сервер URL).', 'API кілтін және модельді енгізіңіз.', 'Қайталап көріңіз.'],
    },
  },
  timeout: {
    lv: {
      title: 'MI serveris neatbildēja laikā',
      explanation: 'Pieprasījums bija ilgāks par atļauto laiku. Serveris var būt aizņemts vai savienojums ir lēns.',
      steps: ['Pārbaudi interneta savienojumu.', 'Izmēģini īsāku uzdevumu vai mazāku attēlu.', 'Palielini taimautu Iestatījumos, ja uzdevums ir liels.', 'Mēģini vēlreiz pēc brīža.'],
    },
    ru: {
      title: 'Сервер ИИ не ответил вовремя',
      explanation: 'Запрос занял больше разрешённого времени. Сервер может быть занят, или соединение медленное.',
      steps: ['Проверьте подключение к интернету.', 'Попробуйте более короткую задачу или меньшее изображение.', 'Увеличьте таймаут в настройках, если задача большая.', 'Попробуйте снова через некоторое время.'],
    },
    en: {
      title: 'The AI server did not answer in time',
      explanation: 'The request took longer than the allowed time. The server may be busy or the connection is slow.',
      steps: ['Check the internet connection.', 'Try a shorter task or a smaller image.', 'Increase the timeout in Settings for large tasks.', 'Try again after a moment.'],
    },
    de: {
      title: 'Der KI-Server hat nicht rechtzeitig geantwortet',
      explanation: 'Die Anfrage dauerte länger als erlaubt. Der Server kann ausgelastet sein oder die Verbindung ist langsam.',
      steps: ['Prüfen Sie die Internetverbindung.', 'Versuchen Sie eine kürzere Aufgabe oder ein kleineres Bild.', 'Erhöhen Sie bei großen Aufgaben das Timeout in den Einstellungen.', 'Versuchen Sie es nach einem Moment erneut.'],
    },
    uk: {
      title: 'Сервер ШІ не відповів вчасно',
      explanation: 'Запит тривав довше за дозволений час. Сервер може бути зайнятий або з’єднання повільне.',
      steps: ['Перевірте підключення до інтернету.', 'Спробуйте коротше завдання або менше зображення.', 'Збільште таймаут у налаштуваннях, якщо завдання велике.', 'Спробуйте ще раз за мить.'],
    },
    lt: {
      title: 'DI serveris laiku neatsakė',
      explanation: 'Užklausa užtruko ilgiau nei leista. Serveris gali būti užimtas arba ryšys lėtas.',
      steps: ['Patikrinkite interneto ryšį.', 'Išbandykite trumpesnę užduotį arba mažesnį vaizdą.', 'Padidinkite laiko limitą nustatymuose, jei užduotis didelė.', 'Po kurio laiko bandykite dar kartą.'],
    },
    et: {
      title: 'AI server ei vastanud aegsasti',
      explanation: 'Päring võttis lubatud ajast kauem aega. Server võib olla hõivatud või ühendus aeglane.',
      steps: ['Kontrolli internetiühendust.', 'Proovi lühemat ülesannet või väiksemat pilti.', 'Suurenda seadetes ajalimiiti, kui ülesanne on suur.', 'Proovi natukese aja pärast uuesti.'],
    },
    kk: {
      title: 'AI сервері уақытында жауап бермеді',
      explanation: 'Сұрау рұқсат етілген уақыттан ұзақ болды. Сервер бос емес немесе байланыс баяу болуы мүмкін.',
      steps: ['Интернет байланысын тексеріңіз.', 'Қысқарақ тапсырма немесе кішірек суретті байқап көріңіз.', 'Тапсырма үлкен болса, параметрлерде күту уақытын арттырыңыз.', 'Біраз уақыттан кейін қайталап көріңіз.'],
    },
  },
  emptyResponse: {
    lv: {
      title: 'MI serveris atgrieza tukšu atbildi',
      explanation: 'Serveris atbildēja, bet nesūtīja ne tekstu, ne modeli.',
      steps: ['Pārbaudi, vai izvēlētais modelis atbalsta šo uzdevumu.', 'Vienkāršo uzdevuma aprakstu.', 'Pārbaudi API atslēgu un kvotu.', 'Mēģini vēlreiz.'],
    },
    ru: {
      title: 'Сервер ИИ вернул пустой ответ',
      explanation: 'Сервер ответил, но не прислал ни текста, ни модели.',
      steps: ['Проверьте, поддерживает ли выбранная модель эту задачу.', 'Упростите описание задачи.', 'Проверьте API-ключ и квоту.', 'Попробуйте снова.'],
    },
    en: {
      title: 'The AI server returned an empty answer',
      explanation: 'The server answered, but sent no text and no model.',
      steps: ['Check that the selected model supports this task.', 'Simplify the task description.', 'Check the API key and quota.', 'Try again.'],
    },
    de: {
      title: 'Der KI-Server lieferte eine leere Antwort',
      explanation: 'Der Server hat geantwortet, aber weder Text noch Modell gesendet.',
      steps: ['Prüfen Sie, ob das gewählte Modell diese Aufgabe unterstützt.', 'Vereinfachen Sie die Aufgabenbeschreibung.', 'Prüfen Sie API-Schlüssel und Kontingent.', 'Versuchen Sie es erneut.'],
    },
    uk: {
      title: 'Сервер ШІ повернув порожню відповідь',
      explanation: 'Сервер відповів, але не надіслав ні тексту, ні моделі.',
      steps: ['Перевірте, чи підтримує вибрана модель це завдання.', 'Спростіть опис завдання.', 'Перевірте API-ключ і квоту.', 'Спробуйте ще раз.'],
    },
    lt: {
      title: 'DI serveris grąžino tuščią atsakymą',
      explanation: 'Serveris atsakė, bet neatsiuntė nei teksto, nei modelio.',
      steps: ['Patikrinkite, ar pasirinktas modelis palaiko šią užduotį.', 'Supaninkite užduoties aprašymą.', 'Patikrinkite API raktą ir kvotą.', 'Bandykite dar kartą.'],
    },
    et: {
      title: 'AI server tagastas tühja vastuse',
      explanation: 'Server vastas, aga ei saatnud ei teksti ega mudelit.',
      steps: ['Kontrolli, kas valitud mudel toetab seda ülesannet.', 'Lihtsusta ülesande kirjeldust.', 'Kontrolli API-võtit ja kvooti.', 'Proovi uuesti.'],
    },
    kk: {
      title: 'AI сервері бос жауап қайтарды',
      explanation: 'Сервер жауап берді, бірақ мәтін де, модель де жібермеді.',
      steps: ['Таңдалған модель бұл тапсырманы қолдай ма, тексеріңіз.', 'Тапсырма сипаттамасын қарапайымдатыңыз.', 'API кілті мен лимитін тексеріңіз.', 'Қайталап көріңіз.'],
    },
  },
  invalidResponse: {
    lv: {
      title: 'MI atbilde nav saprotama',
      explanation: 'Serveris atgrieza atbildi, ko programma nevar nolasīt kā derīgu modeli.',
      steps: ['Mēģini vēlreiz; dažreiz modelis atbild nepilnīgi.', 'Izvēlies spēcīgāku modeli.', 'Apraksti detaļu vienkāršāk un norādi izmērus milimetros.', 'Pārbaudi, vai serveris atbalsta izvēlēto atbildes formātu.'],
    },
    ru: {
      title: 'Ответ ИИ не удаётся понять',
      explanation: 'Сервер вернул ответ, который программа не может прочитать как корректную модель.',
      steps: ['Попробуйте снова; иногда модель отвечает неполностью.', 'Выберите более сильную модель.', 'Опишите деталь проще и укажите размеры в миллиметрах.', 'Проверьте, поддерживает ли сервер выбранный формат ответа.'],
    },
    en: {
      title: 'The AI answer cannot be read',
      explanation: 'The server returned an answer that the app cannot read as a valid model.',
      steps: ['Try again; sometimes the model answers incompletely.', 'Choose a stronger model.', 'Describe the part more simply and give sizes in millimetres.', 'Check that the server supports the selected response format.'],
    },
    de: {
      title: 'Die KI-Antwort ist nicht lesbar',
      explanation: 'Der Server lieferte eine Antwort, die die App nicht als gültiges Modell lesen kann.',
      steps: ['Versuchen Sie es erneut; manchmal antwortet das Modell unvollständig.', 'Wählen Sie ein leistungsfähigeres Modell.', 'Beschreiben Sie das Teil einfacher und geben Sie Maße in Millimetern an.', 'Prüfen Sie, ob der Server das gewählte Antwortformat unterstützt.'],
    },
    uk: {
      title: 'Відповідь ШІ неможливо зрозуміти',
      explanation: 'Сервер повернув відповідь, яку програма не може прочитати як коректну модель.',
      steps: ['Спробуйте ще раз; іноді модель відповідає неповно.', 'Виберіть потужнішу модель.', 'Опишіть деталь простіше й укажіть розміри в міліметрах.', 'Перевірте, чи підтримує сервер вибраний формат відповіді.'],
    },
    lt: {
      title: 'DI atsakymo neįmanoma suprasti',
      explanation: 'Serveris grąžino atsakymą, kurio programa negali perskaityti kaip tinkamo modelio.',
      steps: ['Bandykite dar kartą; kartais modelis atsako nepilnai.', 'Pasirinkite galingesnį modelį.', 'Aprašykite detalę paprasčiau ir nurodykite matmenis milimetrais.', 'Patikrinkite, ar serveris palaiko pasirinktą atsakymo formatą.'],
    },
    et: {
      title: 'AI vastusest ei saa aru',
      explanation: 'Server tagastas vastuse, mida rakendus ei suuda lugeda kehtiva mudelina.',
      steps: ['Proovi uuesti; mõnikord vastab mudel puudulikult.', 'Vali võimekam mudel.', 'Kirjelda detaili lihtsamalt ja märgi mõõdud millimeetrites.', 'Kontrolli, kas server toetab valitud vastusevormingut.'],
    },
    kk: {
      title: 'AI жауабын түсіну мүмкін емес',
      explanation: 'Сервер бағдарлама жарамды модель ретінде оқи алмайтын жауап қайтарды.',
      steps: ['Қайталап көріңіз; кейде модель толық емес жауап береді.', 'Мықтырақ модельді таңдаңыз.', 'Бөлшекті қарапайымырақ сипаттап, өлшемдерді миллиметрмен көрсетіңіз.', 'Сервер таңдалған жауап форматын қолдай ма, тексеріңіз.'],
    },
  },
  'httpError:401': {
    lv: {
      title: 'API atslēga nav derīga',
      explanation: 'Serveris nepieņēma API atslēgu. Tā var būt nepareiza, veca vai tukša.',
      steps: ['Atver Iestatījumus un sadaļu MI.', 'Ielīmē jaunu API atslēgu no servera pārvaldnieka.', 'Pārbaudi, vai atslēgā nav liekas atstarpes.', 'Saglabā un mēģini vēlreiz.'],
    },
    ru: {
      title: 'API-ключ недействителен',
      explanation: 'Сервер не принял API-ключ. Возможно, он неверный, устаревший или пустой.',
      steps: ['Откройте «Настройки» и раздел «ИИ».', 'Вставьте новый API-ключ из панели провайдера.', 'Проверьте, что в ключе нет лишних пробелов.', 'Сохраните и попробуйте снова.'],
    },
    en: {
      title: 'The API key is not valid',
      explanation: 'The server did not accept the API key. It may be wrong, old or empty.',
      steps: ['Open Settings and the AI section.', 'Paste a new API key from the provider dashboard.', 'Check that the key has no extra spaces.', 'Save and try again.'],
    },
    de: {
      title: 'Der API-Schlüssel ist ungültig',
      explanation: 'Der Server hat den API-Schlüssel nicht akzeptiert. Er kann falsch, alt oder leer sein.',
      steps: ['Öffnen Sie Einstellungen und den Bereich KI.', 'Fügen Sie einen neuen API-Schlüssel aus dem Anbieter-Dashboard ein.', 'Prüfen Sie, dass der Schlüssel keine überflüssigen Leerzeichen enthält.', 'Speichern Sie und versuchen Sie es erneut.'],
    },
    uk: {
      title: 'API-ключ недійсний',
      explanation: 'Сервер не прийняв API-ключ. Він може бути неправильний, старий або порожній.',
      steps: ['Відкрийте «Налаштування» і розділ «ШІ».', 'Вставте новий API-ключ із панелі провайдера.', 'Перевірте, щоб у ключі не було зайвих пробілів.', 'Збережіть і спробуйте ще раз.'],
    },
    lt: {
      title: 'API raktas negalioja',
      explanation: 'Serveris nepriėmė API rakto. Jis gali būti neteisingas, pasenęs arba tuščias.',
      steps: ['Atidarykite Nustatymus ir skyrių DI.', 'Įklijuokite naują API raktą iš tiekėjo skydelio.', 'Patikrinkite, ar rakte nėra papildomų tarpų.', 'Išsaugokite ir bandykite dar kartą.'],
    },
    et: {
      title: 'API-võti ei kehti',
      explanation: 'Server ei võtnud API-võtit vastu. See võib olla vale, vana või tühi.',
      steps: ['Ava Seaded ja jaotis AI.', 'Kleebi uus API-võti teenusepakkuja juhtpaneelilt.', 'Kontrolli, et võtmes pole lisatühikuid.', 'Salvesta ja proovi uuesti.'],
    },
    kk: {
      title: 'API кілті жарамсыз',
      explanation: 'Сервер API кілтін қабылдамады. Ол қате, ескірген немесе бос болуы мүмкін.',
      steps: ['Параметрлер мен AI бөлімін ашыңыз.', 'Провайдер панелінен жаңа API кілтін қойыңыз.', 'Кілтте артық бос орындар жоқ екенін тексеріңіз.', 'Сақтап, қайталап көріңіз.'],
    },
  },
  'httpError:403': {
    lv: {
      title: 'Piekļuve liegta',
      explanation: 'Serveris atpazina pieprasījumu, bet neļāva to izpildīt. Bieži tas nozīmē, ka modelis nav pieejams ar šo atslēgu.',
      steps: ['Pārbaudi, vai atslēgai ir piekļuve izvēlētajam modelim.', 'Izvēlies citu modeli.', 'Pārbaudi konta ierobežojumus servera pārvaldniekā.', 'Mēģini vēlreiz.'],
    },
    ru: {
      title: 'Доступ запрещён',
      explanation: 'Сервер понял запрос, но не разрешил его выполнить. Часто это значит, что модель недоступна с этим ключом.',
      steps: ['Проверьте, что ключ даёт доступ к выбранной модели.', 'Выберите другую модель.', 'Проверьте ограничения аккаунта в панели провайдера.', 'Попробуйте снова.'],
    },
    en: {
      title: 'Access denied',
      explanation: 'The server understood the request but did not allow it. Often the model is not available with this key.',
      steps: ['Check that the key can use the selected model.', 'Choose another model.', 'Check account limits in the provider dashboard.', 'Try again.'],
    },
    de: {
      title: 'Zugriff verweigert',
      explanation: 'Der Server hat die Anfrage verstanden, aber nicht erlaubt. Oft ist das Modell mit diesem Schlüssel nicht verfügbar.',
      steps: ['Prüfen Sie, ob der Schlüssel das gewählte Modell nutzen darf.', 'Wählen Sie ein anderes Modell.', 'Prüfen Sie Kontolimits im Anbieter-Dashboard.', 'Versuchen Sie es erneut.'],
    },
    uk: {
      title: 'Доступ заборонено',
      explanation: 'Сервер зрозумів запит, але не дозволив його виконати. Часто це означає, що модель недоступна з цим ключем.',
      steps: ['Перевірте, чи має ключ доступ до вибраної моделі.', 'Виберіть іншу модель.', 'Перевірте обмеження облікового запису в панелі провайдера.', 'Спробуйте ще раз.'],
    },
    lt: {
      title: 'Prieiga uždrausta',
      explanation: 'Serveris suprato užklausą, bet neleido jos įvykdyti. Dažnai tai reiškia, kad modelis nepasiekiamas su šiuo raktu.',
      steps: ['Patikrinkite, ar raktas turi prieigą prie pasirinkto modelio.', 'Pasirinkite kitą modelį.', 'Patikrinkite paskyros apribojimus tiekėjo skydelyje.', 'Bandykite dar kartą.'],
    },
    et: {
      title: 'Juurdepääs keelatud',
      explanation: 'Server sai päringust aru, kuid ei lubanud seda täita. Tihti tähendab see, et mudel pole selle võtmega saadaval.',
      steps: ['Kontrolli, kas võtmel on valitud mudelile juurdepääs.', 'Vali teine mudel.', 'Kontrolli konto piiranguid teenusepakkuja juhtpaneelil.', 'Proovi uuesti.'],
    },
    kk: {
      title: 'Қатынау тыйылды',
      explanation: 'Сервер сұрауды түсінді, бірақ орындауға рұқсат бермеді. Көбінесе модель осы кілтпен қолжетімсіз.',
      steps: ['Кілттің таңдалған модельге қатынауы бар екенін тексеріңіз.', 'Басқа модельді таңдаңыз.', 'Провайдер панеліндегі тіркелгі шектеулерін тексеріңіз.', 'Қайталап көріңіз.'],
    },
  },
  'httpError:404': {
    lv: {
      title: 'Serveris vai modelis nav atrasts',
      explanation: 'Adrese ir nepareiza vai izvēlētais modelis neeksistē šajā serverī.',
      steps: ['Pārbaudi servera adresi Iestatījumos.', 'Pārbaudi modeļa nosaukumu (lielie un mazie burti ir svarīgi).', 'Atver servera dokumentāciju un salīdzini adresi.', 'Mēģini vēlreiz.'],
    },
    ru: {
      title: 'Сервер или модель не найдены',
      explanation: 'Адрес неверный или выбранной модели нет на этом сервере.',
      steps: ['Проверьте адрес сервера в настройках.', 'Проверьте название модели (регистр букв важен).', 'Откройте документацию провайдера и сравните адрес.', 'Попробуйте снова.'],
    },
    en: {
      title: 'Server or model not found',
      explanation: 'The address is wrong or the selected model does not exist on this server.',
      steps: ['Check the server address in Settings.', 'Check the model name (upper and lower case matter).', 'Compare the address with the provider documentation.', 'Try again.'],
    },
    de: {
      title: 'Server oder Modell nicht gefunden',
      explanation: 'Die Adresse ist falsch oder das gewählte Modell existiert auf diesem Server nicht.',
      steps: ['Prüfen Sie die Serveradresse in den Einstellungen.', 'Prüfen Sie den Modellnamen (Groß- und Kleinschreibung zählt).', 'Vergleichen Sie die Adresse mit der Dokumentation des Anbieters.', 'Versuchen Sie es erneut.'],
    },
    uk: {
      title: 'Сервер або модель не знайдено',
      explanation: 'Адреса неправильна або вибраної моделі немає на цьому сервері.',
      steps: ['Перевірте адресу сервера в налаштуваннях.', 'Перевірте назву моделі (великі й малі літери важливі).', 'Відкрийте документацію провайдера й порівняйте адресу.', 'Спробуйте ще раз.'],
    },
    lt: {
      title: 'Serveris ar modelis nerastas',
      explanation: 'Adresas neteisingas arba pasirinkto modelio šiame serveryje nėra.',
      steps: ['Patikrinkite serverio adresą nustatymuose.', 'Patikrinkite modelio pavadinimą (didžiosios ir mažosios raidės svarbios).', 'Atidarykite tiekėjo dokumentaciją ir palyginkite adresą.', 'Bandykite dar kartą.'],
    },
    et: {
      title: 'Serverit või mudelit ei leitud',
      explanation: 'Aadress on vale või valitud mudelit selles serveris ei ole.',
      steps: ['Kontrolli serveri aadressi seadetes.', 'Kontrolli mudeli nime (suured ja väikesed tähed loevad).', 'Ava teenusepakkuja dokumentatsioon ja võrdle aadressi.', 'Proovi uuesti.'],
    },
    kk: {
      title: 'Сервер немесе модель табылмады',
      explanation: 'Мекенжай қате немесе таңдалған модель бұл серверде жоқ.',
      steps: ['Параметрлердегі сервер мекенжайын тексеріңіз.', 'Модель атауын тексеріңіз (бас және кіші әріптер маңызды).', 'Провайдер құжаттамасын ашып, мекенжайды салыстырыңыз.', 'Қайталап көріңіз.'],
    },
  },
  'httpError:429': {
    lv: {
      title: 'Pārāk daudz pieprasījumu',
      explanation: 'Serveris uz laiku ierobežoja pieprasījumus vai beidzās kvota.',
      steps: ['Uzgaidi minūti un mēģini vēlreiz.', 'Pārbaudi kvotu un maksājumu servera pārvaldniekā.', 'Sūti mazāku attēlu vai īsāku tekstu.', 'Ja kļūda atkārtojas, izmanto citu modeli.'],
    },
    ru: {
      title: 'Слишком много запросов',
      explanation: 'Сервер временно ограничил запросы или квота закончилась.',
      steps: ['Подождите минуту и попробуйте снова.', 'Проверьте квоту и оплату в панели провайдера.', 'Отправьте меньшее изображение или более короткий текст.', 'Если ошибка повторяется, используйте другую модель.'],
    },
    en: {
      title: 'Too many requests',
      explanation: 'The server limited requests for a while or the quota is used up.',
      steps: ['Wait a minute and try again.', 'Check the quota and billing in the provider dashboard.', 'Send a smaller image or shorter text.', 'If it repeats, use another model.'],
    },
    de: {
      title: 'Zu viele Anfragen',
      explanation: 'Der Server hat Anfragen vorübergehend gedrosselt oder das Kontingent ist aufgebraucht.',
      steps: ['Warten Sie eine Minute und versuchen Sie es erneut.', 'Prüfen Sie Kontingent und Abrechnung im Anbieter-Dashboard.', 'Senden Sie ein kleineres Bild oder kürzeren Text.', 'Wenn es sich wiederholt, nutzen Sie ein anderes Modell.'],
    },
    uk: {
      title: 'Забагато запитів',
      explanation: 'Сервер тимчасово обмежив запити або квота вичерпана.',
      steps: ['Зачекайте хвилину й спробуйте ще раз.', 'Перевірте квоту й оплату в панелі провайдера.', 'Надішліть менше зображення або коротший текст.', 'Якщо помилка повторюється, використайте іншу модель.'],
    },
    lt: {
      title: 'Per daug užklausų',
      explanation: 'Serveris laikinai apribojo užklausas arba kvota išnaudota.',
      steps: ['Palaukite minutę ir bandykite dar kartą.', 'Patikrinkite kvotą ir mokėjimus tiekėjo skydelyje.', 'Siųskite mažesnį vaizdą arba trumpesnį tekstą.', 'Jei klaida kartojasi, naudokite kitą modelį.'],
    },
    et: {
      title: 'Liiga palju päringuid',
      explanation: 'Server piiras ajutiselt päringuid või kvoot sai otsa.',
      steps: ['Oota minut ja proovi uuesti.', 'Kontrolli kvooti ja arveldust teenusepakkuja juhtpaneelil.', 'Saada väiksem pilt või lühem tekst.', 'Kui viga kordub, kasuta teist mudelit.'],
    },
    kk: {
      title: 'Сұрау тым көп',
      explanation: 'Сервер сұрауларды уақытша шектеді немесе лимит таусылды.',
      steps: ['Бір минут күтіп, қайталап көріңіз.', 'Провайдер панелінде лимит пен төлемді тексеріңіз.', 'Кішірек сурет немесе қысқарақ мәтін жіберіңіз.', 'Қате қайталанса, басқа модельді қолданыңыз.'],
    },
  },
  'httpError:500': {
    lv: {
      title: 'MI servera kļūda',
      explanation: 'Serverī notika iekšēja kļūda. Tā nav saistīta ar tavu datoru.',
      steps: ['Uzgaidi dažas minūtes un mēģini vēlreiz.', 'Pārbaudi servera statusa lapu.', 'Izmēģini citu modeli.', 'Ja kļūda paliek, sazinies ar servera atbalstu.'],
    },
    ru: {
      title: 'Ошибка сервера ИИ',
      explanation: 'На сервере произошла внутренняя ошибка. Она не связана с вашим компьютером.',
      steps: ['Подождите несколько минут и попробуйте снова.', 'Проверьте страницу состояния провайдера.', 'Попробуйте другую модель.', 'Если ошибка не исчезает, обратитесь в поддержку провайдера.'],
    },
    en: {
      title: 'AI server error',
      explanation: 'An internal error happened on the server. It is not caused by your computer.',
      steps: ['Wait a few minutes and try again.', 'Check the provider status page.', 'Try another model.', 'If it stays, contact the provider support.'],
    },
    de: {
      title: 'KI-Serverfehler',
      explanation: 'Auf dem Server ist ein interner Fehler aufgetreten. Er liegt nicht an Ihrem Computer.',
      steps: ['Warten Sie ein paar Minuten und versuchen Sie es erneut.', 'Prüfen Sie die Statusseite des Anbieters.', 'Versuchen Sie ein anderes Modell.', 'Bleibt der Fehler, wenden Sie sich an den Support des Anbieters.'],
    },
    uk: {
      title: 'Помилка сервера ШІ',
      explanation: 'На сервері сталася внутрішня помилка. Вона не пов’язана з вашим комп’ютером.',
      steps: ['Зачекайте кілька хвилин і спробуйте ще раз.', 'Перевірте сторінку стану провайдера.', 'Спробуйте іншу модель.', 'Якщо помилка не зникає, зверніться до підтримки провайдера.'],
    },
    lt: {
      title: 'DI serverio klaida',
      explanation: 'Serveryje įvyko vidinė klaida. Ji nesusijusi su jūsų kompiuteriu.',
      steps: ['Palaukite kelias minutes ir bandykite dar kartą.', 'Patikrinkite tiekėjo būsenos puslapį.', 'Išbandykite kitą modelį.', 'Jei klaida lieka, kreipkitės į tiekėjo palaikymą.'],
    },
    et: {
      title: 'AI serveri viga',
      explanation: 'Serveris tekkis sisemine viga. See ei ole sinu arvuti põhjustatud.',
      steps: ['Oota paar minutit ja proovi uuesti.', 'Kontrolli teenusepakkuja olekulehte.', 'Proovi teist mudelit.', 'Kui viga püsib, võta ühendust teenusepakkuja toega.'],
    },
    kk: {
      title: 'AI серверінің қатесі',
      explanation: 'Серверде ішкі қате болды. Ол сіздің компьютеріңізге байланысты емес.',
      steps: ['Бірнеше минут күтіп, қайталап көріңіз.', 'Провайдердің күй бетін тексеріңіз.', 'Басқа модельді байқап көріңіз.', 'Қате кетпесе, провайдер қолдауына хабарласыңыз.'],
    },
  },
  network: {
    lv: {
      title: 'Nav savienojuma ar MI serveri',
      explanation: 'Programma nevarēja pieslēgties serverim. Iemesls var būt internets, starpniekserveris vai nepareiza adrese.',
      steps: ['Pārbaudi interneta savienojumu.', 'Pārbaudi servera adresi Iestatījumos.', 'Ja izmanto starpniekserveri vai VPN, pārbaudi tā iestatījumus.', 'Mēģini vēlreiz.'],
    },
    ru: {
      title: 'Нет связи с сервером ИИ',
      explanation: 'Программа не смогла подключиться к серверу. Причина может быть в интернете, прокси или неверном адресе.',
      steps: ['Проверьте подключение к интернету.', 'Проверьте адрес сервера в настройках.', 'Если вы используете прокси или VPN, проверьте их настройки.', 'Попробуйте снова.'],
    },
    en: {
      title: 'Cannot reach the AI server',
      explanation: 'The app could not connect to the server. The cause may be the internet, a proxy or a wrong address.',
      steps: ['Check the internet connection.', 'Check the server address in Settings.', 'If you use a proxy or VPN, check its settings.', 'Try again.'],
    },
    de: {
      title: 'Keine Verbindung zum KI-Server',
      explanation: 'Die App konnte sich nicht mit dem Server verbinden. Ursache können Internet, ein Proxy oder eine falsche Adresse sein.',
      steps: ['Prüfen Sie die Internetverbindung.', 'Prüfen Sie die Serveradresse in den Einstellungen.', 'Wenn Sie Proxy oder VPN nutzen, prüfen Sie deren Einstellungen.', 'Versuchen Sie es erneut.'],
    },
    uk: {
      title: 'Немає зв’язку із сервером ШІ',
      explanation: 'Програмі не вдалося підключитися до сервера. Причиною можуть бути інтернет, проксі або неправильна адреса.',
      steps: ['Перевірте підключення до інтернету.', 'Перевірте адресу сервера в налаштуваннях.', 'Якщо використовуєте проксі або VPN, перевірте їхні налаштування.', 'Спробуйте ще раз.'],
    },
    lt: {
      title: 'Nėra ryšio su DI serveriu',
      explanation: 'Programa negalėjo prisijungti prie serverio. Priežastis gali būti internetas, tarpinis serveris arba neteisingas adresas.',
      steps: ['Patikrinkite interneto ryšį.', 'Patikrinkite serverio adresą nustatymuose.', 'Jei naudojate tarpinį serverį arba VPN, patikrinkite jų nustatymus.', 'Bandykite dar kartą.'],
    },
    et: {
      title: 'AI serveriga pole ühendust',
      explanation: 'Rakendus ei saanud serveriga ühendust luua. Põhjus võib olla internet, puhverserver või vale aadress.',
      steps: ['Kontrolli internetiühendust.', 'Kontrolli serveri aadressi seadetes.', 'Kui kasutad puhverserverit või VPN-i, kontrolli selle seadeid.', 'Proovi uuesti.'],
    },
    kk: {
      title: 'AI серверімен байланыс жоқ',
      explanation: 'Бағдарлама серверге қосыла алмады. Себебі интернет, прокси немесе қате мекенжай болуы мүмкін.',
      steps: ['Интернет байланысын тексеріңіз.', 'Параметрлердегі сервер мекенжайын тексеріңіз.', 'Прокси немесе VPN қолдансаңыз, оның параметрлерін тексеріңіз.', 'Қайталап көріңіз.'],
    },
  },
  buildFailed: {
    lv: {
      title: 'Modeli neizdevās izveidot',
      explanation: 'MI atbilde pienāca, bet no tās nevarēja uzbūvēt derīgu ģeometriju.',
      steps: ['Vienkāršo detaļu un norādi mazāk elementu.', 'Norādi visus izmērus milimetros.', 'Mēģini vēlreiz ar citu formulējumu.', 'Izvēlies spēcīgāku modeli.'],
    },
    ru: {
      title: 'Не удалось построить модель',
      explanation: 'Ответ ИИ пришёл, но из него не получилось построить корректную геометрию.',
      steps: ['Упростите деталь и укажите меньше элементов.', 'Укажите все размеры в миллиметрах.', 'Попробуйте снова с другой формулировкой.', 'Выберите более сильную модель.'],
    },
    en: {
      title: 'The model could not be built',
      explanation: 'The AI answer arrived, but it did not produce valid geometry.',
      steps: ['Simplify the part and ask for fewer features.', 'Give all sizes in millimetres.', 'Try again with different wording.', 'Choose a stronger model.'],
    },
    de: {
      title: 'Das Modell konnte nicht erstellt werden',
      explanation: 'Die KI-Antwort kam an, ergab aber keine gültige Geometrie.',
      steps: ['Vereinfachen Sie das Teil und fordern Sie weniger Elemente.', 'Geben Sie alle Maße in Millimetern an.', 'Versuchen Sie es mit anderer Formulierung erneut.', 'Wählen Sie ein leistungsfähigeres Modell.'],
    },
    uk: {
      title: 'Не вдалося побудувати модель',
      explanation: 'Відповідь ШІ надійшла, але з неї не вийшло побудувати коректну геометрію.',
      steps: ['Спростіть деталь і вкажіть менше елементів.', 'Укажіть усі розміри в міліметрах.', 'Спробуйте ще раз з іншим формулюванням.', 'Виберіть потужнішу модель.'],
    },
    lt: {
      title: 'Modelio sukurti nepavyko',
      explanation: 'DI atsakymas gautas, bet iš jo nepavyko sukurti tinkamos geometrijos.',
      steps: ['Supaninkite detalę ir nurodykite mažiau elementų.', 'Nurodykite visus matmenis milimetrais.', 'Bandykite dar kartą kita formuluote.', 'Pasirinkite galingesnį modelį.'],
    },
    et: {
      title: 'Mudelit ei õnnestunud ehitada',
      explanation: 'AI vastus jõudis kohale, kuid sellest ei saanud kehtivat geomeetriat ehitada.',
      steps: ['Lihtsusta detaili ja küsi vähem elemente.', 'Märgi kõik mõõdud millimeetrites.', 'Proovi uuesti teise sõnastusega.', 'Vali võimekam mudel.'],
    },
    kk: {
      title: 'Модель құрылмады',
      explanation: 'AI жауабы келді, бірақ одан жарамды геометрия құру мүмкін болмады.',
      steps: ['Бөлшекті қарапайымдатып, азырақ элемент сұраңыз.', 'Барлық өлшемдерді миллиметрмен көрсетіңіз.', 'Басқа тұжырыммен қайталап көріңіз.', 'Мықтырақ модельді таңдаңыз.'],
    },
  },
  imageReadFailed: {
    lv: {
      title: 'Attēlu neizdevās nolasīt',
      explanation: 'Izvēlētais fails nav derīgs attēls vai ir bojāts.',
      steps: ['Izvēlies JPG, PNG vai WebP attēlu.', 'Pārbaudi, vai fails atveras citā programmā.', 'Sagatavo mazāku attēlu un mēģini vēlreiz.'],
    },
    ru: {
      title: 'Не удалось прочитать изображение',
      explanation: 'Выбранный файл не является корректным изображением или повреждён.',
      steps: ['Выберите изображение JPG, PNG или WebP.', 'Проверьте, открывается ли файл в другой программе.', 'Подготовьте меньшее изображение и попробуйте снова.'],
    },
    en: {
      title: 'The image could not be read',
      explanation: 'The selected file is not a valid image or is damaged.',
      steps: ['Choose a JPG, PNG or WebP image.', 'Check that the file opens in another app.', 'Prepare a smaller image and try again.'],
    },
    de: {
      title: 'Das Bild konnte nicht gelesen werden',
      explanation: 'Die gewählte Datei ist kein gültiges Bild oder ist beschädigt.',
      steps: ['Wählen Sie ein JPG-, PNG- oder WebP-Bild.', 'Prüfen Sie, ob die Datei sich in einer anderen App öffnet.', 'Bereiten Sie ein kleineres Bild vor und versuchen Sie es erneut.'],
    },
    uk: {
      title: 'Не вдалося прочитати зображення',
      explanation: 'Вибраний файл не є коректним зображенням або пошкоджений.',
      steps: ['Виберіть зображення JPG, PNG або WebP.', 'Перевірте, чи файл відкривається в іншій програмі.', 'Підготуйте менше зображення й спробуйте ще раз.'],
    },
    lt: {
      title: 'Vaizdo perskaityti nepavyko',
      explanation: 'Pasirinktas failas nėra tinkamas vaizdas arba yra pažeistas.',
      steps: ['Pasirinkite JPG, PNG arba WebP vaizdą.', 'Patikrinkite, ar failas atsidaro kitoje programoje.', 'Paruoškite mažesnį vaizdą ir bandykite dar kartą.'],
    },
    et: {
      title: 'Pilti ei õnnestunud lugeda',
      explanation: 'Valitud fail ei ole kehtiv pilt või on kahjustatud.',
      steps: ['Vali JPG-, PNG- või WebP-pilt.', 'Kontrolli, kas fail avaneb teises rakenduses.', 'Valmista väiksem pilt ja proovi uuesti.'],
    },
    kk: {
      title: 'Суретті оқу мүмкін болмады',
      explanation: 'Таңдалған файл жарамды сурет емес немесе бүлінген.',
      steps: ['JPG, PNG немесе WebP суретін таңдаңыз.', 'Файл басқа бағдарламада ашыла ма, тексеріңіз.', 'Кішірек сурет дайындап, қайталап көріңіз.'],
    },
  },
  aborted: {
    lv: {
      title: 'Pieprasījums pārtraukts',
      explanation: 'Tu vai programma pārtrauca pieprasījumu pirms atbildes.',
      steps: ['Mēģini vēlreiz, ja vēl vajag rezultātu.', 'Lieliem uzdevumiem dod vairāk laika.'],
    },
    ru: {
      title: 'Запрос отменён',
      explanation: 'Вы или программа остановили запрос до получения ответа.',
      steps: ['Попробуйте снова, если результат всё ещё нужен.', 'Для больших задач дайте больше времени.'],
    },
    en: {
      title: 'Request cancelled',
      explanation: 'You or the app stopped the request before the answer arrived.',
      steps: ['Try again if you still need the result.', 'Give large tasks more time.'],
    },
    de: {
      title: 'Anfrage abgebrochen',
      explanation: 'Sie oder die App haben die Anfrage vor der Antwort gestoppt.',
      steps: ['Versuchen Sie es erneut, wenn Sie das Ergebnis noch brauchen.', 'Geben Sie großen Aufgaben mehr Zeit.'],
    },
    uk: {
      title: 'Запит скасовано',
      explanation: 'Ви або програма зупинили запит до отримання відповіді.',
      steps: ['Спробуйте ще раз, якщо результат ще потрібен.', 'Для великих завдань дайте більше часу.'],
    },
    lt: {
      title: 'Užklausa atšaukta',
      explanation: 'Jūs arba programa sustabdėte užklausą prieš gavus atsakymą.',
      steps: ['Bandykite dar kartą, jei rezultato dar reikia.', 'Didelėms užduotims skirkite daugiau laiko.'],
    },
    et: {
      title: 'Päring tühistatud',
      explanation: 'Sina või rakendus peatasid päringu enne vastuse saabumist.',
      steps: ['Proovi uuesti, kui tulemust veel vajad.', 'Anna suurtele ülesannetele rohkem aega.'],
    },
    kk: {
      title: 'Сұрау тоқтатылды',
      explanation: 'Сіз немесе бағдарлама жауап келмей тұрып сұрауды тоқтаттыңыз.',
      steps: ['Нәтиже әлі қажет болса, қайталап көріңіз.', 'Үлкен тапсырмаларға көбірек уақыт беріңіз.'],
    },
  },
}

/** Generic answer for any error without a matching entry in the table. */
const FALLBACK: Record<Lang, (raw: string) => AiErrorHelp> = {
  lv: (raw) => ({
    title: 'MI pieprasījums neizdevās',
    explanation: `Serveris atgrieza kļūdu: ${raw || 'nezināma kļūda'}.`,
    steps: ['Pārbaudi MI iestatījumus un API atslēgu.', 'Mēģini vēlreiz pēc brīža.', 'Ja kļūda atkārtojas, izmēģini citu modeli.'],
  }),
  ru: (raw) => ({
    title: 'Запрос к ИИ не удался',
    explanation: `Сервер вернул ошибку: ${raw || 'неизвестная ошибка'}.`,
    steps: ['Проверьте настройки ИИ и API-ключ.', 'Попробуйте снова через некоторое время.', 'Если ошибка повторяется, попробуйте другую модель.'],
  }),
  en: (raw) => ({
    title: 'The AI request failed',
    explanation: `The server returned an error: ${raw || 'unknown error'}.`,
    steps: ['Check the AI settings and API key.', 'Try again after a moment.', 'If it repeats, try another model.'],
  }),
  de: (raw) => ({
    title: 'Die KI-Anfrage ist fehlgeschlagen',
    explanation: `Der Server meldete einen Fehler: ${raw || 'unbekannter Fehler'}.`,
    steps: ['Prüfen Sie KI-Einstellungen und API-Schlüssel.', 'Versuchen Sie es nach einem Moment erneut.', 'Wenn es sich wiederholt, versuchen Sie ein anderes Modell.'],
  }),
  uk: (raw) => ({
    title: 'Запит до ШІ не вдався',
    explanation: `Сервер повернув помилку: ${raw || 'невідома помилка'}.`,
    steps: ['Перевірте налаштування ШІ та API-ключ.', 'Спробуйте ще раз за мить.', 'Якщо помилка повторюється, спробуйте іншу модель.'],
  }),
  lt: (raw) => ({
    title: 'DI užklausa nepavyko',
    explanation: `Serveris grąžino klaidą: ${raw || 'nežinoma klaida'}.`,
    steps: ['Patikrinkite DI nustatymus ir API raktą.', 'Po kurio laiko bandykite dar kartą.', 'Jei klaida kartojasi, išbandykite kitą modelį.'],
  }),
  et: (raw) => ({
    title: 'AI-päring ebaõnnestus',
    explanation: `Server tagastas vea: ${raw || 'tundmatu viga'}.`,
    steps: ['Kontrolli AI seadeid ja API-võtit.', 'Proovi natukese aja pärast uuesti.', 'Kui viga kordub, proovi teist mudelit.'],
  }),
  kk: (raw) => ({
    title: 'AI сұрауы сәтсіз аяқталды',
    explanation: `Сервер қате қайтарды: ${raw || 'белгісіз қате'}.`,
    steps: ['AI параметрлері мен API кілтін тексеріңіз.', 'Біраз уақыттан кейін қайталап көріңіз.', 'Қате қайталанса, басқа модельді байқап көріңіз.'],
  }),
}

function languageOf(language: string): Lang {
  const code = String(language || '').toLowerCase().split(/[-_]/)[0]
  return (LANGS as string[]).includes(code) ? (code as Lang) : 'en'
}

/** Explain an AI error code or message in plain words with fix steps. */
export function explainAiError(error: string, language: string): AiErrorHelp {
  const lang = languageOf(language)
  const raw = (error || '').trim()
  const code = raw.replace(/^ai\./, '')
  let key = code
  if (/^httpError:5\d\d$/.test(code)) key = 'httpError:500'
  if (/^httpError:4\d\d$/.test(code) && !HELP[code]) key = code === 'httpError:400' ? 'invalidResponse' : 'httpError:404'
  if (!HELP[key] && /fetch|network|failed to fetch|load failed|econn|enotfound|socket/i.test(raw)) key = 'network'
  if (!HELP[key] && /abort/i.test(raw)) key = 'aborted'
  const entry = HELP[key]
  if (entry) return entry[lang]
  return FALLBACK[lang](raw)
}
