import type { SupportedLanguage } from './resources'
import type { CommandDict } from './commands'

/** Ribbon labels for the extended-tools group, merged into the `app` namespace. */
const en: CommandDict = {
  exportStep: 'Export STEP', exportIges: 'Export IGES', technicalDrawing: 'Technical drawing',
  feaAnalysis: 'FEA analysis', standardParts: 'Standard parts', fitsTolerances: 'Fits and tolerances',
  scripting: 'Scripting', advancedTools: 'Advanced tools', advancedGroup: 'Advanced',
  manufacturing: 'Manufacturing', manufacturingGroup: 'Manufacturing',
}

const lv: CommandDict = {
  exportStep: 'Eksportēt STEP', exportIges: 'Eksportēt IGES', technicalDrawing: 'Tehniskais rasējums',
  feaAnalysis: 'FEI analīze', standardParts: 'Standarta detaļas', fitsTolerances: 'Pielaides un tolerances',
  scripting: 'Skripti', advancedTools: 'Paplašinātie rīki', advancedGroup: 'Paplašinātie',
  manufacturing: 'Ražošana', manufacturingGroup: 'Ražošana',
}

const ru: CommandDict = {
  exportStep: 'Экспорт STEP', exportIges: 'Экспорт IGES', technicalDrawing: 'Технический чертёж',
  feaAnalysis: 'Анализ МКЭ', standardParts: 'Стандартные детали', fitsTolerances: 'Посадки и допуски',
  scripting: 'Скрипты', advancedTools: 'Расширенные инструменты', advancedGroup: 'Расширенные',
  manufacturing: 'Производство', manufacturingGroup: 'Производство',
}

const de: CommandDict = {
  exportStep: 'STEP exportieren', exportIges: 'IGES exportieren', technicalDrawing: 'Technische Zeichnung',
  feaAnalysis: 'FEA-Analyse', standardParts: 'Normteile', fitsTolerances: 'Passungen und Toleranzen',
  scripting: 'Skripte', advancedTools: 'Erweiterte Werkzeuge', advancedGroup: 'Erweitert',
  manufacturing: 'Fertigung', manufacturingGroup: 'Fertigung',
}

const uk: CommandDict = {
  exportStep: 'Експорт STEP', exportIges: 'Експорт IGES', technicalDrawing: 'Технічне креслення',
  feaAnalysis: 'Аналіз МСЕ', standardParts: 'Стандартні деталі', fitsTolerances: 'Посадки й допуски',
  scripting: 'Скрипти', advancedTools: 'Розширені інструменти', advancedGroup: 'Розширені',
  manufacturing: 'Виробництво', manufacturingGroup: 'Виробництво',
}

const lt: CommandDict = {
  exportStep: 'Eksportuoti STEP', exportIges: 'Eksportuoti IGES', technicalDrawing: 'Techninis brėžinys',
  feaAnalysis: 'BAE analizė', standardParts: 'Standartinės dalys', fitsTolerances: 'Sutapimai ir nuokrypiai',
  scripting: 'Skriptai', advancedTools: 'Išplėstiniai įrankiai', advancedGroup: 'Išplėstiniai',
  manufacturing: 'Gamyba', manufacturingGroup: 'Gamyba',
}

const et: CommandDict = {
  exportStep: 'Ekspordi STEP', exportIges: 'Ekspordi IGES', technicalDrawing: 'Tehniline joonis',
  feaAnalysis: 'Lõplike elementide analüüs', standardParts: 'Standardosad', fitsTolerances: 'Istude tolerantsid',
  scripting: 'Skriptid', advancedTools: 'Laiendatud tööriistad', advancedGroup: 'Laiendatud',
  manufacturing: 'Tootmine', manufacturingGroup: 'Tootmine',
}

const kk: CommandDict = {
  exportStep: 'STEP экспорттау', exportIges: 'IGES экспорттау', technicalDrawing: 'Техникалық сызба',
  feaAnalysis: 'Шекті элементтер талдауы', standardParts: 'Стандартты бөлшектер', fitsTolerances: 'Қондырмалар мен рұқсаттар',
  scripting: 'Скрипттер', advancedTools: 'Кеңейтілген құралдар', advancedGroup: 'Кеңейтілген',
  manufacturing: 'Өндіріс', manufacturingGroup: 'Өндіріс',
}

export const advancedCommandResources: Record<SupportedLanguage, CommandDict> = { lv, ru, en, de, uk, lt, et, kk }
