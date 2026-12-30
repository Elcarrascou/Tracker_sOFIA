import { describe, expect, it } from 'vitest';
import { fechaCorta, fechaRelativa, leerFecha, lunesDe, sumarDias } from '../src/lib/fechas';

// Miércoles 30 de diciembre de 2026: cambio de año, el caso más exigente.
const HOY = '2026-12-30';
const leer = (texto: string, hoy = HOY) => leerFecha(texto.normalize('NFC'), hoy)?.iso ?? null;

describe('leerFecha', () => {
  it.each([
    ['Enviar minuta hoy', '2026-12-30'],
    ['Llamar a Disney mañana', '2026-12-31'],
    ['Revisar el ambiente pasado mañana', '2027-01-01'],
    ['Firmar acuerdo el viernes', '2027-01-01'],
    ['Firmar acuerdo el miércoles', '2027-01-06'],
    ['Enviar brief el próximo lunes', '2027-01-04'],
    ['Enviar brief el lunes que viene', '2027-01-04'],
    ['Cerrar esta semana', '2027-01-01'],
    ['Cerrar la próxima semana', '2027-01-08'],
    ['Conciliar a fin de mes', '2026-12-31'],
    ['Lanzar a fines de enero', '2027-01-31'],
    ['Responder en 3 días', '2027-01-02'],
    ['Responder en dos semanas', '2027-01-13'],
    ['Responder en un mes', '2027-01-30'],
    ['Firmar 15/01', '2027-01-15'],
    ['Firmar 15/01/27', '2027-01-15'],
    ['Firmar 15-01-2027', '2027-01-15'],
    ['Firmar el 15 de enero', '2027-01-15'],
    ['Firmar el lunes 15 de marzo de 2027', '2027-03-15'],
    ['Firmar para el 15', '2027-01-15'],
    ['Firmar para el 31', '2026-12-31'],
    ['Firmar antes del viernes', '2027-01-01'],
    ['Hoy hablar con TI, para el viernes', '2027-01-01'],
    ['Llamar mañana en la mañana', '2026-12-31'],
    ['Enviar minuta mañana', '2026-12-31'],
  ])('%s → %s', (texto, esperado) => expect(leer(texto)).toBe(esperado));

  it.each([
    'Soporte 24/7 para Netflix',
    'Reunión por la mañana',
    'Enviar minuta de la reunión del lunes',
    'Revisar reporte todos los lunes',
    'Revisar lo del viernes pasado',
    'Probar versión 2.1 en 3 ambientes',
    'Revisar 15 botones del landing',
    'Firmar 45/80',
    'Corregir error del 15 de noviembre',
    'Revisar cobro 20/12',
    'Mandar los 3 enero-marzo',
  ])('sin fecha: %s', (texto) => expect(leer(texto)).toBeNull());

  it('marca el tramo con sus preposiciones', () => {
    const texto = 'Enviar brief a más tardar el viernes';
    const f = leerFecha(texto, HOY)!;
    expect(texto.slice(0, f.desde)).toBe('Enviar brief ');
  });
});

describe('mostrar', () => {
  it('escribe fechas cortas y relativas', () => {
    expect(fechaCorta('2026-12-31', HOY)).toBe('jue 31 dic');
    expect(fechaCorta('2027-01-15', HOY)).toBe('vie 15 ene 2027');
    expect(fechaRelativa('2026-12-31', HOY)).toBe('Mañana');
    expect(lunesDe(HOY)).toBe('2026-12-28');
    expect(sumarDias('2027-02-28', 1)).toBe('2027-03-01');
  });
});
