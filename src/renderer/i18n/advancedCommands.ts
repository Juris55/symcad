import type { SupportedLanguage } from './resources'
import type { CommandDict } from './commands'

/** Ribbon labels for the extended-tools group, merged into the `app` namespace. */
const en: CommandDict = {
  exportStep: 'Export STEP', exportIges: 'Export IGES', exportUrdf: 'Export URDF', bodyInspect: 'Inspect body', technicalDrawing: 'Technical drawing',
  feaAnalysis: 'FEA analysis', simulation: 'Simulation', standardParts: 'Standard parts', fitsTolerances: 'Fits and tolerances',
  scripting: 'Scripting', advancedTools: 'Advanced tools', advancedGroup: 'Advanced',
  manufacturing: 'Manufacturing', manufacturingGroup: 'Manufacturing',
  manufacturingProject: 'Furniture project', manufacturingLabels: 'Part labels', manufacturingLaser: 'Laser',
}

const lv: CommandDict = {
  exportStep: 'Eksportēt STEP', exportIges: 'Eksportēt IGES', exportUrdf: 'Eksportēt URDF', bodyInspect: 'Pārbaudīt ķermeni', technicalDrawing: 'Tehniskais rasējums',
  feaAnalysis: 'FEI analīze', simulation: 'Simulācija', standardParts: 'Standarta detaļas', fitsTolerances: 'Pielaides un tolerances',
  scripting: 'Skripti', advancedTools: 'Paplašinātie rīki', advancedGroup: 'Paplašinātie',
  manufacturing: 'Ražošana', manufacturingGroup: 'Ražošana',
  manufacturingProject: 'Mēbeļu projekts', manufacturingLabels: 'Detaļu uzlīmes', manufacturingLaser: 'Lāzers',
}

const ru: CommandDict = {
  exportStep: 'Экспорт STEP', exportIges: 'Экспорт IGES', exportUrdf: 'Экспорт URDF', bodyInspect: 'Проверить тело', technicalDrawing: 'Технический чертёж',
  feaAnalysis: 'Анализ МКЭ', simulation: 'Симуляция', standardParts: 'Стандартные детали', fitsTolerances: 'Посадки и допуски',
  scripting: 'Скрипты', advancedTools: 'Расширенные инструменты', advancedGroup: 'Расширенные',
  manufacturing: 'Производство', manufacturingGroup: 'Производство',
  manufacturingProject: 'Мебельный проект', manufacturingLabels: 'Этикетки деталей', manufacturingLaser: 'Лазер',
}

const de: CommandDict = {
  exportStep: 'STEP exportieren', exportIges: 'IGES exportieren', exportUrdf: 'URDF exportieren', bodyInspect: 'Körper prüfen', technicalDrawing: 'Technische Zeichnung',
  feaAnalysis: 'FEA-Analyse', simulation: 'Simulation', standardParts: 'Normteile', fitsTolerances: 'Passungen und Toleranzen',
  scripting: 'Skripte', advancedTools: 'Erweiterte Werkzeuge', advancedGroup: 'Erweitert',
  manufacturing: 'Fertigung', manufacturingGroup: 'Fertigung',
  manufacturingProject: 'Möbelprojekt', manufacturingLabels: 'Teileetiketten', manufacturingLaser: 'Laserbearbeitung',
}

const uk: CommandDict = {
  exportStep: 'Експорт STEP', exportIges: 'Експорт IGES', exportUrdf: 'Експорт URDF', bodyInspect: 'Перевірити тіло', technicalDrawing: 'Технічне креслення',
  feaAnalysis: 'Аналіз МСЕ', simulation: 'Симуляція', standardParts: 'Стандартні деталі', fitsTolerances: 'Посадки й допуски',
  scripting: 'Скрипти', advancedTools: 'Розширені інструменти', advancedGroup: 'Розширені',
  manufacturing: 'Виробництво', manufacturingGroup: 'Виробництво',
  manufacturingProject: 'Меблевий проєкт', manufacturingLabels: 'Етикетки деталей', manufacturingLaser: 'Лазер',
}

const lt: CommandDict = {
  exportStep: 'Eksportuoti STEP', exportIges: 'Eksportuoti IGES', exportUrdf: 'Eksportuoti URDF', bodyInspect: 'Tikrinti kūną', technicalDrawing: 'Techninis brėžinys',
  feaAnalysis: 'BAE analizė', simulation: 'Simuliacija', standardParts: 'Standartinės dalys', fitsTolerances: 'Sutapimai ir nuokrypiai',
  scripting: 'Skriptai', advancedTools: 'Išplėstiniai įrankiai', advancedGroup: 'Išplėstiniai',
  manufacturing: 'Gamyba', manufacturingGroup: 'Gamyba',
  manufacturingProject: 'Baldų projektas', manufacturingLabels: 'Detalių etiketės', manufacturingLaser: 'Lazeris',
}

const et: CommandDict = {
  exportStep: 'Ekspordi STEP', exportIges: 'Ekspordi IGES', exportUrdf: 'Ekspordi URDF', bodyInspect: 'Kontrolli keha', technicalDrawing: 'Tehniline joonis',
  feaAnalysis: 'Lõplike elementide analüüs', simulation: 'Simulatsioon', standardParts: 'Standardosad', fitsTolerances: 'Istude tolerantsid',
  scripting: 'Skriptid', advancedTools: 'Laiendatud tööriistad', advancedGroup: 'Laiendatud',
  manufacturing: 'Tootmine', manufacturingGroup: 'Tootmine',
  manufacturingProject: 'Mööbliprojekt', manufacturingLabels: 'Detailisildid', manufacturingLaser: 'Lasertöötlus',
}

const kk: CommandDict = {
  exportStep: 'STEP экспорттау', exportIges: 'IGES экспорттау', exportUrdf: 'URDF экспорттау', bodyInspect: 'Денені тексеру', technicalDrawing: 'Техникалық сызба',
  feaAnalysis: 'Шекті элементтер талдауы', simulation: 'Модельдеу', standardParts: 'Стандартты бөлшектер', fitsTolerances: 'Қондырмалар мен рұқсаттар',
  scripting: 'Скрипттер', advancedTools: 'Кеңейтілген құралдар', advancedGroup: 'Кеңейтілген',
  manufacturing: 'Өндіріс', manufacturingGroup: 'Өндіріс',
  manufacturingProject: 'Жиһаз жобасы', manufacturingLabels: 'Бөлшек затбелгілері', manufacturingLaser: 'Лазер',
}

export const advancedCommandResources: Record<SupportedLanguage, CommandDict> = { lv, ru, en, de, uk, lt, et, kk }
