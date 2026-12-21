import { toDay } from '../public/calendar-ki.js'

export function exampleCalendar() {
  const nachexen = day => toDay(2512, 1, day)
  return {
    rev: 0,
    today: nachexen(11),
    reminders: [
      {
        id: 'klucz', title: 'Klucz od wieży', day: nachexen(11), repeat: 'once',
        text: 'O zmierzchu Elsa czeka pod kratą. Za klucz chce usłyszeć, czyj głos dobiegł spod lodu.'
      },
      {
        id: 'myto', title: 'Rozliczenie myta', day: nachexen(14), repeat: 'interval', interval: 8,
        text: 'O świcie skarbnik Bractwa waży grosze wdów. Mokre monety odkłada dla sternika.'
      },
      {
        id: 'weksel', title: 'Termin spłaty długu', day: nachexen(18), repeat: 'once',
        text: 'W południe po dług Ottona przyjedzie sześć pustych wozów. Każdy z własnym grabarzem.'
      },
      {
        id: 'swiece', title: 'Noc topielców', day: nachexen(24), repeat: 'yearly',
        text: 'Rodziny zapalają na brzegu po świecy za każdego topielca. Kto zgasił świecę Elsy?'
      }
    ]
  }
}
