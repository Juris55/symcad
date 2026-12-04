/**
 * Catalogue model names in the eight interface languages.
 *
 * The catalogue itself is data, not UI copy: a model name is built from a base
 * noun ("Pamatkorpus"), a size and an optional variant after a dash ("— ozols",
 * "— 3 atvilktnes"). Translating the 202 full names by hand would duplicate the
 * same nouns over and over, so this module translates the building blocks and
 * composes the name the same way the catalogue does. A test checks that every
 * base and every variant used by the catalogue has a translation in all eight
 * languages, so a new model cannot silently fall back to Latvian.
 */
export type CatalogLanguage = 'lv' | 'ru' | 'en' | 'de' | 'uk' | 'lt' | 'et' | 'kk'

const LANGUAGES: CatalogLanguage[] = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

/** One row: Latvian, Russian, English, German, Ukrainian, Lithuanian, Estonian, Kazakh. */
type Row = [string, string, string, string, string, string, string, string]

const toMap = (rows: Row[]): Record<string, Record<CatalogLanguage, string>> => {
  const map: Record<string, Record<CatalogLanguage, string>> = {}
  for (const row of rows) {
    const entry = {} as Record<CatalogLanguage, string>
    LANGUAGES.forEach((language, index) => { entry[language] = row[index] })
    map[row[0]] = entry
  }
  return map
}

/** Base nouns, without the size number. */
const BASE_ROWS: Row[] = [
  ['Aklā stūra korpuss', 'Корпус слепого угла', 'Blind corner unit', 'Blinden-Eckkorpus', 'Корпус сліпого кута', 'Aklo kampo korpusas', 'Pimeda nurga kapp', 'Соқыр бұрыш корпусы'],
  ['Apavu plaukts', 'Обувная полка', 'Shoe rack', 'Schuhregal', 'Взуттєва полиця', 'Batų lentyna', 'Jalatsiriiul', 'Аяқ киім сөресі'],
  ['Apavu skapis', 'Обувной шкаф', 'Shoe cabinet', 'Schuhschrank', 'Взуттєва шафа', 'Batų spinta', 'Jalatsikapp', 'Аяқ киім шкафы'],
  ['Apavu sols', 'Обувная скамья', 'Shoe bench', 'Schuhbank', 'Взуттєва лава', 'Batų suolas', 'Jalatsipink', 'Аяқ киім орындығы'],
  ['Apaļš kafijas galdiņš', 'Круглый кофейный столик', 'Round coffee table', 'Runder Couchtisch', 'Круглий кавовий столик', 'Apvalus kavos staliukas', 'Ümar kohvilaud', 'Дөңгелек кофе үстелі'],
  ['Apaļš ēdamgalds', 'Круглый обеденный стол', 'Round dining table', 'Runder Esstisch', 'Круглий обідній стіл', 'Apvalus valgomojo stalas', 'Ümar söögilaud', 'Дөңгелек ас үстелі'],
  ['Atkritumu šķirošanas korpuss', 'Корпус для сортировки отходов', 'Waste sorting unit', 'Abfalltrennkörper', 'Корпус для сортування відходів', 'Atliekų rūšiavimo korpusas', 'Jäätmesorteerimiskapp', 'Қалдықтарды сұрыптау корпусы'],
  ['Atvērti plaukti', 'Открытые полки', 'Open shelving', 'Offene Regale', 'Відкриті полиці', 'Atviros lentynos', 'Avatud riiulid', 'Ашық сөрелер'],
  ['Atvērts drēbju skapis', 'Открытый шкаф для одежды', 'Open wardrobe', 'Offener Kleiderschrank', 'Відкрита шафа для одягу', 'Atvira drabužių spinta', 'Avatud riidekapp', 'Ашық киім шкафы'],
  ['Atvērts pamatkorpus', 'Открытый базовый корпус', 'Open base unit', 'Offener Grundkorpus', 'Відкритий базовий корпус', 'Atviras pagrindinis korpusas', 'Avatud baaskapp', 'Ашық негізгі корпус'],
  ['Atvērts sienas plaukts', 'Открытая настенная полка', 'Open wall shelf', 'Offenes Wandregal', 'Відкрита настінна полиця', 'Atvira sieninė lentyna', 'Avatud seinariiul', 'Ашық қабырға сөресі'],
  ['Atvērts sienas skapis', 'Открытый настенный шкаф', 'Open wall cabinet', 'Offener Wandschrank', 'Відкрита настінна шафа', 'Atvira sieninė spintelė', 'Avatud seinakapp', 'Ашық қабырға шкафы'],
  ['Augsta kumode', 'Высокий комод', 'Tall chest of drawers', 'Hohe Kommode', 'Високий комод', 'Aukšta komoda', 'Kõrge kummut', 'Биік кеуде'],
  ['Augstais korpuss', 'Высокий корпус', 'Tall unit', 'Hoher Korpus', 'Високий корпус', 'Aukštas korpusas', 'Kõrge kapp', 'Биік корпус'],
  ['Augstais skapis', 'Высокий шкаф', 'Tall cabinet', 'Hoher Schrank', 'Висока шафа', 'Aukšta spinta', 'Kõrge kapp', 'Биік шкаф'],
  ['Biroja galds', 'Офисный стол', 'Office desk', 'Bürotisch', 'Офісний стіл', 'Biuro stalas', 'Kontorilaud', 'Кеңсе үстелі'],
  ['Biroja plauktu skapis', 'Офисный стеллаж', 'Office shelving unit', 'Büroregalschrank', 'Офісна стелажна шафа', 'Biuro lentynų spinta', 'Kontori riiulikapp', 'Кеңсе сөре шкафы'],
  ['Biroja skapis', 'Офисный шкаф', 'Office cabinet', 'Büroschrank', 'Офісна шафа', 'Biuro spinta', 'Kontorikapp', 'Кеңсе шкафы'],
  ['Blakusgaldiņš', 'Приставной столик', 'Side table', 'Beistelltisch', 'Бічний столик', 'Šoninis staliukas', 'Kõrvalaud', 'Жанындағы үстел'],
  ['Brokastu bāra korpuss', 'Корпус барной стойки для завтраков', 'Breakfast bar unit', 'Frühstücksbar-Korpus', 'Корпус барної стійки', 'Pusryčių baro korpusas', 'Hommikusöögiletikorpus', 'Таңғы ас бар корпусы'],
  ['Bāra galds', 'Барный стол', 'Bar table', 'Bartisch', 'Барний стіл', 'Baro stalas', 'Baarilaud', 'Бар үстелі'],
  ['Bāra skapis', 'Барный шкаф', 'Bar cabinet', 'Barschrank', 'Барна шафа', 'Baro spinta', 'Baarikapp', 'Бар шкафы'],
  ['Bēniņu plaukti', 'Чердачные полки', 'Loft shelving', 'Dachbodenregale', 'Горищні полиці', 'Palėpės lentynos', 'Pööninguriiulid', 'Шатыр сөрелері'],
  ['Bērnu galds', 'Детский стол', 'Kids table', 'Kindertisch', 'Дитячий стіл', 'Vaikų stalas', 'Lastelaud', 'Балалар үстелі'],
  ['Bērnu gultiņa', 'Детская кроватка', 'Crib', 'Kinderbett', 'Дитяче ліжко', 'Vaikiška lovelė', 'Lastevoodi', 'Балалар төсегі'],
  ['Bērnu plaukti', 'Детские полки', 'Kids shelving', 'Kinderregale', 'Дитячі полиці', 'Vaikų lentynos', 'Lasteriiulid', 'Балалар сөрелері'],
  ['Bērnu rakstāmgalds', 'Детский письменный стол', 'Kids desk', 'Kinderschreibtisch', 'Дитячий письмовий стіл', 'Vaikų rašomasis stalas', 'Laste kirjutuslaud', 'Балалар жазу үстелі'],
  ['Bērnu skapis', 'Детский шкаф', 'Kids wardrobe', 'Kinderschrank', 'Дитяча шафа', 'Vaikų spinta', 'Lastekapp', 'Балалар шкафы'],
  ['Cepeškrāsns korpuss', 'Корпус для духовки', 'Oven housing', 'Backofenkorpus', 'Корпус для духовки', 'Orkaitės korpusas', 'Ahjukapp', 'Пеш корпусы'],
  ['Cepeškrāsns un mikroviļņu korpuss', 'Корпус для духовки и микроволновки', 'Oven and microwave housing', 'Backofen-Mikrowellen-Korpus', 'Корпус для духовки та мікрохвильовки', 'Orkaitės ir mikrobangų korpusas', 'Ahju ja mikrolaineahju kapp', 'Пеш және микротолқын корпусы'],
  ['Darbgalds', 'Верстак', 'Workbench', 'Werkbank', 'Верстат', 'Darbastalis', 'Tööpink', 'Жұмыс үстелі'],
  ['Datorgalds', 'Компьютерный стол', 'Computer desk', 'Computertisch', 'Комп\'ютерний стіл', 'Kompiuterio stalas', 'Arvutilaud', 'Компьютер үстелі'],
  ['Divstāvu gulta', 'Двухъярусная кровать', 'Bunk bed', 'Etagenbett', 'Двоярусне ліжко', 'Dviaukštė lova', 'Nariuvoodi', 'Екі қабатты төсек'],
  ['Drēbju pakaramais', 'Вешалка для одежды', 'Coat rack', 'Kleiderständer', 'Вішалка для одягу', 'Drabužių pakaba', 'Riidepuu', 'Киім ілгіш'],
  ['Drēbju skapis', 'Шкаф для одежды', 'Wardrobe', 'Kleiderschrank', 'Шафа для одягу', 'Drabužių spinta', 'Riidekapp', 'Киім шкафы'],
  ['Dvielu plaukts', 'Полка для полотенец', 'Towel shelf', 'Handtuchregal', 'Полиця для рушників', 'Rankšluosčių lentyna', 'Rätikuriiul', 'Сүлгі сөресі'],
  ['Dzīvojamās istabas siena', 'Стена для гостиной', 'Living room wall unit', 'Wohnzimmerwand', 'Стіна для вітальні', 'Svetainės siena', 'Elutoaseina', 'Қонақ бөлме қабырғасы'],
  ['Garāžas plaukti', 'Гаражные полки', 'Garage shelving', 'Garagenregale', 'Гаражні полиці', 'Garažo lentynos', 'Garaažiriiulid', 'Гараж сөрелері'],
  ['Garšvielu plaukts', 'Полка для специй', 'Spice rack', 'Gewürzregal', 'Полиця для спецій', 'Prieskonių lentyna', 'Vürtsiriiul', 'Дәмдеуіш сөресі'],
  ['Gulta', 'Кровать', 'Bed', 'Bett', 'Ліжко', 'Lova', 'Voodi', 'Төсек'],
  ['Istabas sadalītājs', 'Разделитель комнаты', 'Room divider', 'Raumteiler', 'Роздільник кімнати', 'Kambario pertvara', 'Ruumijagaja', 'Бөлме бөлгіш'],
  ['Izlietnes korpuss', 'Корпус для раковины', 'Sink unit', 'Spülenkorpus', 'Корпус для раковини', 'Kriauklės korpusas', 'Valukapp', 'Раковина корпусы'],
  ['Kafijas galdiņš', 'Кофейный столик', 'Coffee table', 'Couchtisch', 'Кавовий столик', 'Kavos staliukas', 'Kohvilaud', 'Кофе үстелі'],
  ['Kartotēka', 'Картотека', 'Filing cabinet', 'Karteischrank', 'Картотека', 'Kortelių spinta', 'Kartoteek', 'Картотека'],
  ['Kastes plaukts', 'Полка для ящиков', 'Box shelf', 'Kistenregal', 'Полиця для ящиків', 'Dėžių lentyna', 'Kastiriiul', 'Қорап сөресі'],
  ['Konsoles galds', 'Консольный стол', 'Console table', 'Konsolentisch', 'Консольний стіл', 'Konsolinis stalas', 'Konsoolla', 'Консоль үстелі'],
  ['Kubu plaukti', 'Кубические полки', 'Cube shelving', 'Würfelregale', 'Кубічні полиці', 'Kubų lentynos', 'Kuubikriiulid', 'Куб сөрелері'],
  ['Kumode', 'Комод', 'Chest of drawers', 'Kommode', 'Комод', 'Komoda', 'Kummut', 'Кеуде'],
  ['Ledusskapja korpuss', 'Корпус для холодильника', 'Fridge housing', 'Kühlschrankkorpus', 'Корпус для холодильника', 'Šaldytuvo korpusas', 'Külmkapikorpus', 'Тоңазытқыш корпусы'],
  ['Naktsgaldiņš', 'Прикроватная тумбочка', 'Nightstand', 'Nachttisch', 'Приліжкова тумбочка', 'Naktinis staliukas', 'Öökapp', 'Түнгі үстел'],
  ['Nosūcēja skapis', 'Шкаф для вытяжки', 'Hood cabinet', 'Dunstabzugsschrank', 'Шафа для витяжки', 'Gartraukio spintelė', 'Õhupuhastikapp', 'Сорғыш шкафы'],
  ['Pamatkorpus', 'Базовый корпус', 'Base unit', 'Grundkorpus', 'Базовий корпус', 'Pagrindinis korpusas', 'Baaskapp', 'Негізгі корпус'],
  ['Plauktu skapis', 'Стеллаж', 'Shelving unit', 'Regalschrank', 'Стелаж', 'Lentynų spinta', 'Riiulikapp', 'Сөре шкафы'],
  ['Plašais skapis', 'Сервант', 'Sideboard', 'Sideboard', 'Сервант', 'Bufetas', 'Kummutkapp', 'Асхана шкафы'],
  ['Plīts korpuss', 'Корпус для плиты', 'Hob unit', 'Kochfeldkorpus', 'Корпус для плити', 'Kaitlentės korpusas', 'Pliidikorpus', 'Плита корпусы'],
  ['Priekšnama skapis', 'Шкаф для прихожей', 'Hallway cabinet', 'Dielenschrank', 'Шафа для передпокою', 'Prieškambario spinta', 'Esikukapp', 'Дәліз шкафы'],
  ['Radiatora pārsegs', 'Экран для радиатора', 'Radiator cover', 'Heizkörperverkleidung', 'Екран для радіатора', 'Radiatoriaus gaubtas', 'Radiaatorikate', 'Радиатор қаптамасы'],
  ['Rakstāmgalds', 'Письменный стол', 'Writing desk', 'Schreibtisch', 'Письмовий стіл', 'Rašomasis stalas', 'Kirjutuslaud', 'Жазу үстелі'],
  ['Retro kumode', 'Ретро-комод', 'Retro chest', 'Retro-Kommode', 'Ретро-комод', 'Retro komoda', 'Retro-kummut', 'Ретро кеуде'],
  ['Rotaļlietu lāde', 'Ящик для игрушек', 'Toy chest', 'Spielzeugtruhe', 'Ящик для іграшок', 'Žaislų skrynia', 'Mänguasjakast', 'Ойыншық жәшігі'],
  ['Rotaļlietu plaukts', 'Полка для игрушек', 'Toy shelf', 'Spielzeugregal', 'Полиця для іграшок', 'Žaislų lentyna', 'Mänguasjariiul', 'Ойыншық сөресі'],
  ['Saimniecības skapis', 'Хозяйственный шкаф', 'Utility cabinet', 'Hauswirtschaftsschrank', 'Господарська шафа', 'Ūkio spinta', 'Majapidamiskapp', 'Шаруашылық шкафы'],
  ['Savienojošais sienas skapis', 'Соединительный настенный шкаф', 'Bridging wall cabinet', 'Verbindender Wandschrank', 'З\'єднувальна настінна шафа', 'Jungiamoji sieninė spintelė', 'Ühendav seinakapp', 'Байланыстырғыш қабырға шкафы'],
  ['Sienas skapis', 'Настенный шкаф', 'Wall cabinet', 'Wandschrank', 'Настінна шафа', 'Sieninė spintelė', 'Seinakapp', 'Қабырға шкафы'],
  ['Skapis', 'Шкаф', 'Cabinet', 'Schrank', 'Шафа', 'Spinta', 'Kapp', 'Шкаф'],
  ['Slotu skapis', 'Шкаф для швабр', 'Broom cabinet', 'Besenschrank', 'Шафа для швабр', 'Šluotų spinta', 'Luuakapp', 'Сыпырғыш шкафы'],
  ['Sols', 'Скамья', 'Bench', 'Bank', 'Лава', 'Suolas', 'Pink', 'Орындық'],
  ['Spoguļskapis', 'Зеркальный шкаф', 'Mirror cabinet', 'Spiegelschrank', 'Дзеркальна шафа', 'Veidrodinė spintelė', 'Peeglikapp', 'Айна шкафы'],
  ['Stūra drēbju skapis', 'Угловой шкаф для одежды', 'Corner wardrobe', 'Eck-Kleiderschrank', 'Кутова шафа для одягу', 'Kampinė drabužių spinta', 'Nurgariidekapp', 'Бұрыштық киім шкафы'],
  ['Stūra galds', 'Угловой стол', 'Corner desk', 'Ecktisch', 'Кутовий стіл', 'Kampinis stalas', 'Nurgalaud', 'Бұрыштық үстел'],
  ['Stūra pamatkorpus', 'Угловой базовый корпус', 'Corner base unit', 'Eck-Grundkorpus', 'Кутовий базовий корпус', 'Kampinis pagrindinis korpusas', 'Nurga baaskapp', 'Бұрыштық негізгі корпус'],
  ['Stūra sienas skapis', 'Угловой настенный шкаф', 'Corner wall cabinet', 'Eck-Wandschrank', 'Кутова настінна шафа', 'Kampinė sieninė spintelė', 'Nurga seinakapp', 'Бұрыштық қабырға шкафы'],
  ['TV skapis', 'ТВ-тумба', 'TV stand', 'TV-Schrank', 'ТБ-тумба', 'TV spintelė', 'TV-kapp', 'ТВ сөресі'],
  ['Trauku mašīnas niša', 'Ниша для посудомоечной машины', 'Dishwasher niche', 'Geschirrspüler-Nische', 'Ніша для посудомийної машини', 'Indaplovės niša', 'Nõudepesumasina nišš', 'Ыдыс жуғыш машина нишасы'],
  ['Tualetes galdiņš', 'Туалетный столик', 'Dressing table', 'Schminktisch', 'Туалетний столик', 'Tualetinis staliukas', 'Tualettlaud', 'Әжетхана үстелі'],
  ['Uzglabāšanas kaste', 'Ящик для хранения', 'Storage box', 'Aufbewahrungskiste', 'Ящик для зберігання', 'Sandėliavimo dėžė', 'Hoiukast', 'Сақтау жәшігі'],
  ['Uzglabāšanas sols', 'Скамья с хранением', 'Storage bench', 'Aufbewahrungsbank', 'Лава зі зберіганням', 'Sandėliavimo suolas', 'Hoiupink', 'Сақтау орындығы'],
  ['Vannas istabas augstais skapis', 'Высокий шкаф для ванной', 'Tall bathroom cabinet', 'Hoher Badezimmerschrank', 'Висока шафа для ванної', 'Aukšta vonios spinta', 'Kõrge vannitoakapp', 'Биік ванна бөлмесі шкафы'],
  ['Vannas istabas skapis', 'Шкаф для ванной', 'Bathroom cabinet', 'Badezimmerschrank', 'Шафа для ванної', 'Vonios spinta', 'Vannitoakapp', 'Ванна бөлмесі шкафы'],
  ['Veļas mašīnas skapis', 'Шкаф для стиральной машины', 'Washing machine cabinet', 'Waschmaschinenschrank', 'Шафа для пральної машини', 'Skalbimo mašinos spinta', 'Pesumasinakapp', 'Кір жуғыш машина шкафы'],
  ['Veļas sienas skapis', 'Настенный шкаф для белья', 'Laundry wall cabinet', 'Wäsche-Wandschrank', 'Настінна шафа для білизни', 'Skalbinių sieninė spintelė', 'Pesuseinakapp', 'Кір қабырға шкафы'],
  ['Veļas skapis', 'Шкаф для белья', 'Linen cabinet', 'Wäscheschrank', 'Шафа для білизни', 'Skalbinių spinta', 'Pesukapp', 'Кір шкафы'],
  ['Vienvietīga gulta', 'Односпальная кровать', 'Single bed', 'Einzelbett', 'Односпальне ліжко', 'Vienvietė lova', 'Ühevoodi', 'Бір орындық төсек'],
  ['Virtuves komplekts', 'Кухонный гарнитур', 'Kitchen run', 'Küchenzeile', 'Кухонний гарнітур', 'Virtuvės komplektas', 'Köögikomplekt', 'Ас үй жиынтығы'],
  ['Virtuves pieliekamais', 'Кухонная кладовая', 'Kitchen larder', 'Küchenvorratsschrank', 'Кухонна комора', 'Virtuvės sandėliukas', 'Köögipanipaik', 'Ас үй қоймасы'],
  ['Virtuves pussala', 'Кухонный полуостров', 'Kitchen peninsula', 'Küchenhalbinsel', 'Кухонний півострів', 'Virtuvės pusiasalis', 'Köögipoolsaar', 'Ас үй түбегі'],
  ['Virtuves sala', 'Кухонный остров', 'Kitchen island', 'Kücheninsel', 'Кухонний острів', 'Virtuvės sala', 'Köögisaar', 'Ас үй аралы'],
  ['Vitrīna', 'Витрина', 'Display cabinet', 'Vitrine', 'Вітрина', 'Vitrina', 'Vitriin', 'Витрина'],
  ['Vīna plaukts', 'Полка для вина', 'Wine rack', 'Weinregal', 'Полиця для вина', 'Vyno lentyna', 'Veiniriiul', 'Шарап сөресі'],
  ['Vīna tornis', 'Винная башня', 'Wine tower', 'Weinturm', 'Винна вежа', 'Vyno bokštas', 'Veinitorn', 'Шарап мұнарасы'],
  ['Zemais biroja skapis', 'Низкий офисный шкаф', 'Low office cabinet', 'Niedriger Büroschrank', 'Низька офісна шафа', 'Žema biuro spinta', 'Madal kontorikapp', 'Аласа кеңсе шкафы'],
  ['Ēdamgalda sols', 'Скамья для обеденного стола', 'Dining bench', 'Essbank', 'Лава для обіднього столу', 'Valgomojo suolas', 'Söögipink', 'Ас үстелі орындығы'],
  ['Ēdamgalds', 'Обеденный стол', 'Dining table', 'Esstisch', 'Обідній стіл', 'Valgomasis stalas', 'Söögilaud', 'Ас үстелі'],
  ['Šķīvju plaukts', 'Полка для тарелок', 'Plate rack', 'Tellerregal', 'Полиця для тарілок', 'Lėkščių lentyna', 'Taldrikuriiul', 'Табақ сөресі'],
  // Sample-library models
  ['Iebūvējams skapis', 'Встроенный шкаф', 'Built-in wardrobe', 'Einbauschrank', 'Вбудована шафа', 'Įmontuota spinta', 'Sisse ehitatud kapp', 'Кіріктірілген шкаф'],
  ['Plauktu siena', 'Стеллажная стена', 'Shelving wall', 'Regalwand', 'Стелажна стіна', 'Lentynų siena', 'Riiulisein', 'Сөре қабырғасы'],
  ['Žurnālgaldiņš', 'Журнальный столик', 'Coffee table', 'Couchtisch', 'Журнальний столик', 'Žurnalinis staliukas', 'Ajakirjalaud', 'Журнал үстелі'],
  ['Kaste', 'Ящик', 'Box', 'Kiste', 'Ящик', 'Dėžė', 'Kast', 'Жәшік'],
  ['Galds', 'Стол', 'Table', 'Tisch', 'Стіл', 'Stalas', 'Laud', 'Үстел'],
]

/** The part after the dash: variant, door count, shelf count or finish. */
const TAIL_ROWS: Row[] = [
  ['2 atvilktnes', '2 ящика', '2 drawers', '2 Schubladen', '2 шухляди', '2 stalčiai', '2 sahtlit', '2 жәшік'],
  ['2 atvilktnes un durvis', '2 ящика и дверцы', '2 drawers and doors', '2 Schubladen und Türen', '2 шухляди та дверцята', '2 stalčiai ir durelės', '2 sahtlit ja uksed', '2 жәшік және есік'],
  ['2 durvis', '2 дверцы', '2 doors', '2 Türen', '2 дверцята', '2 durelės', '2 ust', '2 есік'],
  ['3 atvilktnes', '3 ящика', '3 drawers', '3 Schubladen', '3 шухляди', '3 stalčiai', '3 sahtlit', '3 жәшік'],
  ['3 atvilktnes, ozols', '3 ящика, дуб', '3 drawers, oak', '3 Schubladen, Eiche', '3 шухляди, дуб', '3 stalčiai, ąžuolas', '3 sahtlit, tamm', '3 жәшік, емен'],
  ['3 durvis', '3 дверцы', '3 doors', '3 Türen', '3 дверцята', '3 durelės', '3 ust', '3 есік'],
  ['4 atvilktnes', '4 ящика', '4 drawers', '4 Schubladen', '4 шухляди', '4 stalčiai', '4 sahtlit', '4 жәшік'],
  ['4 durvis', '4 дверцы', '4 doors', '4 Türen', '4 дверцята', '4 durelės', '4 ust', '4 есік'],
  ['4 plaukti', '4 полки', '4 shelves', '4 Regale', '4 полиці', '4 lentynos', '4 riiulit', '4 сөре'],
  ['5 plaukti', '5 полок', '5 shelves', '5 Regale', '5 полиць', '5 lentynos', '5 riiulit', '5 сөре'],
  ['8 plaukti', '8 полок', '8 shelves', '8 Regale', '8 полиць', '8 lentynos', '8 riiulit', '8 сөре'],
  ['HPL betons', 'HPL бетон', 'HPL concrete', 'HPL Beton', 'HPL бетон', 'HPL betonas', 'HPL betoon', 'HPL бетон'],
  ['aizmugures panelis', 'задняя панель', 'back panel', 'Rückwand', 'задня панель', 'galinė panelė', 'tagapaneel', 'артқы панель'],
  ['ar vāku', 'с крышкой', 'with lid', 'mit Deckel', 'з кришкою', 'su dangčiu', 'kaanega', 'қақпақпен'],
  ['atvilktne', 'ящик', 'drawer', 'Schublade', 'шухляда', 'stalčius', 'sahtel', 'жәшік'],
  ['atvilktne un durvis', 'ящик и дверцы', 'drawer and doors', 'Schublade und Türen', 'шухляда та дверцята', 'stalčius ir durelės', 'sahtel ja uks', 'жәшік және есік'],
  ['atvilktnes', 'ящики', 'drawers', 'Schubladen', 'шухляди', 'stalčiai', 'sahtlid', 'жәшіктер'],
  ['atvērts plaukts', 'открытая полка', 'open shelf', 'offenes Regal', 'відкрита полиця', 'atvira lentyna', 'avatud riiul', 'ашық сөре'],
  ['augsts', 'высокий', 'tall', 'hoch', 'високий', 'aukštas', 'kõrge', 'биік'],
  ['augstums 600', 'высота 600', 'height 600', 'Höhe 600', 'висота 600', 'aukštis 600', 'kõrgus 600', 'биіктігі 600'],
  ['augšējās durvis', 'верхние дверцы', 'top doors', 'obere Türen', 'верхні дверцята', 'viršutinės durelės', 'ülemised uksed', 'жоғарғы есіктер'],
  ['balts', 'белый', 'white', 'weiß', 'білий', 'baltas', 'valge', 'ақ'],
  ['bīdāmās durvis', 'раздвижные дверцы', 'sliding doors', 'Schiebetüren', 'розсувні дверцята', 'stumdomos durelės', 'lükanduksed', 'жылжымалы есіктер'],
  ['durvis', 'дверцы', 'doors', 'Türen', 'дверцята', 'durelės', 'uksed', 'есіктер'],
  ['fasāde', 'фасад', 'front', 'Front', 'фасад', 'fasadas', 'fassaad', 'фасад'],
  ['klasika', 'классика', 'classic', 'Klassik', 'класика', 'klasika', 'klassika', 'классика'],
  ['klasiska', 'классическая', 'classic', 'klassisch', 'класична', 'klasikinė', 'klassikaline', 'классикалық'],
  ['klasisks', 'классический', 'classic', 'klassisch', 'класичний', 'klasikinis', 'klassikaline', 'классикалық'],
  ['klasisks ozols', 'классический дуб', 'classic oak', 'klassische Eiche', 'класичний дуб', 'klasikinis ąžuolas', 'klassikaline tamm', 'классикалық емен'],
  ['ozols', 'дуб', 'oak', 'Eiche', 'дуб', 'ąžuolas', 'tamm', 'емен'],
  ['paceļamās durvis', 'подъёмные дверцы', 'lift-up doors', 'Klapptüren', 'підйомні дверцята', 'pakeliamos durelės', 'tõstetavad uksed', 'көтерілмелі есіктер'],
  ['paceļamās durvis 600', 'подъёмные дверцы 600', 'lift-up doors 600', 'Klapptüren 600', 'підйомні дверцята 600', 'pakeliamos durelės 600', 'tõstetavad uksed 600', 'көтерілмелі есіктер 600'],
  ['pelēks matēts', 'серый матовый', 'grey matt', 'grau matt', 'сірий матовий', 'pilkas matinis', 'hall matt', 'сұр мат'],
  ['priede', 'сосна', 'pine', 'Kiefer', 'сосна', 'pušis', 'mänd', 'қарағай'],
  ['priekšnamam', 'для прихожей', 'for the hallway', 'für den Flur', 'для передпокою', 'prieškambariui', 'esikusse', 'дәлізге арналған'],
  ['rokturi, balts', 'ручки, белый', 'handles, white', 'Griffe, weiß', 'ручки, білий', 'rankenos, baltas', 'käepidemed, valge', 'тұтқалар, ақ'],
  ['L profils, ozols', 'L-профиль, дуб', 'L profile, oak', 'L-Profil, Eiche', 'L-профіль, дуб', 'L profilis, ąžuolas', 'L-profiil, tamm', 'L профилі, емен'],
  ['slēptās vadotnes', 'скрытые направляющие', 'concealed runners', 'verdeckte Führungen', 'приховані напрямні', 'paslėpti bėgiai', 'peidetud siinid', 'жасырын бағыттағыштар'],
  ['stikla durvis', 'стеклянные дверцы', 'glass doors', 'Glastüren', 'скляні дверцята', 'stiklinės durelės', 'klaasuksed', 'шыны есіктер'],
  ['uz kājām, valrieksts', 'на ножках, орех', 'on legs, walnut', 'auf Füßen, Nussbaum', 'на ніжках, горіх', 'ant kojelių, riešutas', 'jalgadel, pähkel', 'аяқтарында, жаңғақ'],
  ['uz kājām, balts', 'на ножках, белый', 'on legs, white', 'auf Füßen, weiß', 'на ніжках, білий', 'ant kojelių, baltas', 'jalgadel, valge', 'аяқтарында, ақ'],
  ['uzliktnis', 'надставка', 'hutch', 'Aufsatz', 'надставка', 'antstatas', 'pealisehitis', 'үстеме'],
  ['vienas durvis', 'одна дверца', 'single door', 'eine Tür', 'одні дверцята', 'vienos durelės', 'üks uks', 'бір есік'],
  ['2 durvis, balts', '2 дверцы, белый', '2 doors, white', '2 Türen, weiß', '2 дверцята, білий', '2 durelės, baltas', '2 ust, valge', '2 есік, ақ'],
  ['2 durvis, ozols', '2 дверцы, дуб', '2 doors, oak', '2 Türen, Eiche', '2 дверцята, дуб', '2 durelės, ąžuolas', '2 ust, tamm', '2 есік, емен'],
  ['5 plaukti, balts', '5 полок, белый', '5 shelves, white', '5 Regale, weiß', '5 полиць, білий', '5 lentynos, baltas', '5 riiulit, valge', '5 сөре, ақ'],
  ['4 atvilktnes, balts', '4 ящика, белый', '4 drawers, white', '4 Schubladen, weiß', '4 шухляди, білий', '4 stalčiai, baltas', '4 sahtlit, valge', '4 жәшік, ақ'],
  ['2 atvilktnes, balts', '2 ящика, белый', '2 drawers, white', '2 Schubladen, weiß', '2 шухляди, білий', '2 stalčiai, baltas', '2 sahtlit, valge', '2 жәшік, ақ'],
  ['atvilktne, ozols', 'ящик, дуб', 'drawer, oak', 'Schublade, Eiche', 'шухляда, дуб', 'stalčius, ąžuolas', 'sahtel, tamm', 'жәшік, емен'],
  ['atvilktnes, balts', 'ящики, белый', 'drawers, white', 'Schubladen, weiß', 'шухляди, білий', 'stalčiai, baltas', 'sahtlid, valge', 'жәшіктер, ақ'],
]

const BASES = toMap(BASE_ROWS)
const TAILS = toMap(TAIL_ROWS)

/** "on legs" / "wall-mounted", appended after the size. */
const LEGS: Record<CatalogLanguage, string> = {
  lv: 'uz kājām', ru: 'на ножках', en: 'on legs', de: 'auf Füßen',
  uk: 'на ніжках', lt: 'ant kojelių', et: 'jalgadel', kk: 'аяқтарында',
}
const WALL: Record<CatalogLanguage, string> = {
  lv: 'pie sienas', ru: 'настенный', en: 'wall-mounted', de: 'wandhängend',
  uk: 'настінний', lt: 'prie sienos', et: 'seinale', kk: 'қабырғаға',
}

export function catalogLanguage(code: string | undefined): CatalogLanguage {
  const short = (code ?? 'lv').toLowerCase().split('-')[0]
  return (LANGUAGES as string[]).includes(short) ? short as CatalogLanguage : 'en'
}

/** The translated base noun and tail tables, exposed for the coverage test. */
export const CATALOG_NAME_TABLES = { bases: BASES, tails: TAILS, legs: LEGS, wall: WALL }

/**
 * Localise one catalogue (or starter-sample) name. The Latvian name is the
 * source: base + size, two modifiers, and the variants after the dash.
 */
export function localizeCatalogName(name: string, code: string | undefined): string {
  const language = catalogLanguage(code)
  if (language === 'lv') return name
  const [head, ...tails] = name.split(' — ')
  let work = head
  const modifiers: Array<'legs' | 'wall'> = []
  if (work.includes(' uz kājām')) { work = work.replace(' uz kājām', ''); modifiers.push('legs') }
  if (work.includes(' pie sienas')) { work = work.replace(' pie sienas', ''); modifiers.push('wall') }
  const match = work.match(/^(.*?)\s(\d+)$/)
  const noun = match ? match[1] : work
  const size = match ? match[2] : ''
  let out = BASES[noun]?.[language] ?? noun
  if (size) out = `${out} ${size}`
  for (const modifier of modifiers) out = `${out} ${modifier === 'legs' ? LEGS[language] : WALL[language]}`
  const tail = tails.map((part) => TAILS[part]?.[language] ?? part).join(' — ')
  return tail ? `${out} — ${tail}` : out
}

/** A starter-sample name is composed the same way as a catalogue name. */
export const localizeSampleName = localizeCatalogName
