import type { Source } from '../domain/categorize.ts';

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
  WRITE_REFUSED:
    'Tricount ha rechazado el cambio y no se ha guardado. Pulsa Actualizar e inténtalo de nuevo: puede que el gasto se haya borrado o cambiado en Tricount.',
  INVALID_REQUEST:
    'La app ha enviado un cambio que el servidor no acepta. Recarga la página e inténtalo de nuevo.',
  UNSUPPORTED_MEDIA_TYPE:
    'La app ha enviado un cambio que el servidor no acepta. Recarga la página e inténtalo de nuevo.',
  CROSS_SITE_REQUEST: 'El servidor solo acepta cambios hechos desde esta app.',
  ENTRY_NOT_FOUND: 'Este gasto ya no está en Tricount. Pulsa Actualizar.',
  ENTRY_NOT_WRITABLE: 'Este movimiento no se puede categorizar en Tricount.',
  NETWORK_ERROR: 'Sin conexión con el servidor. Comprueba tu conexión e inténtalo de nuevo.',
  INVALID_RESPONSE:
    'El servidor ha devuelto datos inesperados. Inténtalo de nuevo; si sigue pasando, revisa el despliegue.',
};

export function errorMessage(code: string): string {
  // `code` comes from the response body, so it must not reach inherited keys such as `constructor`.
  return Object.hasOwn(messages, code) ? messages[code] : 'Ha ocurrido un error inesperado.';
}

const savedCount = (n: number) => (n === 1 ? '1 guardado' : `${n} guardados`);

export const es = {
  appName: 'Expenses Bridge',
  tagline: 'Pega el enlace de vuestro Tricount y mira los gastos al día.',
  pasteLabel: 'Pega el enlace de tu Tricount',
  load: 'Cargar',
  loading: 'Cargando…',
  noMovements: 'No hay movimientos en este tricount.',
  view: 'Vista',
  viewByMonth: 'Por mes',
  viewAll: 'Todos',
  prevYear: 'Año anterior',
  nextYear: 'Año siguiente',
  noExpenses: 'Sin gastos',
  badgeIncome: 'Ingreso',
  badgeTransfer: 'Liquidación',
  badgeNotCounted: 'No cuenta',
  uncategorized: 'Sin categoría',
  close: 'Cerrar',
  sheetTitle: (name: string) => `Categoría de «${name}»`,
  scopeLegend: 'Aplicar a',
  scopeOne: 'Solo este',
  scopeAll: (name: string, n: number) => `Todos "${name}" (${n})`,
  saveScope: 'Guardar',
  bulkTitle: (name: string) => `Categoría de «${name}» en Tricount`,
  bulkProgressLabel: 'Progreso',
  bulkProgress: (n: number, total: number) => `Guardando ${n} de ${total}…`,
  bulkResult: (done: number, failed: number) => {
    const saved = savedCount(done);
    if (failed === 0) return saved;
    return `${saved}, ${failed === 1 ? '1 falló' : `${failed} fallaron`}`;
  },
  // The first rate-limit answer stops the run (D-17); the rest is for the user to retry later.
  bulkPaused: (done: number) =>
    `Tricount pidió una pausa. ${savedCount(done)}; vuelve a intentarlo en unos minutos.`,
  // The user stopped the run: what was saved stays, nothing else was changed.
  bulkStopped: (done: number, failed: number) => {
    const saved =
      done === 0
        ? 'No se ha guardado ninguno. No se ha cambiado nada.'
        : `${done === 1 ? 'Se ha guardado 1' : `Se han guardado ${done}`}. El resto no se ha cambiado.`;
    if (failed === 0) return saved;
    return `${saved} ${failed === 1 ? '1 falló' : `${failed} fallaron`}.`;
  },
  stop: 'Detener',
  retry: 'Reintentar',
  // The one-time push of the tags kept on this device (D-06).
  pushBanner: 'Tus categorías de este dispositivo aún no están en Tricount.',
  pushCount: (n: number) => (n === 1 ? '1 gasto se escribirá' : `${n} gastos se escribirán`),
  pushReview: 'Revisar y escribir',
  pushTitle: 'Escribir categorías en Tricount',
  pushConfirm: 'Escribir en Tricount',
  pushLater: 'Ahora no',
  pushNothing:
    'Ningún gasto necesita escribirse. Se borrarán las categorías guardadas solo en este dispositivo.',
  tagAnnouncement: (name: string, category: string) => `Categoría de «${name}»: ${category}.`,
  // `reason` comes from errorMessage and already ends with a period.
  writeFailed: (reason: string) => `No se pudo guardar en Tricount. ${reason}`,
  pillState: {
    suggestion: 'sugerida sin confirmar',
    none: 'sin categoría',
    tricount: 'confirmada',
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
  justNow: 'hace unos segundos',
  noData: (reason: string) => `No se pudieron cargar los gastos: ${reason}`,
  refresh: 'Actualizar',
  refreshGlyph: '↻',
  updatedToday: (time: string) => `Actualizado a las ${time}`,
  updatedOn: (day: string, time: string) => `Actualizado el ${day}, ${time}`,
  change: 'Cambiar',
  back: 'Volver',
  themeModes: { system: 'sistema', light: 'claro', dark: 'oscuro' },
  themeLabel: (current: string, next: string) => `Tema: ${current}. Cambiar a ${next}`,
  unsupportedBrowser:
    'Tu navegador no es compatible. Actualízalo a la última versión para usar la app.',
  crashed:
    'Algo ha fallado al mostrar la app. Pulsa «Volver al inicio» para pegar de nuevo el enlace de tu Tricount.',
  backToStart: 'Volver al inicio',
  pendingStrip: (n: number) =>
    n === 1 ? '1 sugerencia pendiente · ' : `${n} sugerencias pendientes · `,
  reviewAction: 'Revisar',
  suggestionNote: (amount: string) => `Incluye ${amount} en sugerencias sin confirmar · `,
  reviewLabel: 'Revisar sugerencias pendientes',
  reviewTitle: 'Revisar sugerencias',
  reviewTitleBulk: 'Confirmar sugerencias',
  reviewHint: 'Desmarca las que no quieras confirmar o toca la categoría para elegir otra.',
  selectedCount: (k: number, n: number) => `${k} de ${n} seleccionadas`,
  selectAll: 'Marcar todas',
  selectNone: 'Desmarcar todas',
  confirmSelected: 'Confirmar seleccionadas',
  noPending: 'No quedan sugerencias pendientes.',
  namesCount: (n: number) => (n === 1 ? '1 nombre' : `${n} nombres`),
  timesTotal: (count: number, total: string) => `${count} × · ${total}`,
  notAssignableHint:
    'Las categorías atenuadas tienen un nombre que Tricount no admite (más de 40 caracteres), así que no se pueden asignar.',
  notAssignableRow: 'Tricount no admite este nombre de categoría (más de 40 caracteres).',
  otherBlockedHint:
    'OTHER no está disponible: Tricount no puede quitar un texto de categoría ya guardado y lo seguiría mostrando en lugar de OTHER.',
  search: 'Buscar por nombre',
  clearSearch: 'Borrar búsqueda',
  rowsSummary: (n: number, total: string) =>
    n === 1 ? `1 movimiento · ${total}` : `${n} movimientos · ${total}`,
  clearFilters: 'Limpiar filtros',
  applyFilters: 'Aplicar',
  filtersButton: (n: number) => (n === 0 ? 'Filtros' : `Filtros (${n})`),
  filtersTitle: 'Filtros',
  filterCategory: 'Categoría',
  amountLegend: 'Importe',
  amountMin: 'Importe mínimo',
  amountMax: 'Importe máximo',
  amountAllSame: 'Todos los gastos tienen el mismo importe.',
  amountClear: 'Quitar filtro de importe',
  periodFrom: 'Desde',
  periodTo: 'Hasta',
  allCategories: 'Todas las categorías',
  noMatchTitle: 'Nada coincide con tu búsqueda',
  noMatchBody:
    'Ningún movimiento cumple la búsqueda y los filtros activos. Prueba con otra palabra o limpia los filtros.',
  refreshCooldown: 'Espera unos segundos antes de volver a actualizar',
  newCategory: 'Nueva categoría',
  categoryNameLabel: 'Nombre de la categoría',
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
  saveCategory: 'Guardar nombre',
  discardChanges: 'Descartar cambios',
  remove: 'Eliminar',
  removeLabel: (name: string) => `Eliminar categoría «${name}»`,
  deleteTitle: (name: string) => `Eliminar «${name}»`,
  deleteBody: (n: number) =>
    n === 1
      ? '1 movimiento usa esta categoría. Se moverá a:'
      : `${n} movimientos usan esta categoría. Se moverán a:`,
  deleteNone: 'Ningún movimiento usa esta categoría.',
  moveTo: 'Mover a',
  keepCategory: 'Mantener categoría',
  confirmDelete: 'Eliminar categoría',
  // Rename and delete rewrite the expenses that use the category (D-13).
  tricountUpdates: (n: number) =>
    n === 1 ? 'Se actualizará 1 gasto en Tricount.' : `Se actualizarán ${n} gastos en Tricount.`,
  renameTitle: (name: string) => `Cambiar el nombre a «${name}»`,
  confirmRename: 'Cambiar nombre',
  keepName: 'Mantener nombre',
  // Resumen (Phase 3)
  sectionLegend: 'Sección',
  tabExpenses: 'Gastos',
  tabSummary: 'Resumen',
  monthlyTitle: 'Gasto por mes',
  categoryTitle: 'Gasto por categoría',
  payerTitle: 'Pagado por',
  topMonthsTitle: 'Meses con más gasto',
  topNamesTitle: 'Nombres con más gasto',
  aboveAverage: (amount: string) => `${amount} sobre el promedio`,
  belowAverage: (amount: string) => `${amount} bajo el promedio`,
  equalAverage: 'igual al promedio',
  noFullMonthInRange: 'Aún no hay un mes completo en este rango.',
  biggestTitle: 'Gastos más grandes',
  showMore: 'Ver más',
  showLess: 'Ver menos',
  payerShare: (share: string, amount: string) => `${share} · ${amount}`,
  byMonth: 'Por mes',
  payerChartLabel: (names: readonly string[], year: number) =>
    `Pagado por mes en ${year}: ${names.join(' y ')}`,
  categoryRowLabel: (label: string, amount: string, share: string) =>
    `${label}: ${amount}, ${share}. Ver gastos`,
  periodBetween: (a: string, b: string) => `del ${a} al ${b}`,
  periodSince: (a: string) => `desde ${a}`,
  periodUntil: (b: string) => `hasta ${b}`,
  amountBetween: (a: string, b: string) => `${a}–${b} €`,
  amountSince: (a: string) => `desde ${a} €`,
  amountUntil: (a: string) => `hasta ${a} €`,
  searchPart: (text: string) => `búsqueda «${text}»`,
  summaryEmptyTitle: 'Nada que mostrar con estos filtros',
  summaryEmptyBody:
    'Ningún gasto cumple los filtros aplicados. Amplía el rango o limpia los filtros.',
  summaryReversedBody:
    'La fecha Desde es posterior a Hasta. Cambia una de las dos, pulsa Aplicar o limpia los filtros.',
  nothingToSummarize: 'Todavía no hay gastos que resumir en este tricount.',
  monthRunning: (month: string) => `${month} está en curso.`,
  monthCut: (month: string) => `${month} queda recortado por las fechas elegidas.`,
  fadedMonthsNote: 'Los meses tenues no cuentan en el promedio ni en la mediana.',
  statTotal: 'Total',
  statCount: (n: number) => (n === 1 ? '1 gasto' : `${n} gastos`),
  statAverage: 'Promedio mensual',
  fullMonths: (k: number) => (k === 1 ? '1 mes completo' : `${k} meses completos`),
  statMedian: 'Mediana mensual',
  medianOf: (k: number) => (k === 1 ? 'de 1 mes completo' : `de ${k} meses completos`),
  notAvailable: '—',
  naNoFullMonth: 'aún no hay un mes completo',
  statMoM: 'Último mes vs anterior',
  momVs: (a: string, b: string) => `${a} vs ${b}`,
  statYoY: 'Año anterior',
  yoySameYear: (year: number) => `vs mismo periodo ${year}`,
  yoyRange: (a: string, b: string) => `vs ${a}–${b}`,
  yoyPartial: (k: number) =>
    ` · ${k === 1 ? 'solo 1 mes comparable' : `solo ${k} meses comparables`}`,
  naNeedTwoMonths: 'hacen falta 2 meses completos',
  naPreviousZero: 'sin gasto el mes anterior',
  naNoPriorYear: 'sin datos del año anterior',
  // Month sheet and monthly chart (Phase 3, D-10; year chart in 03.1)
  monthBarLabel: (month: string, amount: string, running: boolean) =>
    `${month}: ${amount}${running ? ', en curso' : ''}`,
  yearChartLabel: (year: number, compare: number | null) =>
    compare === null
      ? `Gasto por mes de ${year}`
      : `Gasto por mes de ${year} comparado con ${compare}`,
  compareWith: 'Comparar con',
  compareNone: '—',
  yearEmpty: (year: number) => `Sin gastos en ${year} con los filtros aplicados.`,
  compareEmpty: 'sin gastos',
  runningSuffix: ' (en curso)',
  seeExpenses: 'Ver gastos',
  seeExpensesOf: (month: string) => `Ver gastos de ${month}`,
  prevMonth: 'Mes anterior',
  nextMonth: 'Mes siguiente',
  monthEmpty: 'Sin gastos este mes.',
  sliceReadout: (label: string, amount: string, share: string) => `${label} · ${amount} · ${share}`,
  pieHint: 'Toca una porción para ver su importe y su porcentaje.',
};
