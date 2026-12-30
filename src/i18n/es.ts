import type { PaletteId } from '../domain/categories.ts';
import type { Source } from '../domain/categorize.ts';
import type { ParseFailure } from '../domain/tagsFile.ts';

const MALFORMED_LINK =
  'Ese enlace no parece de Tricount. Pega el enlace completo (https://tricount.com/t…) o solo el código que empieza por «t».';

const messages: Record<string, string> = {
  MALFORMED_INPUT: MALFORMED_LINK,
  INVALID_TOKEN: MALFORMED_LINK,
  TOKEN_NOT_ALLOWED:
    'Este Tricount no está autorizado. Añade su código a TRICOUNT_ALLOWED_TOKENS en Vercel y vuelve a desplegar.',
  PROXY_NOT_CONFIGURED:
    'El servidor no está configurado: faltan variables TRICOUNT_* en Vercel. Añádelas y vuelve a desplegar.',
  TRICOUNT_NOT_FOUND: 'Tricount no encuentra este tricount. Comprueba el enlace.',
  UPSTREAM_CLIENT_OUTDATED:
    'Tricount ha rechazado la versión de la app. Hay que actualizar TRICOUNT_USER_AGENT en Vercel y volver a desplegar.',
  UPSTREAM_RATE_LIMITED:
    'Tricount está limitando las peticiones. Espera unos minutos antes de volver a pulsar Actualizar.',
  UPSTREAM_AUTH:
    'Tricount ha rechazado las credenciales del servidor. Hay que registrar una instalación nueva (npm run register) y actualizar las variables en Vercel.',
  UPSTREAM_UNAVAILABLE: 'Tricount no responde ahora mismo. Inténtalo de nuevo en un rato.',
  NETWORK_ERROR: 'Sin conexión con el servidor. Comprueba tu conexión e inténtalo de nuevo.',
  INVALID_RESPONSE:
    'El servidor ha devuelto datos inesperados. Inténtalo de nuevo; si sigue pasando, revisa el despliegue.',
};

// '3 reglas, 1 excepción, 1 categoría' with the singulars, shared by the import confirmation and the
// result line.
function tagCounts(rules: number, exceptions: number, categories: number): string {
  return [
    rules === 1 ? '1 regla' : `${rules} reglas`,
    exceptions === 1 ? '1 excepción' : `${exceptions} excepciones`,
    categories === 1 ? '1 categoría' : `${categories} categorías`,
  ].join(', ');
}

export function errorMessage(code: string): string {
  // `code` comes from the response body, so it must not reach inherited keys such as `constructor`.
  return Object.hasOwn(messages, code) ? messages[code] : 'Ha ocurrido un error inesperado.';
}

export const es = {
  appName: 'Expenses Bridge',
  tagline: 'Pega el enlace de vuestro Tricount y mira los gastos al día.',
  pasteLabel: 'Pega el enlace de tu Tricount',
  load: 'Cargar',
  loading: 'Cargando…',
  entries: (n: number) => (n === 1 ? '1 movimiento' : `${n} movimientos`),
  noMovements: 'No hay movimientos en este tricount.',
  sortBy: 'Ordenar por',
  sortDate: 'Fecha',
  sortAmount: 'Importe',
  badgeIncome: 'Ingreso',
  badgeTransfer: 'Liquidación',
  badgeNotCounted: 'No cuenta',
  uncategorized: 'Sin categoría',
  fromTricount: 'desde Tricount',
  lockedSuffix: ', desde Tricount, no se puede cambiar aquí',
  close: 'Cerrar',
  sheetTitle: (name: string) => `Categoría de «${name}»`,
  scopeLegend: 'Aplicar a',
  scopeOne: 'Solo este',
  scopeAll: (name: string, n: number) => `Todos "${name}" (${n})`,
  tagAnnouncement: (name: string, category: string) => `Categoría de «${name}»: ${category}.`,
  pillState: {
    suggestion: 'sugerida sin confirmar',
    rule: 'confirmada',
    exception: 'solo este movimiento',
    none: 'sin categoría',
    tricount: 'desde Tricount',
  } satisfies Record<Source, string>,
  pillLabel: (category: string, state: string, name: string) =>
    `${category}, ${state}. Cambiar categoría de ${name}`,
  paidBy: (name: string) => `pagó ${name}`,
  totalSpent: (amount: string) => `Total gastado ${amount}`,
  incomeExcluded: (n: number) => (n === 1 ? '1 ingreso excluido' : `${n} ingresos excluidos`),
  // D-02/DATA-09: nothing is left out of the total silently, so each kind of leftover is announced.
  unreadableWarning: (n: number) =>
    n === 1
      ? 'Atención: 1 movimiento no se ha podido leer o no se reconoce y no cuenta en el total.'
      : `Atención: ${n} movimientos no se han podido leer o no se reconocen y no cuentan en el total.`,
  unknownStatusWarning: (n: number) =>
    n === 1
      ? '1 movimiento tiene un estado nuevo y sí cuenta en el total.'
      : `${n} movimientos tienen un estado nuevo y sí cuentan en el total.`,
  loadingExpenses: 'Cargando gastos…',
  // D-07: `reason` comes from errorMessage and already ends with a period.
  staleBanner: (reason: string, age: string) =>
    `No se pudo actualizar: ${reason} Mostrando datos de ${age}.`,
  noData: (reason: string) => `No se pudieron cargar los gastos: ${reason}`,
  refresh: 'Actualizar',
  refreshGlyph: '↻',
  updated: (age: string) => `Actualizado ${age}`,
  change: 'Cambiar',
  unsupportedBrowser:
    'Tu navegador no es compatible. Actualízalo a la última versión para usar la app.',
  crashed:
    'Algo ha fallado al mostrar la app. Pulsa «Volver al inicio» para pegar de nuevo el enlace de tu Tricount.',
  backToStart: 'Volver al inicio',
  pendingStrip: (n: number) =>
    n === 1 ? '1 sugerencia pendiente · ' : `${n} sugerencias pendientes · `,
  reviewAction: 'Revisar',
  reviewLabel: 'Revisar sugerencias pendientes',
  reviewTitle: 'Revisar sugerencias',
  reviewHint: 'Desmarca las que no quieras confirmar o toca la categoría para elegir otra.',
  selectedCount: (k: number, n: number) => `${k} de ${n} seleccionadas`,
  selectAll: 'Marcar todas',
  selectNone: 'Desmarcar todas',
  confirmSelected: 'Confirmar seleccionadas',
  noPending: 'No quedan sugerencias pendientes.',
  namesCount: (n: number) => (n === 1 ? '1 nombre' : `${n} nombres`),
  timesTotal: (count: number, total: string) => `${count} × · ${total}`,
  search: 'Buscar por nombre',
  clearSearch: 'Borrar búsqueda',
  rowsSummary: (n: number, total: string) =>
    n === 1 ? `1 movimiento · ${total}` : `${n} movimientos · ${total}`,
  clearFilters: 'Limpiar filtros',
  filtersButton: (n: number) => (n === 0 ? 'Filtros' : `Filtros (${n})`),
  filterCategory: 'Categoría',
  filterPayer: 'Pagó',
  filterPeriod: 'Período',
  allCategories: 'Todas las categorías',
  allPayers: 'Todos',
  periodAll: 'Todo el período',
  periodThisMonth: 'Este mes',
  periodLast3: 'Últimos 3 meses',
  periodThisYear: 'Este año',
  noMatchTitle: 'Nada coincide con tu búsqueda',
  noMatchBody:
    'Ningún movimiento cumple la búsqueda y los filtros activos. Prueba con otra palabra o limpia los filtros.',
  view: 'Vista',
  viewRows: 'Movimientos',
  viewNames: 'Por nombre',
  timesCount: (n: number) => `${n} ×`,
  namesSummary: (n: number, total: string) =>
    n === 1 ? `1 nombre · ${total}` : `${n} nombres · ${total}`,
  noTaggable: 'No hay gastos que etiquetar en este tricount.',
  refreshCooldown: 'Espera unos segundos antes de volver a actualizar',
  newCategory: 'Nueva categoría',
  categoryNameLabel: 'Nombre de la categoría',
  colorLegend: 'Color',
  colorName: {
    red: 'Rojo',
    orange: 'Naranja',
    amber: 'Ámbar',
    lime: 'Lima',
    green: 'Verde',
    teal: 'Verde azulado',
    cyan: 'Cian',
    blue: 'Azul',
    indigo: 'Índigo',
    purple: 'Morado',
    pink: 'Rosa',
    stone: 'Marrón',
  } satisfies Record<PaletteId, string>,
  createAndAssign: 'Crear y asignar categoría',
  createCategory: 'Crear categoría',
  dontCreate: 'No crear categoría',
  labelEmpty: 'Escribe un nombre para la categoría.',
  labelTooLong: 'Máximo 40 caracteres.',
  labelTaken: 'Ya existe una categoría con ese nombre.',
  labelLimit: 'Ya tienes el máximo de 100 categorías propias.',
  categoriesTitle: 'Categorías',
  categoriesButton: 'Categorías',
  predefined: 'Predefinidas',
  predefinedHelp: 'Las categorías predefinidas no se pueden eliminar.',
  customSection: 'Personalizadas',
  noCustom:
    'Aún no tienes categorías personalizadas. Crea una para agrupar los gastos a tu manera.',
  usage: (n: number) =>
    n === 0 ? 'Sin movimientos' : n === 1 ? '1 movimiento' : `${n} movimientos`,
  edit: 'Editar',
  editLabel: (name: string) => `Editar categoría «${name}»`,
  saveCategory: 'Guardar nombre y color',
  discardChanges: 'Descartar cambios',
  remove: 'Eliminar',
  removeLabel: (name: string) => `Eliminar categoría «${name}»`,
  deleteTitle: (name: string) => `Eliminar «${name}»`,
  deleteBody: (n: number) =>
    n === 1
      ? '1 movimiento usa esta categoría. Se moverá a:'
      : `${n} movimientos usan esta categoría. Se moverán a:`,
  deleteNone: 'Ningún movimiento usa esta categoría.',
  deleteTricount: (m: number) =>
    m === 1
      ? '1 movimiento tiene esta categoría en Tricount; al eliminarla aquí dejará de mostrarla.'
      : `${m} movimientos tienen esta categoría en Tricount; al eliminarla aquí dejarán de mostrarla.`,
  moveTo: 'Mover a',
  keepCategory: 'Mantener categoría',
  confirmDelete: 'Eliminar categoría',
  exportTags: 'Exportar etiquetas',
  exported: 'Etiquetas exportadas',
  importTags: 'Importar etiquetas',
  importTitle: 'Importar etiquetas',
  importBody: (r: number, e: number, c: number) =>
    `Se reemplazarán las etiquetas de este tricount por ${tagCounts(r, e, c)}. Las etiquetas actuales se perderán. Exporta antes si quieres conservarlas.`,
  dontImport: 'No importar',
  replaceTags: 'Reemplazar etiquetas',
  imported: (r: number, e: number, c: number) => `Etiquetas importadas: ${tagCounts(r, e, c)}.`,
  importError: {
    unreadable:
      'No se pudo leer el archivo. Elige un archivo de etiquetas exportado desde esta app.',
    shape:
      'El archivo no tiene el formato esperado. Elige un archivo de etiquetas exportado desde esta app.',
    'too-large': 'El archivo es demasiado grande para ser un archivo de etiquetas.',
    'newer-version':
      'Este archivo viene de una versión más nueva de la app. Actualiza la app e inténtalo de nuevo.',
    categories:
      'El archivo tiene categorías repetidas o con un nombre que no es válido. Elige un archivo de etiquetas exportado desde esta app.',
    dangling: 'El archivo está incompleto: hay reglas que apuntan a categorías que no existen.',
  } satisfies Record<ParseFailure, string>,
};
