import type { SupportedLanguage } from './resources'

/**
 * Import, export, file and analysis error messages. All eight languages.
 *
 * Modules throw FileError with a key. Its message stays in English so logs and
 * tests read the same in every language. The interface shows the translated
 * text through fileErrorMessage(error, t).
 */
type Dict = Record<string, string>

const dictionaries: Record<string, Dict> = {}
const define = (code: string, dict: Dict) => { dictionaries[code] = dict }

define('lv', {
  file_err_unsupported_type: 'Neatbalstīts faila tips: {{name}}',
  file_err_only_formats: 'Var importēt tikai STL, OBJ, PLY, GLB, glTF un 3MF failus.',
  file_err_stl_no_triangles: 'STL fails nesatur trīsstūrus.',
  file_err_obj_no_triangles: 'OBJ fails nesatur trīsstūrus.',
  file_err_gltf_no_triangles: 'glTF fails nesatur trīsstūrus.',
  file_err_3mf_no_triangles: '3MF fails nesatur trīsstūrus.',
  file_err_nothing_to_export: 'Nav ko eksportēt.',
  file_err_glb_no_data: 'GLB eksports nesatur bināros datus',
  file_err_no_solid_to_export: 'Nav cieta ķermeņa, ko eksportēt.',
  file_err_step_no_data: 'STEP failā nav sadaļas DATA.',
  file_err_step_no_geometry: 'STEP failā nav lasāmas plakņu vai šķautņu B-Rep ģeometrijas.',
  file_err_iges_empty: 'IGES fails ir tukšs vai nav IGES fails.',
  file_err_iges_no_params: 'IGES failā nav parametru datu.',
  file_err_iges_no_paths: 'IGES failā nav lineāru ceļu, ko pārvērst virsmās.',
  file_err_empty_geometry: 'tukša ģeometrija',
  file_err_empty_assembly: 'tukša montāža',
  file_err_unsupported_sketch: 'neatbalstīts skices fails',
  file_err_ply_incomplete: 'PLY galvene ir nepilnīga.',
  file_err_ply_big_endian: 'Lielo baitu (big-endian) PLY faili netiek atbalstīti.',
  file_err_ply_no_vertices: 'PLY failā nav virsotņu.',
  fea_err_no_geometry: 'Izvēlētajam ķermenim nav ģeometrijas.',
  fea_err_no_triangles: 'Izvēlētajā ķermenī nav trīsstūru.',
  fea_err_invalid_input: 'Nepareizi ievaddati FEA kodolam',
  fea_err_rejected: 'FEA kodols noraidīja ievaddatus (kods {{code}})',
  fea_err_voxelise: 'FEA kodols nevarēja sadalīt tīklu šūnās (kods {{code}})',
})

define('en', {
  file_err_unsupported_type: 'Unsupported file type: {{name}}',
  file_err_only_formats: 'Only STL, OBJ, PLY, GLB, glTF and 3MF files can be imported.',
  file_err_stl_no_triangles: 'The STL file contains no triangles.',
  file_err_obj_no_triangles: 'The OBJ file contains no triangles.',
  file_err_gltf_no_triangles: 'The glTF file contains no triangles.',
  file_err_3mf_no_triangles: 'The 3MF file contains no triangles.',
  file_err_nothing_to_export: 'There is nothing to export.',
  file_err_glb_no_data: 'GLB export produced no binary data',
  file_err_no_solid_to_export: 'There is no solid geometry to export.',
  file_err_step_no_data: 'The STEP file has no DATA section.',
  file_err_step_no_geometry: 'The STEP file contains no readable planar or faceted B-Rep geometry.',
  file_err_iges_empty: 'The IGES file is empty or not an IGES file.',
  file_err_iges_no_params: 'The IGES file has no parameter data.',
  file_err_iges_no_paths: 'The IGES file contains no linear paths that can be rebuilt into faces.',
  file_err_empty_geometry: 'empty geometry',
  file_err_empty_assembly: 'empty assembly',
  file_err_unsupported_sketch: 'unsupported sketch file',
  file_err_ply_incomplete: 'The PLY header is incomplete.',
  file_err_ply_big_endian: 'Big-endian PLY files are not supported.',
  file_err_ply_no_vertices: 'The PLY file contains no vertices.',
  fea_err_no_geometry: 'The selected body has no geometry.',
  fea_err_no_triangles: 'The selected body has no triangles.',
  fea_err_invalid_input: 'Invalid FEA kernel input',
  fea_err_rejected: 'FEA kernel rejected its input (code {{code}})',
  fea_err_voxelise: 'FEA kernel could not voxelise the mesh (code {{code}})',
})

define('ru', {
  file_err_unsupported_type: 'Неподдерживаемый тип файла: {{name}}',
  file_err_only_formats: 'Можно импортировать только файлы STL, OBJ, PLY, GLB, glTF и 3MF.',
  file_err_stl_no_triangles: 'Файл STL не содержит треугольников.',
  file_err_obj_no_triangles: 'Файл OBJ не содержит треугольников.',
  file_err_gltf_no_triangles: 'Файл glTF не содержит треугольников.',
  file_err_3mf_no_triangles: 'Файл 3MF не содержит треугольников.',
  file_err_nothing_to_export: 'Нечего экспортировать.',
  file_err_glb_no_data: 'Экспорт GLB не содержит двоичных данных',
  file_err_no_solid_to_export: 'Нет твёрдой геометрии для экспорта.',
  file_err_step_no_data: 'В файле STEP нет раздела DATA.',
  file_err_step_no_geometry: 'Файл STEP не содержит читаемой плоской или граневой геометрии B-Rep.',
  file_err_iges_empty: 'Файл IGES пуст или не является файлом IGES.',
  file_err_iges_no_params: 'В файле IGES нет данных параметров.',
  file_err_iges_no_paths: 'Файл IGES не содержит линейных путей, из которых можно построить грани.',
  file_err_empty_geometry: 'пустая геометрия',
  file_err_empty_assembly: 'пустая сборка',
  file_err_unsupported_sketch: 'неподдерживаемый файл эскиза',
  file_err_ply_incomplete: 'Заголовок PLY неполный.',
  file_err_ply_big_endian: 'Файлы PLY с прямым порядком байтов (big-endian) не поддерживаются.',
  file_err_ply_no_vertices: 'Файл PLY не содержит вершин.',
  fea_err_no_geometry: 'У выбранного тела нет геометрии.',
  fea_err_no_triangles: 'В выбранном теле нет треугольников.',
  fea_err_invalid_input: 'Неверные входные данные ядра FEA',
  fea_err_rejected: 'Ядро FEA отклонило входные данные (код {{code}})',
  fea_err_voxelise: 'Ядро FEA не смогло разбить сетку на ячейки (код {{code}})',
})

define('de', {
  file_err_unsupported_type: 'Nicht unterstützter Dateityp: {{name}}',
  file_err_only_formats: 'Nur STL-, OBJ-, PLY-, GLB-, glTF- und 3MF-Dateien können importiert werden.',
  file_err_stl_no_triangles: 'Die STL-Datei enthält keine Dreiecke.',
  file_err_obj_no_triangles: 'Die OBJ-Datei enthält keine Dreiecke.',
  file_err_gltf_no_triangles: 'Die glTF-Datei enthält keine Dreiecke.',
  file_err_3mf_no_triangles: 'Die 3MF-Datei enthält keine Dreiecke.',
  file_err_nothing_to_export: 'Es gibt nichts zu exportieren.',
  file_err_glb_no_data: 'Der GLB-Export enthielt keine Binärdaten',
  file_err_no_solid_to_export: 'Es gibt keine Festkörpergeometrie zu exportieren.',
  file_err_step_no_data: 'Die STEP-Datei hat keinen DATA-Abschnitt.',
  file_err_step_no_geometry: 'Die STEP-Datei enthält keine lesbare planare oder facettierte B-Rep-Geometrie.',
  file_err_iges_empty: 'Die IGES-Datei ist leer oder keine IGES-Datei.',
  file_err_iges_no_params: 'Die IGES-Datei enthält keine Parameterdaten.',
  file_err_iges_no_paths: 'Die IGES-Datei enthält keine linearen Pfade, die zu Flächen umgebaut werden können.',
  file_err_empty_geometry: 'leere Geometrie',
  file_err_empty_assembly: 'leere Baugruppe',
  file_err_unsupported_sketch: 'nicht unterstützte Skizzendatei',
  file_err_ply_incomplete: 'Der PLY-Header ist unvollständig.',
  file_err_ply_big_endian: 'PLY-Dateien mit Big-Endian-Byte-Reihenfolge werden nicht unterstützt.',
  file_err_ply_no_vertices: 'Die PLY-Datei enthält keine Eckpunkte.',
  fea_err_no_geometry: 'Der gewählte Körper hat keine Geometrie.',
  fea_err_no_triangles: 'Der gewählte Körper enthält keine Dreiecke.',
  fea_err_invalid_input: 'Ungültige Eingabe für den FEA-Kern',
  fea_err_rejected: 'Der FEA-Kern hat die Eingabe abgelehnt (Code {{code}})',
  fea_err_voxelise: 'Der FEA-Kern konnte das Netz nicht in Zellen zerlegen (Code {{code}})',
})

define('uk', {
  file_err_unsupported_type: 'Непідтримуваний тип файлу: {{name}}',
  file_err_only_formats: 'Можна імпортувати лише файли STL, OBJ, PLY, GLB, glTF і 3MF.',
  file_err_stl_no_triangles: 'Файл STL не містить трикутників.',
  file_err_obj_no_triangles: 'Файл OBJ не містить трикутників.',
  file_err_gltf_no_triangles: 'Файл glTF не містить трикутників.',
  file_err_3mf_no_triangles: 'Файл 3MF не містить трикутників.',
  file_err_nothing_to_export: 'Немає що експортувати.',
  file_err_glb_no_data: 'Експорт GLB не містить двійкових даних',
  file_err_no_solid_to_export: 'Немає суцільної геометрії для експорту.',
  file_err_step_no_data: 'У файлі STEP немає розділу DATA.',
  file_err_step_no_geometry: 'Файл STEP не містить читабельної плоскої або гранної геометрії B-Rep.',
  file_err_iges_empty: 'Файл IGES порожній або не є файлом IGES.',
  file_err_iges_no_params: 'У файлі IGES немає даних параметрів.',
  file_err_iges_no_paths: 'Файл IGES не містить лінійних шляхів, які можна відтворити як грані.',
  file_err_empty_geometry: 'порожня геометрія',
  file_err_empty_assembly: 'порожня збірка',
  file_err_unsupported_sketch: 'непідтримуваний файл ескізу',
  file_err_ply_incomplete: 'Заголовок PLY неповний.',
  file_err_ply_big_endian: 'Файли PLY з прямим порядком байтів (big-endian) не підтримуються.',
  file_err_ply_no_vertices: 'Файл PLY не містить вершин.',
  fea_err_no_geometry: 'У вибраного тіла немає геометрії.',
  fea_err_no_triangles: 'У вибраному тілі немає трикутників.',
  fea_err_invalid_input: 'Неправильні вхідні дані ядра FEA',
  fea_err_rejected: 'Ядро FEA відхилило вхідні дані (код {{code}})',
  fea_err_voxelise: 'Ядро FEA не змогло розбити сітку на комірки (код {{code}})',
})

define('lt', {
  file_err_unsupported_type: 'Nepalaikomas failo tipas: {{name}}',
  file_err_only_formats: 'Galima importuoti tik STL, OBJ, PLY, GLB, glTF ir 3MF failus.',
  file_err_stl_no_triangles: 'STL faile nėra trikampių.',
  file_err_obj_no_triangles: 'OBJ faile nėra trikampių.',
  file_err_gltf_no_triangles: 'glTF faile nėra trikampių.',
  file_err_3mf_no_triangles: '3MF faile nėra trikampių.',
  file_err_nothing_to_export: 'Nėra ko eksportuoti.',
  file_err_glb_no_data: 'GLB eksporte nėra dvejetainių duomenų',
  file_err_no_solid_to_export: 'Nėra kietosios geometrijos, kurią būtų galima eksportuoti.',
  file_err_step_no_data: 'STEP faile nėra DATA skyriaus.',
  file_err_step_no_geometry: 'STEP faile nėra skaitomos plokštinės ar briauninės B-Rep geometrijos.',
  file_err_iges_empty: 'IGES failas tuščias arba ne IGES failas.',
  file_err_iges_no_params: 'IGES faile nėra parametrų duomenų.',
  file_err_iges_no_paths: 'IGES faile nėra tiesinių kelių, kuriuos būtų galima paversti paviršiais.',
  file_err_empty_geometry: 'tuščia geometrija',
  file_err_empty_assembly: 'tuščia sąranka',
  file_err_unsupported_sketch: 'nepalaikomas eskizo failas',
  file_err_ply_incomplete: 'PLY antraštė nepilna.',
  file_err_ply_big_endian: 'Didėjančios baitų tvarkos (big-endian) PLY failai nepalaikomi.',
  file_err_ply_no_vertices: 'PLY faile nėra viršūnių.',
  fea_err_no_geometry: 'Pasirinktas kūnas neturi geometrijos.',
  fea_err_no_triangles: 'Pasirinktame kūne nėra trikampių.',
  fea_err_invalid_input: 'Neteisingi FEA branduolio įvesties duomenys',
  fea_err_rejected: 'FEA branduolys atmetė įvesties duomenis (kodas {{code}})',
  fea_err_voxelise: 'FEA branduolys negalėjo suskaidyti tinklelio į ląsteles (kodas {{code}})',
})

define('et', {
  file_err_unsupported_type: 'Toetamata failitüüp: {{name}}',
  file_err_only_formats: 'Importida saab ainult STL, OBJ, PLY, GLB, glTF ja 3MF faile.',
  file_err_stl_no_triangles: 'STL-failis ei sisalda kolmnurki.',
  file_err_obj_no_triangles: 'OBJ-failis ei sisalda kolmnurki.',
  file_err_gltf_no_triangles: 'glTF-failis ei sisalda kolmnurki.',
  file_err_3mf_no_triangles: '3MF-failis ei sisalda kolmnurki.',
  file_err_nothing_to_export: 'Pole midagi eksportida.',
  file_err_glb_no_data: 'GLB-eksport ei sisaldanud binaarandmeid',
  file_err_no_solid_to_export: 'Pole tahket geomeetriat, mida eksportida.',
  file_err_step_no_data: 'STEP-failil puudub DATA-jaotis.',
  file_err_step_no_geometry: 'STEP-fail ei sisalda loetavat tasapinnalist või tahulist B-Rep geomeetriat.',
  file_err_iges_empty: 'IGES-fail on tühi või ei ole IGES-fail.',
  file_err_iges_no_params: 'IGES-failis puuduvad parameetriandmed.',
  file_err_iges_no_paths: 'IGES-fail ei sisalda lineaarseid teid, mida saaks tahkudeks taastada.',
  file_err_empty_geometry: 'tühi geomeetria',
  file_err_empty_assembly: 'tühi koost',
  file_err_unsupported_sketch: 'toetamata visandifail',
  file_err_ply_incomplete: 'PLY-päis on puudulik.',
  file_err_ply_big_endian: 'Suure baitijärjestusega (big-endian) PLY-failid ei ole toetatud.',
  file_err_ply_no_vertices: 'PLY-failis ei ole tippe.',
  fea_err_no_geometry: 'Valitud kehal ei ole geomeetriat.',
  fea_err_no_triangles: 'Valitud kehas ei ole kolmnurki.',
  fea_err_invalid_input: 'Vigased FEA-tuuma sisendandmed',
  fea_err_rejected: 'FEA-tuum lükkas sisendi tagasi (kood {{code}})',
  fea_err_voxelise: 'FEA-tuum ei suutnud võrku lahtriteks jaotada (kood {{code}})',
})

define('kk', {
  file_err_unsupported_type: 'Қолдау көрсетілмейтін файл түрі: {{name}}',
  file_err_only_formats: 'STL, OBJ, PLY, GLB, glTF және 3MF файлдарын ғана импорттауға болады.',
  file_err_stl_no_triangles: 'STL файлында үшбұрыштар жоқ.',
  file_err_obj_no_triangles: 'OBJ файлында үшбұрыштар жоқ.',
  file_err_gltf_no_triangles: 'glTF файлында үшбұрыштар жоқ.',
  file_err_3mf_no_triangles: '3MF файлында үшбұрыштар жоқ.',
  file_err_nothing_to_export: 'Экспорттайтын нәрсе жоқ.',
  file_err_glb_no_data: 'GLB экспортында екілік деректер жоқ',
  file_err_no_solid_to_export: 'Экспорттайтын қатты геометрия жоқ.',
  file_err_step_no_data: 'STEP файлында DATA бөлімі жоқ.',
  file_err_step_no_geometry: 'STEP файлында оқылатын жазық немесе қырлы B-Rep геометриясы жоқ.',
  file_err_iges_empty: 'IGES файлы бос немесе IGES файлы емес.',
  file_err_iges_no_params: 'IGES файлында параметр деректері жоқ.',
  file_err_iges_no_paths: 'IGES файлында беттерге қайта құруға болатын сызықтық жолдар жоқ.',
  file_err_empty_geometry: 'бос геометрия',
  file_err_empty_assembly: 'бос құрастырма',
  file_err_unsupported_sketch: 'қолдау көрсетілмейтін эскиз файлы',
  file_err_ply_incomplete: 'PLY тақырыбы толық емес.',
  file_err_ply_big_endian: 'Үлкен байт ретті (big-endian) PLY файлдары қолдау көрсетілмейді.',
  file_err_ply_no_vertices: 'PLY файлында шыңдар жоқ.',
  fea_err_no_geometry: 'Таңдалған дененің геометриясы жоқ.',
  fea_err_no_triangles: 'Таңдалған денеде үшбұрыштар жоқ.',
  fea_err_invalid_input: 'FEA ядросының кіріс деректері қате',
  fea_err_rejected: 'FEA ядросы кіріс деректерін қабылдамады (коды {{code}})',
  fea_err_voxelise: 'FEA ядросы торды ұяшықтарға бөле алмады (коды {{code}})',
})

export const fileErrorResources = dictionaries as Record<SupportedLanguage, Dict>

const fill = (template: string, params?: Record<string, string | number>): string => {
  let text = template
  if (params) for (const [name, value] of Object.entries(params)) text = text.replace(`{{${name}}}`, String(value))
  return text
}

/** An error with a translation key. The English message stays on `message`. */
export class FileError extends Error {
  constructor(public readonly key: string, public readonly params?: Record<string, string | number>) {
    const template = dictionaries.en[key] ?? key
    super(fill(template, params))
    this.name = 'FileError'
  }
}

/** Make an error that the interface can show in the current language. */
export function fileError(key: string, params?: Record<string, string | number>): FileError {
  return new FileError(key, params)
}

/** Text for a caught error: translated for FileError, raw message otherwise. */
export function fileErrorMessage(error: unknown, translate: (key: string, options?: { defaultValue?: string }) => string): string {
  if (error instanceof FileError) {
    const values = Object.fromEntries(Object.entries(error.params ?? {}).map(([name, value]) => [name, String(value)]))
    return translate(`ui.${error.key}`, { ...values, defaultValue: error.message })
  }
  return error instanceof Error ? error.message : String(error)
}
