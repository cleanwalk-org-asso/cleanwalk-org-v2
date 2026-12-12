import { format, add, set, parse, parseISO, differenceInMinutes, isValid} from 'date-fns';
import { fr } from 'date-fns/locale';

const EVENT_TIME_ZONE = 'Europe/Paris';

/**
 * Le rendu serveur et le navigateur peuvent être sur des fuseaux différents.
 * Les horaires publiés sont donc toujours exprimés à l'heure de Paris.
 */
const toEventTime = (date: Date): Date => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: EVENT_TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);

  return new Date(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
};

const getCleanwalkWrittenDate = (date: Date, duration: number): string => {
  const startDate = toEventTime(date);
  const endDate = toEventTime(add(date, { minutes: duration }));

  // L'année n'est écrite que si ce n'est pas l'année en cours : « dimanche 10 janv. 2027 de 11:06 à 12:06 ».
  const isSameYear = startDate.getFullYear() === toEventTime(new Date()).getFullYear();
  const writtenDate = format(startDate, isSameYear ? 'EEEE d MMM' : 'EEEE d MMM yyyy', { locale: fr });

  return `${writtenDate} de ${format(startDate, 'HH:mm')} à ${format(endDate, 'HH:mm')}`;
};


const getDateBegginAndDuration = (date: string, hourBegin: string, hourEnd: string) => {
  if (!date || !hourBegin || !hourEnd) {
    return;
  }

  const atHour = (hour: string) => {
    const [hours, minutes] = hour.split(':').map(Number);
    return set(parse(date, 'yyyy-MM-dd', new Date()), { hours, minutes });
  };
  const startDate = atHour(hourBegin);

  return {
    date_begin: startDate.toISOString(),
    duration: differenceInMinutes(atHour(hourEnd), startDate),
  };
};

const getDayAndHourBegginEndByDate = (date: string, duration: number) => {
  const startDate = parseISO(date);
  if (!isValid(startDate)) {
    throw new Error('Invalid date format');
  }
  const endDate = add(startDate, { minutes: duration });

  return {
    dateDay: format(startDate, 'yyyy-MM-dd'),
    hourBegin: format(startDate, 'HH:mm'),
    hourEnd: format(endDate, 'HH:mm'),
  };
};

export default {
  getCleanwalkWrittenDate,
  getDayAndHourBegginEndByDate,
  getDateBegginAndDuration,
};
