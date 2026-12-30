import { describe, expect, it } from 'vitest';
import { alinear } from '../src/lib/captura';
import type { Tarea } from '../src/lib/tipos';
import { abiertas, agruparPorFecha, avances, buscarTareas, conFecha, desplazar, esDe, porClasificar } from '../src/lib/vistas';

const HOY = '2026-12-30';

function tarea(id: string, cambio: Partial<Tarea> = {}): Tarea {
  return {
    id,
    titulo: id,
    proyecto_id: null,
    padre_id: null,
    responsable_id: 'sofia',
    creada_por: 'sofia',
    estado_id: 'pendiente',
    prioridad_id: 'normal',
    tipo_id: 'tarea',
    contraparte_id: null,
    fecha_inicio: null,
    fecha_limite: null,
    clasificacion_auto: false,
    completada_en: null,
    creado_en: '2026-12-01T12:00:00Z',
    actualizado_en: '2026-12-01T12:00:00Z',
    tiene_detalle: false,
    comentarios: 0,
    ...cambio,
  };
}

const mapa = (...lista: Tarea[]) => new Map(lista.map((t) => [t.id, t]));
const base = { orden: 1, activo: true, color: '#000000', palabras_clave: [], es_inicial: false };
const PRIORIDADES = [
  { ...base, id: 'urgente', nombre: 'Urgente' },
  { ...base, id: 'normal', nombre: 'Normal' },
];

describe('grupos de la vista Hoy', () => {
  it('reparte por fecha y pone primero lo urgente', () => {
    const grupos = agruparPorFecha(
      mapa(
        tarea('ayer', { fecha_limite: '2026-12-29' }),
        tarea('hoy', { fecha_limite: HOY }),
        tarea('hoy-urgente', { fecha_limite: HOY, prioridad_id: 'urgente' }),
        tarea('semana', { fecha_limite: '2027-01-06' }),
        tarea('despues', { fecha_limite: '2027-01-07' }),
        tarea('nunca'),
        tarea('lista', { completada_en: '2026-12-30T15:00:00Z' }),
        tarea('lista-antes', { completada_en: '2026-12-20T15:00:00Z' }),
      ),
      () => true,
      HOY,
      PRIORIDADES,
    );
    expect(grupos.map((g) => [g.clave, g.tareas.map((t) => t.id)])).toEqual([
      ['atrasadas', ['ayer']],
      ['hoy', ['hoy-urgente', 'hoy']],
      ['semana', ['semana']],
      ['despues', ['despues']],
      ['sin_fecha', ['nunca']],
      ['terminadas', ['lista']],
    ]);
  });

  it('no repite subtareas que ya se ven dentro de su tarea', () => {
    const tareas = mapa(
      tarea('madre'),
      tarea('hija', { padre_id: 'madre' }),
      tarea('hija-con-fecha', { padre_id: 'madre', fecha_limite: HOY }),
      tarea('hija-de-otra', { padre_id: 'madre', responsable_id: 'daniel' }),
      tarea('madre-lista', { completada_en: '2026-12-30T15:00:00Z' }),
      tarea('hija-suelta', { padre_id: 'madre-lista' }),
    );
    const de = (persona: string) => abiertas(tareas, (t) => t.responsable_id === persona).map((t) => t.id);
    expect(de('sofia')).toEqual(['madre', 'hija-con-fecha', 'hija-suelta']);
    expect(de('daniel')).toEqual(['hija-de-otra']);
  });
});

it('cuenta el avance con lo antiguo y sin subtareas', () => {
  const tareas = mapa(
    tarea('a', { proyecto_id: 'p', completada_en: '2026-12-20T15:00:00Z' }),
    tarea('b', { proyecto_id: 'p', fecha_limite: '2026-12-01' }),
    tarea('c', { proyecto_id: 'p', padre_id: 'b' }),
  );
  expect(avances(tareas, new Map([['p', 2]]), HOY).get('p')).toEqual({ total: 4, terminadas: 3, atrasadas: 1, porcentaje: 75 });
});

it('una subtarea abierta con su tarea lista impide que el proyecto figure completo', () => {
  const tareas = mapa(
    tarea('lista', { proyecto_id: 'p', completada_en: '2026-12-30T15:00:00Z' }),
    tarea('suelta', { proyecto_id: 'p', padre_id: 'lista' }),
    tarea('hecha', { proyecto_id: 'p', padre_id: 'lista', completada_en: '2026-12-30T15:00:00Z' }),
  );
  expect(avances(tareas, new Map(), HOY).get('p')).toEqual({ total: 2, terminadas: 1, atrasadas: 0, porcentaje: 50 });
});

it('por clasificar deja fuera subtareas y terminadas', () => {
  const tareas = mapa(
    tarea('suelta'),
    tarea('hija', { padre_id: 'suelta' }),
    tarea('lista', { completada_en: '2026-12-30T15:00:00Z' }),
    tarea('con-proyecto', { proyecto_id: 'p' }),
  );
  expect(porClasificar(tareas).map((t) => t.id)).toEqual(['suelta']);
});

it('busca sin tildes y también en el contexto', () => {
  const tareas = mapa(tarea('1', { titulo: 'Revisar conciliación' }), tarea('2', { titulo: 'Otra cosa' }));
  expect(buscarTareas(tareas, 'conciliacion netflix', () => 'Activación Netflix').map((t) => t.id)).toEqual(['1']);
  expect(buscarTareas(tareas, '   ', () => '')).toEqual([]);
});

describe('alinear correcciones con sus líneas', () => {
  const a = { proyecto_id: 'a' };
  const b = { proyecto_id: 'b' };
  it('línea agregada al medio', () => expect(alinear(['1', '2'], ['1', 'x', '2'], [a, b])).toEqual([a, {}, b]));
  it('línea editada', () => expect(alinear(['1', '2'], ['1', '2 más'], [a, b])).toEqual([a, b]));
  it('línea quitada', () => expect(alinear(['1', '2'], ['2'], [a, b])).toEqual([b]));
  it('texto vacío', () => expect(alinear(['1'], [], [a])).toEqual([]));
});

describe('fechas en el cronograma', () => {
  const t = { fecha_inicio: '2026-12-10', fecha_limite: '2026-12-20' };

  it('mover corre las dos fechas', () => {
    expect(desplazar(t, 'mover', 3)).toEqual({ fecha_inicio: '2026-12-13', fecha_limite: '2026-12-23' });
  });
  it('mover una tarea con solo fecha límite no le inventa inicio', () => {
    expect(desplazar({ fecha_inicio: null, fecha_limite: '2026-12-31' }, 'mover', 1)).toEqual({ fecha_limite: '2027-01-01' });
  });
  it('estirar nunca cruza las fechas', () => {
    expect(desplazar(t, 'inicio', 40)).toEqual({ fecha_inicio: '2026-12-20', fecha_limite: '2026-12-20' });
    expect(desplazar(t, 'fin', -40)).toEqual({ fecha_inicio: '2026-12-10', fecha_limite: '2026-12-10' });
  });
  it('sin cambio o sin fechas no hay nada que guardar', () => {
    expect(desplazar(t, 'mover', 0)).toBeNull();
    expect(desplazar({ fecha_inicio: null, fecha_limite: null }, 'mover', 2)).toBeNull();
  });
  it('si una fecha queda cruzada, la otra la sigue', () => {
    expect(conFecha(t, 'fecha_limite', '2026-12-05')).toEqual({ fecha_limite: '2026-12-05', fecha_inicio: '2026-12-05' });
    expect(conFecha(t, 'fecha_inicio', '2026-12-25')).toEqual({ fecha_inicio: '2026-12-25', fecha_limite: '2026-12-25' });
    expect(conFecha(t, 'fecha_limite', null)).toEqual({ fecha_limite: null });
  });
});

describe('de quién es', () => {
  it('mías incluye lo que anoté sin responsable', () => {
    const mia = esDe('yo', 'sofia');
    expect(mia({ responsable_id: 'sofia', creada_por: 'karina' })).toBe(true);
    expect(mia({ responsable_id: null, creada_por: 'sofia' })).toBe(true);
    expect(mia({ responsable_id: 'daniel', creada_por: 'sofia' })).toBe(false);
  });
});
