/** The refusals a session or series write names, beside the field they concern. */
export const WRITE_MESSAGES = {
  rules: {
    'branch-not-active': ['branchId', 'Esa sede está cerrada.'],
    'leader-not-active': ['leaderStaffId', 'Esa persona no está activa en el gimnasio.'],
    'activity-archived': ['activityId', 'Esa actividad está archivada.'],
    'end-before-start': ['endTime', 'La hora de fin debe ser posterior a la de inicio.'],
  },
  fields: {
    activityId: 'Elige la actividad.',
    branchId: 'Elige la sede.',
    localDate: 'Escribe una fecha.',
    firstDate: 'Escribe la fecha de inicio.',
    lastDate: 'La fecha final no puede ser anterior a la inicial.',
    fromDate: 'Elige una fecha desde hoy y posterior al inicio de la serie.',
    startTime: 'Escribe la hora de inicio.',
    endTime: 'Escribe la hora de fin.',
    leaderStaffId: 'Elige quién la dirige.',
    capacity: 'Escribe un cupo de 1 a 1000.',
    'rule.weekdays': 'Elige al menos un día.',
    'rule.monthDay': 'Escribe un día del mes, de 1 a 31.',
    'rule.interval': 'Escribe cada cuántas semanas o meses, de 1 en adelante.',
  },
} as const
